'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {fetchArtifact,redirectAddress}=require('../selfhost/windows-release-artifact.cjs')
const bytes=Buffer.from('synthetic exact artifact bytes')
const sha='a'.repeat(40),previous='b'.repeat(40),digest=crypto.createHash('sha256').update(bytes).digest('hex')
const p={targetSha:sha,previousSha:previous,jobId:'00000000-0000-4000-8000-000000000001',workflowRun:123,artifactId:456,archiveBytes:bytes.length,archiveSha256:digest,expiresAtUnix:Math.floor(Date.now()/1000)+600}
const API='https://api.github.com/repos/ecezzstarr/system-bridge-frontend',blob='https://productionresultssa1.blob.core.windows.net/a?opaque=1'
function dir(t){const d=fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()),'weave-delivery-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));const s=path.join(d,'release-checkpoint-'+sha.slice(0,7));fs.mkdirSync(s);return s}
function stub(opt={}){
 const calls=[];let mains=0
 const fetcher=async(url,q)=>{calls.push({url,q});assert.equal(q.redirect,'manual');assert.equal(q.credentials,'omit')
  if(url===API+'/git/ref/heads/main'){mains++;return Response.json({object:{sha:opt.changed&&mains===2?previous:sha}})}
  if(url===API+'/actions/artifacts/456')return Response.json({id:456,name:'weave-windows-candidate-'+sha,expired:false,size_in_bytes:bytes.length,digest:'sha256:'+digest,workflow_run:{id:123,head_branch:'main',head_sha:sha},...opt.artifact})
  if(url===API+'/actions/runs/123')return Response.json({id:123,head_sha:sha,head_branch:'main',status:'completed',conclusion:'success',path:'.github/workflows/windows-release-candidate.yml',...opt.run})
  if(url===API+'/actions/artifacts/456/zip'){if(opt.auth&&!q.headers.Authorization)return new Response(null,{status:401});return new Response(null,{status:302,headers:{location:opt.redirect||blob}})}
  assert.equal(url,blob);assert.equal(q.headers.Authorization,undefined);return new Response(opt.payload||bytes)
 };return {calls,fetcher}
}
test('anonymous exact delivery, no replay traffic, durable receipt',async t=>{const s=dir(t),a=stub();assert.equal((await fetchArtifact(s,p,a)).status,'archive_delivered');assert.deepEqual(fs.readFileSync(path.join(s,'artifact-456-connector.zip')),bytes);assert.equal(JSON.parse(fs.readFileSync(path.join(s,'artifact-delivery-evidence.json'))).downloadOnly,true);const n=a.calls.length;assert.equal((await fetchArtifact(s,p,a)).status,'archive_present');assert.equal(a.calls.length,n)})
test('credential only on fixed API retry',async t=>{const s=dir(t),a=stub({auth:true});await fetchArtifact(s,p,{...a,token:'test_read_only_credential_123456'});const auth=a.calls.filter(c=>c.q.headers.Authorization);assert.equal(auth.length,1);assert.equal(auth[0].url,API+'/actions/artifacts/456/zip');assert.ok(!JSON.stringify(fs.readdirSync(s).map(n=>fs.readFileSync(path.join(s,n),'utf8'))).includes('test_read_only_credential'))})
test('redirect destinations fail closed',()=>{for(const u of ['http://productionresultssa1.blob.core.windows.net/a','https://127.0.0.1/x','https://evil.example/x','https://productionresultssa1.blob.core.windows.net.evil.example/a','https://x@productionresultssa1.blob.core.windows.net/a','https://productionresultssa1.blob.core.windows.net:444/a'])assert.throws(()=>redirectAddress(u))})
for(const [name,opt] of [['wrong digest',{artifact:{digest:'sha256:'+'0'.repeat(64)}}],['failed run',{run:{conclusion:'failure'}}],['untrusted redirect',{redirect:'https://evil.example/'}],['short stream',{payload:bytes.subarray(0,4)}],['oversized stream',{payload:Buffer.concat([bytes,bytes])}],['corrupted stream',{payload:Buffer.alloc(bytes.length)}],['main changed',{changed:true}]]){
 test(name+' refuses final archive and repeat',async t=>{const s=dir(t),a=stub(opt);await assert.rejects(fetchArtifact(s,p,a));assert.ok(!fs.existsSync(path.join(s,'artifact-456-connector.zip')));assert.ok(fs.existsSync(path.join(s,'eight-artifact-fetch-started')));const n=a.calls.length;await assert.rejects(fetchArtifact(s,p,a));assert.equal(a.calls.length,n)})
}
test('expired approval / existing stage refused before network',async t=>{const s=dir(t),a=stub();await assert.rejects(fetchArtifact(s,{...p,expiresAtUnix:1},a));fs.mkdirSync(path.join(s,'candidate-package'));await assert.rejects(fetchArtifact(s,p,a));assert.equal(a.calls.length,0)})
test('wrong delivered archive never overwritten',async t=>{const s=dir(t),a=stub(),f=path.join(s,'artifact-456-connector.zip');fs.writeFileSync(f,'unrelated');await assert.rejects(fetchArtifact(s,p,a));assert.equal(a.calls.length,0);assert.equal(fs.readFileSync(f,'utf8'),'unrelated')})
