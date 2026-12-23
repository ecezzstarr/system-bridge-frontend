import 'server-only'
import {createHash} from 'node:crypto'

const repoApi='https://api.github.com/repos/ecezzstarr/system-bridge-frontend'
const commitSha=/^[a-f0-9]{40}$/
const sha256=/^[a-f0-9]{64}$/
const sourcePath=/^(?:app|components|lib|tests)\/[a-zA-Z0-9_()./-]+\.(?:ts|js|mjs|cjs)$/
type Read=(resource:string)=>Promise<any>
type FileEvidence={path:string;originalSha256:string;editedSha256:string;syntaxExit:number}
type SourceEvidence={revision:string;planSha256:string;test:'syntax-only';passed:true;files:FileEvidence[]}
type Entry={path:string;type:string;mode:string;sha:string}
type Check='passed'|'pending'|'failed'|'missing'|'unavailable'
type Result={state:'matched'|'mismatch'|'unavailable';detail:string;checks?:{production:Check;security:Check;presentation:Check}}
const mismatch=(detail:string):Result=>({state:'mismatch',detail})
const unavailable=(detail:string):Result=>({state:'unavailable',detail})
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const validPath=(p:unknown):p is string=>typeof p==='string'&&p.length<180&&sourcePath.test(p)&&!p.includes('..')&&!p.includes('//')&&!p.split('/').some(x=>x.startsWith('.')||x.endsWith('.')||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x))
function validReceipt(value:unknown):value is SourceEvidence{
 const r=value as SourceEvidence
 return !!r&&r.test==='syntax-only'&&r.passed===true&&typeof r.revision==='string'&&commitSha.test(r.revision)&&typeof r.planSha256==='string'&&sha256.test(r.planSha256)&&Array.isArray(r.files)&&r.files.length>0&&r.files.length<=4&&r.files.every(f=>!!f&&validPath(f.path)&&typeof f.originalSha256==='string'&&sha256.test(f.originalSha256)&&typeof f.editedSha256==='string'&&sha256.test(f.editedSha256)&&f.originalSha256!==f.editedSha256&&f.syntaxExit===0)&&new Set(r.files.map(f=>f.path.toLowerCase())).size===r.files.length
}

/** Fixed, bounded read-only GitHub evidence. Never accepts a URL, arbitrary
 * command, source contents, or write credential from the conversation. */
async function readGitHub(resource:string){
 if(!/^\/(?:git\/(?:commits|trees|blobs)\/[a-f0-9]{40}(?:\?recursive=1)?|actions\/workflows\/(?:production-check|security-check|weave-presentation-check)\.yml\/runs\?head_sha=[a-f0-9]{40}&event=pull_request&per_page=30)$/.test(resource))throw Error('Invalid evidence resource')
 const token=process.env.WEAVE_GITHUB_READ_TOKEN?.trim()||process.env.WEAVE_GITHUB_CODE_TOKEN?.trim()||''
 const response=await fetch(repoApi+resource,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok||!response.body)throw Error('GitHub evidence unavailable')
 const bound=resource.includes('/git/trees/')?8*1024*1024:resource.includes('/git/blobs/')?140000:2*1024*1024
 const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[]
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>bound)throw Error('GitHub evidence limit exceeded');chunks.push(value)}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
function treeEntries(value:any,expected:string):Map<string,Entry>{
 if(value?.sha!==expected||value.truncated!==false||!Array.isArray(value.tree)||value.tree.length>50000)throw Error('Complete Git tree unavailable')
 const rows=new Map<string,Entry>()
 for(const e of value.tree){
  if(!e||typeof e.path!=='string'||!e.path||e.path.length>1024||typeof e.sha!=='string'||!commitSha.test(e.sha)||!['blob','tree','commit'].includes(e.type)||typeof e.mode!=='string'||rows.has(e.path))throw Error('Git tree identity unavailable')
  rows.set(e.path,{path:e.path,type:e.type,mode:e.mode,sha:e.sha})
 }
 return rows
}
const regular=(e:Entry|undefined):e is Entry=>!!e&&e.type==='blob'&&['100644','100755'].includes(e.mode)
function blobHash(value:any,expected:string):string{
 if(value?.sha!==expected||value.encoding!=='base64'||!Number.isSafeInteger(value.size)||value.size<1||value.size>65536||typeof value.content!=='string')throw Error('Exact bounded Git blob unavailable')
 const b64=value.content.replace(/\s/g,'')
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)||b64.length>87400)throw Error('Invalid Git blob encoding')
 const bytes=Buffer.from(b64,'base64')
 if(bytes.length!==value.size||bytes.toString('base64')!==b64||createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==expected)throw Error('Git blob content mismatch')
 return hash(bytes)
}
async function readCheck(read:Read,workflow:string,sha:string):Promise<Check>{
 try{
  const result=await read('/actions/workflows/'+workflow+'.yml/runs?head_sha='+sha+'&event=pull_request&per_page=30')
  if(!Array.isArray(result?.workflow_runs))return 'unavailable'
  const latest=result.workflow_runs.filter((r:any)=>r?.head_sha===sha&&r.event==='pull_request'&&Number.isSafeInteger(r.id)&&r.id>0).sort((a:any,b:any)=>b.id-a.id)[0]
  if(!latest)return 'missing'
  if(latest.status!=='completed')return typeof latest.status==='string'?'pending':'unavailable'
  return latest.conclusion==='success'?'passed':typeof latest.conclusion==='string'?'failed':'unavailable'
 }catch{return 'unavailable'}
}

/** Exact direct-child candidate only, with no extra tree changes. Branch
 * protection and release approval are still separately necessary. */
export async function verifyEightSourceCommit(receipt:unknown,candidate:string,read:Read=readGitHub):Promise<Result>{
 if(!validReceipt(receipt)||typeof candidate!=='string'||!commitSha.test(candidate)||candidate===receipt.revision)return mismatch('An exact distinct candidate SHA and passed, changed-file syntax receipt are required.')
 try{
  const [baseCommit,nextCommit]=await Promise.all([read('/git/commits/'+receipt.revision),read('/git/commits/'+candidate)])
  if(baseCommit?.sha!==receipt.revision||nextCommit?.sha!==candidate)return unavailable('Exact Git commit identity unavailable.')
  if(!Array.isArray(nextCommit.parents)||nextCommit.parents.length!==1||nextCommit.parents[0]?.sha!==receipt.revision)return mismatch('Candidate must be the direct single-parent child of the rehearsed exact revision.')
  const baseTree=baseCommit.tree?.sha,nextTree=nextCommit.tree?.sha
  if(typeof baseTree!=='string'||typeof nextTree!=='string'||!commitSha.test(baseTree)||!commitSha.test(nextTree))return unavailable('Exact Git tree identity unavailable.')
  const [baseData,nextData]=await Promise.all([read('/git/trees/'+baseTree+'?recursive=1'),read('/git/trees/'+nextTree+'?recursive=1')])
  const a=treeEntries(baseData,baseTree),b=treeEntries(nextData,nextTree),changed=new Set<string>()
  for(const [p,entry] of a){
   const other=b.get(p)
   if(!other||other.mode!==entry.mode||other.type!==entry.type)return mismatch('Candidate contains a file, mode or directory change outside the reviewed edit scope.')
   if(entry.type!=='tree'&&other.sha!==entry.sha)changed.add(p)
  }
  if(a.size!==b.size||changed.size!==receipt.files.length||receipt.files.some(f=>!changed.has(f.path)))return mismatch('Candidate changed paths do not exactly match the reviewed receipt.')
  for(const file of receipt.files){
   const original=a.get(file.path),edited=b.get(file.path)
   if(!regular(original)||!regular(edited))return mismatch('Only the exact regular tracked source blobs are allowed.')
   const [x,y]=await Promise.all([read('/git/blobs/'+original.sha),read('/git/blobs/'+edited.sha)])
   if(blobHash(x,original.sha)!==file.originalSha256||blobHash(y,edited.sha)!==file.editedSha256)return mismatch('Candidate Git blob bytes differ from the reviewed source receipt.')
  }
  const [production,security,presentation]=await Promise.all([readCheck(read,'production-check',candidate),readCheck(read,'security-check',candidate),readCheck(read,'weave-presentation-check',candidate)])
  return {state:'matched',detail:'Exact reviewed original and edited bytes match the direct-child candidate; no extra file or mode changes.',checks:{production,security,presentation}}
 }catch{return unavailable('GitHub identity or complete bounded source evidence could not be verified.')}
}

export async function readEightCommitEvidence(receipt:unknown,candidate:string){
 const result=await verifyEightSourceCommit(receipt,candidate)
 const checks=result.checks
 return 'Candidate '+candidate+' · '+result.state+'\n'+result.detail+(checks?'\nProduction: '+checks.production+' · Security: '+checks.security+' · Presentation: '+checks.presentation:'')+
  '\nThis is source/CI evidence only. It does not establish a merge, deployment, local behavioral test, or release authority.'
}
