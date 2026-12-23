'use strict'
// Owner-local one-shot transport. Never receives source paths, command lines,
// executable names, edit content, or test names from the server.
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {rehearse}=require('./eight-source-rehearsal.cjs')
const endpoint='https://weavingsystem.online/api/system/laptop-worker'
const sha=/^[a-f0-9]{40}$/
const hash=/^[a-f0-9]{64}$/
function boundedJson(file,max){
 if(!path.isAbsolute(file))throw Error('Local configuration paths must be absolute')
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.size>max)throw Error('Local configuration must be a regular bounded file')
 const bytes=fs.readFileSync(file)
 if(bytes.length>max)throw Error('Local configuration too large')
 return {bytes,value:JSON.parse(bytes)}
}
function reviewedPlan(config){
 if(!config||Object.keys(config).sort().join(',')!=='approval,git,plan,repo,root'||!['git','plan','repo','root'].every(k=>typeof config[k]==='string'&&path.isAbsolute(config[k])))throw Error('Invalid owner-local configuration')
 const repo=fs.realpathSync(config.repo),root=fs.realpathSync(config.root)
 const contained=(parent,child)=>{const r=path.relative(parent,child);return !r||(!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r))}
 if(contained(repo,root)||contained(root,repo))throw Error('Owner-designated source and disposable directories must be separate')
 for(const [dir,name,expected] of [[repo,'WEAVE_SOURCE_REPO_ONLY','WEAVE DEV SOURCE ONLY'],[root,'WEAVE_DISPOSABLE_SOURCE_ROOT','WEAVE SOURCE REHEARSAL ONLY']]){
  const file=path.join(dir,name),st=fs.lstatSync(file)
  if(!st.isFile()||st.size>100||fs.readFileSync(file,'utf8').trim()!==expected)throw Error('Owner must explicitly designate separate local source and disposable directories')
 }
 const {bytes,value}=boundedJson(config.plan,65536)
 const planSha=crypto.createHash('sha256').update(bytes).digest('hex')
 if(config.approval!=='REHEARSE '+planSha||value.test!=='syntax-only'||typeof value.revision!=='string'||!sha.test(value.revision))throw Error('Owner-local plan approval and exact source revision required')
 return {revision:value.revision,planSha}
}
async function sourceWorker(config,exchange,{pause=ms=>new Promise(r=>setTimeout(r,ms)),attempts=40}={}){
 const pin=reviewedPlan(config)
 const snapshot={windows:true,sourceRehearsalAllowed:true,sourceRevision:pin.revision,sourcePlanSha:pin.planSha}
 try{
 let job
 for(let i=0;i<attempts;i++){
  const current=reviewedPlan(config)
  if(current.revision!==pin.revision||current.planSha!==pin.planSha)throw Error('Local plan changed; stop worker')
  const reply=await exchange({action:'source_poll',snapshot})
  job=reply.job
  if(job)break
  if(i<attempts-1)await pause(15000)
 }
 if(!job)return {status:'no_job'}
 if(Object.keys(job).sort().join(',')!=='id,lease,operation,planSha,revision'||job.operation!=='rehearse_source'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(job.id)||!hash.test(job.lease)||job.revision!==pin.revision||job.planSha!==pin.planSha)throw Error('Server job does not match local approved plan')
 let result={action:'source_result',jobId:job.id,lease:job.lease,snapshot,status:'failed',code:'source_refused'}
 try{
  // Rehearsal independently re-reads exact approved plan bytes, Git commit
  // and source hashes. It executes no proposed statement or repository tool.
  const receipt=rehearse(config)
  if(receipt.revision!==pin.revision||receipt.planSha256!==pin.planSha||receipt.test!=='syntax-only')throw Error('Unexpected local receipt')
  result={...result,status:'succeeded',code:'source_checked',sourceReceipt:{
   revision:receipt.revision,planSha256:receipt.planSha256,test:receipt.test,passed:receipt.passed,files:receipt.files}}
 }catch{/* generic refusal only: no private paths, output or errors uploaded */}
 // Repost only the identical receipt if acknowledgment was lost. Never rerun.
 for(let i=0;i<3;i++){
  try{const ack=await exchange(result);if(ack.accepted===true)return {status:result.status,passed:result.sourceReceipt?.passed}}catch{}
  if(i<2)await pause(2000)
 }
 throw Error('Receipt acknowledgment uncertain; inspect workshop before another run')
 }finally{
  // Best effort opt-out when a one-shot worker stops. A lost connection
  // still expires the last heartbeat; no job is automatically retried.
  try{await exchange({action:'source_done',snapshot:{...snapshot,sourceRehearsalAllowed:false}})}catch{}
 }
}
async function main(){
 if(process.platform!=='win32')throw Error('This transport is for the owner Windows laptop')
 if(process.argv.length!==3)throw Error('Expected only the owner-local configuration path')
 const config=boundedJson(process.argv[2],8192).value
 let token=''
 for await(const chunk of process.stdin){token+=chunk.toString();if(token.length>128)throw Error('Invalid local device credential')}
 token=token.trim()
 if(!hash.test(token))throw Error('Device credential required on private stdin')
 try{
  const exchange=async body=>{
   const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'})
   if(!response.ok)throw Error('Paired worker request refused')
   const reader=response.body?.getReader();if(!reader)throw Error('Missing worker response')
   let length=0;const chunks=[]
   try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>8192)throw Error('Worker response exceeds bound');chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
   const reply=JSON.parse(Buffer.concat(chunks))
   if(reply.success!==true)throw Error('Worker result refused')
   return reply
  }
  const outcome=await sourceWorker(config,exchange)
  process.stdout.write('Eight source rehearsal stopped: '+outcome.status+'\n')
 }finally{token=''}
}
module.exports={sourceWorker}
if(require.main===module)main().catch(()=>{process.stderr.write('Source rehearsal worker stopped. Inspect local plan and workshop; no automatic repeat.\n');process.exitCode=1})
