#!/usr/bin/env node
'use strict'
// Local owner-authorized preparation only. No checkout, hooks, Git writes,
// remote retrieval, dependency execution, arbitrary commands or production access.
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {spawnSync}=require('node:child_process')
const {stripTypeScriptTypes}=require('node:module')
const sha=/^[a-f0-9]{40}$/
const digest=x=>crypto.createHash('sha256').update(x).digest('hex')
const fail=message=>{throw Error(message)}
const limit=65536
function readBounded(file,max){
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size>max)fail('Expected bounded regular local file')
 const buf=fs.readFileSync(file)
 if(buf.length>max)fail('File exceeds limit')
 return buf
}
function absolute(p){if(typeof p!=='string'||!path.isAbsolute(p))fail('Use absolute reviewed local paths');return fs.realpathSync(p)}
function inside(parent,child){const rel=path.relative(parent,child);return !rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))}
function fixedEnv(git){
 return {PATH:[path.dirname(process.execPath),path.dirname(git)].join(path.delimiter),
  ...(process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{}),
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
  GIT_CONFIG_COUNT:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',
  GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''}
}
function run(exe,args,cwd,env,max=limit+2048,input){
 const r=spawnSync(exe,args,{cwd,env,input,timeout:10000,maxBuffer:max,windowsHide:true,shell:false})
 if(r.error||r.signal||r.status===null)fail('Fixed operation unavailable or timed out')
 return r
}
function sourcePath(s){
 return typeof s==='string'&&s.length<180&&/^(?:app|components|lib|tests)\/[a-zA-Z0-9_()./-]+\.(?:ts|js|mjs|cjs)$/.test(s)&&
  !s.split('/').some(x=>!x||x.startsWith('.')||x.endsWith('.')||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x))&&!s.includes('..')&&!s.includes('//')
}
function exactKeys(o,keys){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...keys].sort().join(',')}
function editSource(original,edits){
 if(!Array.isArray(edits)||!edits.length||edits.length>12)fail('Review one to twelve edits per file')
 let content=original
 for(const edit of edits){
  if(!exactKeys(edit,['before','after'])||typeof edit.before!=='string'||!edit.before||typeof edit.after!=='string'||edit.before.length>limit||edit.after.length>limit)fail('Invalid exact replacement')
  const i=content.indexOf(edit.before)
  if(i<0||content.indexOf(edit.before,i+1)>=0)fail('Missing or ambiguous reviewed anchor')
  content=content.slice(0,i)+edit.after+content.slice(i+edit.before.length)
  if(Buffer.byteLength(content)>limit)fail('Edited file exceeds limit')
 }
 return content
}
function rehearse({git,repo,root,plan,approval}){
 git=absolute(git);repo=absolute(repo);root=absolute(root);plan=absolute(plan)
 if(inside(repo,root)||inside(root,repo))fail('Disposable owner root must be wholly separate from the source repository')
 if(readBounded(path.join(root,'WEAVE_DISPOSABLE_SOURCE_ROOT'),100).toString().trim()!=='WEAVE SOURCE REHEARSAL ONLY')fail('Owner has not designated disposable rehearsal root')
 const bytes=readBounded(plan,limit),planHash=digest(bytes)
 if(approval!=='REHEARSE '+planHash)fail('Exact reviewed plan digest approval required')
 const spec=JSON.parse(bytes)
 if(!exactKeys(spec,['revision','files','test'])||!sha.test(spec.revision)||spec.test!=='syntax-only'||!Array.isArray(spec.files)||!spec.files.length||spec.files.length>4)fail('Only exact revision, one to four file edits, and syntax-only test are supported')
 const env=fixedEnv(git),files=[],seen=new Set()
 const readGit=args=>{
  const r=run(git,['-C',repo,'--literal-pathspecs',...args],root,env)
  if(r.status!==0)fail('Exact local Git object unavailable')
  return r.stdout
 }
 if(String(readGit(['cat-file','-t',spec.revision])).trim()!=='commit')fail('Expected exact commit object')
 for(const file of spec.files){
  if(!exactKeys(file,['path','originalSha256','edits'])||!sourcePath(file.path)||seen.has(file.path.toLowerCase())||!(/^[a-f0-9]{64}$/).test(file.originalSha256))fail('Invalid reviewed file identity')
  seen.add(file.path.toLowerCase())
  const listing=String(readGit(['ls-tree','-z',spec.revision,'--',file.path]))
  const entry=listing.match(/^100(?:644|755) blob ([a-f0-9]{40})\t([^\0]+)\0$/)
  if(!entry||entry[2]!==file.path)fail('Only exact regular tracked files are permitted')
  const size=Number(String(readGit(['cat-file','-s',entry[1]])).trim())
  if(!Number.isSafeInteger(size)||size<1||size>limit)fail('Source file exceeds bound')
  const source=readGit(['cat-file','blob',entry[1]])
  if(source.length!==size||digest(source)!==file.originalSha256)fail('Reviewed source hash mismatch')
  const original=new TextDecoder('utf-8',{fatal:true}).decode(source)
  files.push({path:file.path,originalSha256:file.originalSha256,content:editSource(original,file.edits)})
 }
 // Never materialize any unreviewed source or run repository-defined scripts.
 const work=fs.mkdtempSync(path.join(root,'weave-source-'))
 const rows=[]
 for(const f of files){
  const target=path.join(work,...f.path.split('/'))
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.writeFileSync(target,f.content,{flag:'wx'})
  let exit=1
  try{
   const input=f.path.endsWith('.ts')?stripTypeScriptTypes(f.content,{mode:'transform'}):f.content
   const kind=f.path.endsWith('.cjs')?'commonjs':'module'
   exit=run(process.execPath,['--check','--input-type='+kind],work,env,8192,input).status
  }catch{exit=1}
  rows.push({path:f.path,originalSha256:f.originalSha256,editedSha256:digest(f.content),syntaxExit:exit})
 }
 const receipt={revision:spec.revision,planSha256:planHash,test:'syntax-only',files:rows,passed:rows.every(r=>r.syntaxExit===0),completedAt:new Date().toISOString(),
  scope:'Local isolated source rehearsal; no module execution, type checking, integration test, Git write, merge, or deploy.'}
 fs.writeFileSync(path.join(work,'receipt.json'),JSON.stringify(receipt,null,2),{flag:'wx'})
 return receipt
}
module.exports={rehearse}
if(require.main===module){
 try{
  const [git,repo,root,plan,approval]=process.argv.slice(2)
  if(process.argv.length!==7)fail('Usage: node eight-source-rehearsal.cjs <absolute-reviewed-git> <absolute-source-repo> <absolute-disposable-root> <absolute-plan-json> "REHEARSE <plan-sha256>"')
  const receipt=rehearse({git,repo,root,plan,approval})
  process.stdout.write(JSON.stringify(receipt)+'\n')
  if(!receipt.passed)process.exitCode=1
 }catch(error){process.stderr.write('Rehearsal refused: '+error.message+'\n');process.exitCode=2}
}
