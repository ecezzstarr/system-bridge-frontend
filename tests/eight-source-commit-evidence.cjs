const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript'),{createHash}=require('node:crypto')
const m={exports:{}}
new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/eight-source-commit-evidence.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id==='server-only'?{}:id==='node:crypto'?require(id):(()=>{throw Error('Unexpected import')})())
const {verifyEightSourceCommit}=m.exports
const sha=x=>createHash('sha256').update(x).digest('hex')
function blob(text){const bytes=Buffer.from(text);return {sha:createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),size:bytes.length,encoding:'base64',content:bytes.toString('base64')}}
const base='a'.repeat(40),candidate='b'.repeat(40),baseTree='c'.repeat(40),nextTree='d'.repeat(40),old=blob('export const x=1\n'),edited=blob('export const x=2\n'),other=blob('unchanged'),file='lib/x.mjs'
const receipt={revision:base,planSha256:'a'.repeat(64),test:'syntax-only',passed:true,files:[{path:file,originalSha256:sha(Buffer.from(old.content,'base64')),editedSha256:sha(Buffer.from(edited.content,'base64')),syntaxExit:0}]}
const entry=(path,sha,mode='100644',type='blob')=>({path,sha,mode,type})
const make=()=>{
 const paths={
  ['/git/commits/'+base]:{sha:base,tree:{sha:baseTree}},
  ['/git/commits/'+candidate]:{sha:candidate,tree:{sha:nextTree},parents:[{sha:base}]},
  ['/git/trees/'+baseTree+'?recursive=1']:{sha:baseTree,truncated:false,tree:[entry('lib','e'.repeat(40),'040000','tree'),entry(file,old.sha),entry('README.md',other.sha)]},
  ['/git/trees/'+nextTree+'?recursive=1']:{sha:nextTree,truncated:false,tree:[entry('lib','f'.repeat(40),'040000','tree'),entry(file,edited.sha),entry('README.md',other.sha)]},
  ['/git/blobs/'+old.sha]:old,['/git/blobs/'+edited.sha]:edited,
 }
 for(const name of ['production-check','security-check','weave-presentation-check'])paths['/actions/workflows/'+name+'.yml/runs?head_sha='+candidate+'&event=pull_request&per_page=30']={workflow_runs:[{id:100,head_sha:'e'.repeat(40),event:'pull_request',status:'completed',conclusion:'success'},{id:10,head_sha:candidate,event:'pull_request',status:'completed',conclusion:'success'}]}
 const calls=[]
 return {paths:structuredClone(paths),calls,read:async resource=>{calls.push(resource);if(!Object.hasOwn(paths,resource))throw Error('Unapproved resource');return paths[resource]},verify:async function(value=receipt,head=candidate){return verifyEightSourceCommit(value,head,async resource=>{calls.push(resource);if(!Object.hasOwn(this.paths,resource))throw Error('Unapproved resource');return this.paths[resource]})}}
}
;(async()=>{
 let f=make(),result=await f.verify()
 assert.equal(result.state,'matched');assert.deepEqual(result.checks,{production:'passed',security:'passed',presentation:'passed'})
 assert.equal(f.calls.length,9)
 f=make();f.paths['/git/trees/'+nextTree+'?recursive=1'].tree[2].sha=edited.sha
 assert.equal((await f.verify()).state,'mismatch');assert(!f.calls.some(x=>x.startsWith('/actions/')))
 f=make();f.paths['/git/trees/'+nextTree+'?recursive=1'].tree[1].mode='120000'
 assert.equal((await f.verify()).state,'mismatch')
 f=make();f.paths['/git/trees/'+nextTree+'?recursive=1'].tree.push(entry('extra','d'.repeat(40),'040000','tree'))
 assert.equal((await f.verify()).state,'mismatch')
 f=make();f.paths['/git/trees/'+nextTree+'?recursive=1'].truncated=true
 assert.equal((await f.verify()).state,'unavailable')
 f=make();f.paths['/git/commits/'+candidate].parents=[{sha:'e'.repeat(40)}]
 assert.equal((await f.verify()).state,'mismatch')
 f=make();f.paths['/git/commits/'+candidate].parents.push({sha:'e'.repeat(40)})
 assert.equal((await f.verify()).state,'mismatch')
 f=make();assert.equal((await f.verify({...receipt,files:[{...receipt.files[0],editedSha256:'0'.repeat(64)}]})).state,'mismatch')
 f=make();f.paths['/git/blobs/'+edited.sha].content=old.content
 assert.equal((await f.verify()).state,'unavailable')
 f=make();assert.equal((await f.verify({...receipt,passed:false})).state,'mismatch');assert.equal(f.calls.length,0)
 f=make();assert.equal((await f.verify({...receipt,files:[{...receipt.files[0],path:'lib/../private.mjs'}]})).state,'mismatch');assert.equal(f.calls.length,0)
 f=make();assert.equal((await f.verify(receipt,'https://example.invalid')).state,'mismatch');assert.equal(f.calls.length,0)
 f=make();f.paths['/actions/workflows/production-check.yml/runs?head_sha='+candidate+'&event=pull_request&per_page=30'].workflow_runs.push({id:11,head_sha:candidate,event:'pull_request',status:'completed',conclusion:'failure'})
 f.paths['/actions/workflows/security-check.yml/runs?head_sha='+candidate+'&event=pull_request&per_page=30'].workflow_runs=[]
 f.paths['/actions/workflows/weave-presentation-check.yml/runs?head_sha='+candidate+'&event=pull_request&per_page=30'].workflow_runs.push({id:11,head_sha:candidate,event:'pull_request',status:'in_progress',conclusion:null})
 result=await f.verify();assert.equal(result.state,'matched');assert.deepEqual(result.checks,{production:'failed',security:'missing',presentation:'pending'})
 f=make();delete f.paths['/actions/workflows/security-check.yml/runs?head_sha='+candidate+'&event=pull_request&per_page=30'];assert.equal((await f.verify()).checks.security,'unavailable')
 // Exercise actual fixed request construction with mocked network; no outside requests.
 const oldFetch=global.fetch,priorRead=process.env.WEAVE_GITHUB_READ_TOKEN,priorCode=process.env.WEAVE_GITHUB_CODE_TOKEN
 try{
  process.env.WEAVE_GITHUB_READ_TOKEN='synthetic-read';delete process.env.WEAVE_GITHUB_CODE_TOKEN;f=make()
  global.fetch=async(url,options)=>{
   assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer synthetic-read')
   assert(url.startsWith('https://api.github.com/repos/ecezzstarr/system-bridge-frontend/'))
   assert.equal(options.method,undefined)
   const resource=url.slice('https://api.github.com/repos/ecezzstarr/system-bridge-frontend'.length)
   assert(Object.hasOwn(f.paths,resource))
   return new Response(JSON.stringify(f.paths[resource]),{status:200})
  }
  assert.equal((await verifyEightSourceCommit(receipt,candidate)).state,'matched')
  global.fetch=async()=>new Response('x'.repeat(2*1024*1024+1),{status:200})
  assert.equal((await verifyEightSourceCommit(receipt,candidate)).state,'unavailable')
 }finally{global.fetch=oldFetch;if(priorRead===undefined)delete process.env.WEAVE_GITHUB_READ_TOKEN;else process.env.WEAVE_GITHUB_READ_TOKEN=priorRead;if(priorCode===undefined)delete process.env.WEAVE_GITHUB_CODE_TOKEN;else process.env.WEAVE_GITHUB_CODE_TOKEN=priorCode}
 console.log('Eight exact candidate evidence: direct parent, all tree paths and modes, original/edited Git blob SHA-256, exact independent checks, bounded fixed reads, refusal of extra changes and unknown evidence passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
