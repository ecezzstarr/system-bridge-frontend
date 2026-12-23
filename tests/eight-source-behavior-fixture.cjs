const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {spawnSync,execFileSync}=require('node:child_process')
const {sourceWorker}=require('../scripts/eight-source-worker.cjs')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const tmpbase=fs.realpathSync(os.tmpdir()),tmp=fs.mkdtempSync(path.join(tmpbase,'eight-fixed-behavior-'))
const repo=path.join(tmp,'repo'),root=path.join(tmp,'root')
const git=process.platform==='win32'?execFileSync('where.exe',['git.exe'],{encoding:'utf8'}).split(/\r?\n/)[0].trim():execFileSync('which',['git'],{encoding:'utf8'}).trim()
const env={PATH:[path.dirname(git),path.dirname(process.execPath)].join(path.delimiter),...(process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{}),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_CONFIG_COUNT:'0',GIT_TERMINAL_PROMPT:'0'}
const g=(args,opts={})=>execFileSync(git,args,{cwd:repo,encoding:'utf8',env,stdio:['ignore','pipe','pipe'],...opts}).trim()
const original='export function total(quantity,unitPrice){return quantity+unitPrice}\n'
const bad='export function total(quantity,unitPrice){return quantity*unitPrice+1}\n'
const good='export function total(quantity,unitPrice){return quantity*unitPrice}\n'
async function main(){
 fs.mkdirSync(repo);fs.mkdirSync(root);fs.mkdirSync(path.join(repo,'lib'))
 fs.writeFileSync(path.join(repo,'WEAVE_SOURCE_REPO_ONLY'),'WEAVE DEV SOURCE ONLY')
 fs.writeFileSync(path.join(root,'WEAVE_DISPOSABLE_SOURCE_ROOT'),'WEAVE SOURCE REHEARSAL ONLY')
 const file='lib/total.mjs',source=path.join(repo,file)
 fs.writeFileSync(source,original);g(['init']);g(['config','core.autocrlf','false']);g(['add','.']);g(['-c','user.name=Fixture','-c','user.email=fixture@invalid','commit','-m','Synthetic base'])
 const revision=g(['rev-parse','HEAD'])
 const fixedTest="import assert from 'node:assert/strict'; import {pathToFileURL} from 'node:url'; const {total}=await import(pathToFileURL(process.argv[1])); assert.equal(total(2,5),10); assert.equal(total(0,5),0); assert.equal(total(3,7),21);"
 let approved
 for(const [label,text,expected] of [['bad',bad,1],['corrected',good,0]]){
  const plan=path.join(tmp,label+'.json'),bytes=JSON.stringify({revision,test:'syntax-only',files:[{path:file,originalSha256:hash(original),edits:[{before:original.trimEnd(),after:text.trimEnd()}]}]});fs.writeFileSync(plan,bytes)
  const planSha=hash(bytes),config={git,repo,root,plan,approval:'REHEARSE '+planSha},old=new Set(fs.readdirSync(root)),id=crypto.randomUUID(),lease=crypto.randomBytes(32).toString('hex')
  let receipt
  const outcome=await sourceWorker(config,async body=>{
   if(body.action==='source_poll')return {job:{id,lease,operation:'rehearse_source',revision,planSha}}
   if(body.action==='source_result'){assert.equal(body.jobId,id);assert.equal(body.lease,lease);receipt=body.sourceReceipt;return {accepted:true}}
   if(body.action==='source_done')return {accepted:true}
   throw Error('Unexpected synthetic action')
  },{attempts:1,pause:async()=>{}})
  assert.deepEqual(outcome,{status:'succeeded',passed:true})
  const created=fs.readdirSync(root).filter(n=>!old.has(n));assert.equal(created.length,1)
  const snapshot=path.join(root,created[0],file),actual=fs.readFileSync(snapshot)
  // The fixed behavior test executes only these two known synthetic blobs,
  // never arbitrary proposed source or the production application.
  assert.equal(actual.toString(),text);assert.equal(hash(actual),receipt.files[0].editedSha256);assert.equal(receipt.planSha256,planSha)
  const test=spawnSync(process.execPath,['--input-type=module','-e',fixedTest,snapshot],{cwd:path.join(root,created[0]),env,timeout:6000,maxBuffer:8192,windowsHide:true,encoding:'utf8'})
  assert.equal(test.status,expected,label);assert.equal(g(['status','--porcelain']),'')
  if(expected===0)approved={snapshot,hash:receipt.files[0].editedSha256}
 }
 assert(approved);const bytes=fs.readFileSync(approved.snapshot);assert.equal(hash(bytes),approved.hash)
 fs.writeFileSync(source,bytes);g(['add',file]);g(['-c','user.name=Fixture','-c','user.email=fixture@invalid','commit','-m','Correct synthetic calculation'])
 const candidate=g(['rev-parse','HEAD']);assert.equal(g(['rev-parse','HEAD^']),revision);assert.equal(g(['diff-tree','--no-commit-id','--name-only','-r',candidate]),file)
 const bytesAtCommit=execFileSync(git,['cat-file','blob',candidate+':'+file],{cwd:repo,env});assert.equal(hash(bytesAtCommit),approved.hash)
 console.log('Eight fixed synthetic behavior: syntax-valid wrong calculation failed; correction passed; exact direct-child Git blob matched the reviewed receipt. No production or arbitrary code executed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{const real=fs.realpathSync(tmp);if(path.dirname(real)===tmpbase&&path.basename(real).startsWith('eight-fixed-behavior-'))fs.rmSync(real,{recursive:true,force:true});else throw Error('Refused cleanup outside exact fixture root')})
