'use strict'
// Candidate: fixed repository, approved exact artifact. No general execution.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const API='https://api.github.com/repos/ecezzstarr/system-bridge-frontend'
const API_HEADERS={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}
function present(p){try{fs.lstatSync(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
function regular(p,dir=false){const s=fs.lstatSync(p);assert.ok(!s.isSymbolicLink()&&(dir?s.isDirectory():s.isFile()));const a=fs.realpathSync.native(p),b=path.resolve(p);assert.equal(process.platform==='win32'?a.toLowerCase():a,process.platform==='win32'?b.toLowerCase():b);return s}
function exclusive(file,bytes){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}
function redirectAddress(value){const u=new URL(value);assert.ok(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(/^productionresultssa[0-9]+\.blob\.core\.windows\.net$/.test(u.hostname)||u.hostname==='results-receiver.actions.githubusercontent.com'));return u.toString()}
async function bounded(r,max){assert.ok(r.body);let n=0;const chunks=[];for await(const c of r.body){n+=c.length;assert.ok(n<=max);chunks.push(Buffer.from(c))}return Buffer.concat(chunks)}
async function digestFile(file,n){assert.equal(regular(file).size,n);const h=crypto.createHash('sha256');for await(const b of fs.createReadStream(file))h.update(b);return h.digest('hex')}
async function fetchArtifact(stage,p,{fetcher=fetch,token='',now=()=>Date.now()}={}){
 regular(stage,true);assert.equal(path.basename(stage),'release-checkpoint-'+p.targetSha.slice(0,7))
 assert.ok(!token||/^[A-Za-z0-9_]{20,512}$/.test(token))
 const fresh=()=>assert.ok(p.expiresAtUnix*1000>now());fresh()
 const archive=path.join(stage,'artifact-'+p.artifactId+'-connector.zip'),partial=archive+'.partial',marker=path.join(stage,'eight-artifact-fetch-started'),receipt=path.join(stage,'artifact-delivery-evidence.json')
 assert.ok(!['candidate-package','candidate-package-preparing','verified-package.json','eight-package-stage-started','resident-cutover-started','resident-rehearsal-started'].some(n=>present(path.join(stage,n))))
 if(present(archive)){assert.equal(await digestFile(archive,p.archiveBytes),p.archiveSha256.toLowerCase());return {status:'archive_present',artifactId:p.artifactId,archiveBytes:p.archiveBytes}}
 assert.ok(![marker,partial,receipt].some(p=>present(p)),'Interrupted delivery requires inspection')
 exclusive(marker,JSON.stringify({jobId:p.jobId,artifactId:p.artifactId,sha256:p.archiveSha256.toLowerCase()}))
 const signal=AbortSignal.timeout(Math.min(900000,p.expiresAtUnix*1000-now()))
 const get=(url,headers=API_HEADERS)=>fetcher(url,{method:'GET',headers,redirect:'manual',credentials:'omit',cache:'no-store',signal})
 async function json(url){const r=await get(url);assert.equal(r.status,200);assert.ok(r.headers.get('content-type')?.includes('application/json'));return JSON.parse((await bounded(r,1048576)).toString('utf8'))}
 async function main(){fresh();assert.equal((await json(API+'/git/ref/heads/main')).object?.sha,p.targetSha)}
 await main()
 const a=await json(API+'/actions/artifacts/'+p.artifactId)
 assert.equal(a.id,p.artifactId);assert.equal(a.name,'weave-windows-candidate-'+p.targetSha);assert.equal(a.expired,false);assert.equal(a.size_in_bytes,p.archiveBytes);assert.equal(a.digest?.toLowerCase(),'sha256:'+p.archiveSha256.toLowerCase());assert.equal(a.workflow_run?.id,p.workflowRun);assert.equal(a.workflow_run?.head_branch,'main');assert.equal(a.workflow_run?.head_sha,p.targetSha)
 const r=await json(API+'/actions/runs/'+p.workflowRun)
 assert.equal(r.id,p.workflowRun);assert.equal(r.head_sha,p.targetSha);assert.equal(r.head_branch,'main');assert.equal(r.status,'completed');assert.equal(r.conclusion,'success');assert.equal(r.path,'.github/workflows/windows-release-candidate.yml')
 fresh()
 const zip=API+'/actions/artifacts/'+p.artifactId+'/zip';let response=await get(zip)
 if(token&&[401,403,404].includes(response.status)){await response.body?.cancel().catch(()=>{});response=await get(zip,{...API_HEADERS,Authorization:'Bearer '+token})}
 assert.equal(response.status,302);const url=redirectAddress(response.headers.get('location'));await response.body?.cancel().catch(()=>{})
 response=await get(url,{'Accept':'application/octet-stream'});assert.equal(response.status,200);assert.ok(response.body);assert.equal(response.headers.get('content-encoding')||'identity','identity')
 const length=response.headers.get('content-length');if(length!==null)assert.equal(length,String(p.archiveBytes))
 const fd=fs.openSync(partial,'wx',0o600),h=crypto.createHash('sha256');let n=0
 try{for await(const b of response.body){fresh();n+=b.length;assert.ok(n<=p.archiveBytes);h.update(b);fs.writeFileSync(fd,b)}assert.equal(n,p.archiveBytes);assert.equal(h.digest('hex'),p.archiveSha256.toLowerCase());fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 assert.equal(await digestFile(partial,p.archiveBytes),p.archiveSha256.toLowerCase());await main();fresh()
 fs.linkSync(partial,archive);fs.unlinkSync(partial)
 exclusive(receipt,JSON.stringify({jobId:p.jobId,releaseSha:p.targetSha,workflowRun:p.workflowRun,artifactId:p.artifactId,archiveBytes:p.archiveBytes,archiveSha256:p.archiveSha256.toLowerCase(),downloadOnly:true}))
 return {status:'archive_delivered',artifactId:p.artifactId,archiveBytes:p.archiveBytes}
}
async function main(){
 assert.equal(process.platform,'win32')
 const [stage,pin]=process.argv.slice(2);assert.equal(process.argv.length,4)
 const plan=path.join(stage,'approved-package-stage-plan.json');regular(plan)
 // The exact reviewed existing stager validates the plan. This entry point MUST
 // be invoked only by the owner-local ACL/ledger/power gate, never remotely.
 const {parsePlan}=require('./windows-release-stager.cjs')
 const token=process.env.WEAVE_ARTIFACT_READ_ONCE||'';delete process.env.WEAVE_ARTIFACT_READ_ONCE
 console.log(JSON.stringify(await fetchArtifact(stage,parsePlan(fs.readFileSync(plan),pin),{token})))
}
if(require.main===module)main().catch(()=>{console.error('Delivery refused or interrupted; inspect local marker. No automatic retry.');process.exitCode=1})
module.exports={fetchArtifact,redirectAddress}
