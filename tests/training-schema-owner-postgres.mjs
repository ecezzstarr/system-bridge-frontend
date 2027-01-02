import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import ts from 'typescript'
import * as crypto from 'node:crypto'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const embedded=process.env.WEAVE_TRAINING_SCHEMA_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Use only a disposable loopback PostgreSQL test database or embedded test database.')
const db=embedded?new (require(embedded).PGlite)():new (require('pg').Client)({connectionString:url})
if(!embedded){await db.connect();db.exec=db.query.bind(db)}
const suffix=crypto.randomBytes(6).toString('hex'), schema='weave_train_schema_'+suffix, role='weave_train_role_'+suffix
let createdRole=false,createdSchema=false
const query=async (sql,args)=>{if(/^\s*CREATE TABLE[\s\S]*;[\s\S]*CREATE (?:TABLE|UNIQUE INDEX)/i.test(sql)&&!args)return db.exec(sql);const result=await db.query(sql,args);return {...result,rowCount:result.rowCount??(result.rows.length||result.affectedRows||0)}}
const pool={query,connect:async()=>({query,release(){}})}
const actor='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002'
const load=(file,deps)=>{const module={exports:{}},{outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});new Function('module','exports','require',outputText)(module,module.exports,key=>{if(!(key in deps))throw Error('Unexpected dependency '+key);return deps[key]});return module.exports}
const baseBindings={'server-only':{},'node:crypto':crypto,'@/lib/db':{getPool:()=>pool}}
const prior=process.env.WEAVE_WORKSHOP_ADMIN_IDS, trainingPrior=process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
try {
 process.env.WEAVE_WORKSHOP_ADMIN_IDS=actor; delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
 await db.exec('CREATE ROLE '+role);createdRole=true
 await db.exec('CREATE SCHEMA '+schema);createdSchema=true
 await db.exec('SET search_path='+schema+',pg_catalog; GRANT USAGE ON SCHEMA '+schema+' TO '+role+'; CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL); GRANT SELECT(id,role,is_active), UPDATE(id) ON users TO '+role+';')
 // Existing base-role user lock permission modeled only in this synthetic fixture;
 // training migration does not grant users table mutation.
 await db.query("INSERT INTO users VALUES($1,'admin',true),($2,'admin',true)",[actor,other])
 const migration=fs.readFileSync('migrations/20261222_training_transport_owner_schema.sql','utf8').replaceAll('weave_app',role).replaceAll('public',schema)
 await db.exec(migration);await db.exec(migration)
 const originMigration=fs.readFileSync('migrations/20261223_eight_origin_evidence.sql','utf8').replaceAll('weave_app',role).replaceAll('public',schema)
 await db.exec(originMigration);await db.exec(originMigration)
 const sourceMigration=fs.readFileSync('migrations/20261223_eight_source_transport.sql','utf8').replaceAll('weave_app',role).replaceAll('public',schema)
 await db.exec(sourceMigration);await db.exec(sourceMigration)
 await db.exec('SET ROLE '+role)
 assert.equal((await db.query('SELECT has_schema_privilege(current_user,$1,\'CREATE\') AS ok',[schema])).rows[0].ok,false)
 await assert.rejects(db.exec('CREATE INDEX IF NOT EXISTS weave_laptop_one_open_job ON weave_laptop_jobs(device_id)'),/permission denied|must be owner/)
 const tr=load('lib/laptop-training-transport.ts',baseBindings)
 const wk=load('lib/weave-laptop-worker.ts',{...baseBindings,'@/lib/laptop-training-transport':tr})
 const code=await wk.createLaptopPairing(actor,'Synthetic fixture node','CONNECT LAPTOP')
 const device=await wk.pairLaptop(code.code);assert(device.token)
 await assert.rejects(wk.pairLaptop(code.code),/expired connection code/)
 await assert.rejects(wk.laptopExchange('f'.repeat(64),{action:'heartbeat'}),/refused/)
 assert.equal(await tr.selectedTrainingDevice(),null)
 await assert.rejects(tr.appointTrainingNode(other,device.deviceId,'USE PRIVATE TRAINING NODE'),/own active paired laptop/)
 await tr.appointTrainingNode(actor,device.deviceId,'USE PRIVATE TRAINING NODE')
 const status={ready:true,productionEnabled:false,runs:[],deployment:{current:null,previous:null}}
 await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})
 assert.equal((await tr.requestLaptopTraining(actor)).productionEnabled,false)
 // Synthetic report command only. No install, training, or deployment operation invoked.
 const queued=await tr.requestLaptopTraining(actor,{action:'report',id:'a'.repeat(32)})
 assert.equal(queued.queued,true)
 await assert.rejects(tr.requestLaptopTraining(other),/fresh authenticated report/)
 await assert.rejects(tr.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE'),/Finish or inspect/)
 const job=(await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})).job
 assert.equal(job.payload.action,'report');assert.equal(job.payload.actor,actor)
 assert.equal((await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})).job,null)
 const receipt={action:'training_result',jobId:job.id,lease:job.lease,result:{success:true,result:{synthetic:true}}}
 await assert.rejects(wk.laptopExchange(device.token,{...receipt,lease:'f'.repeat(64)}),/receipt refused/)
 await wk.laptopExchange(device.token,receipt);await wk.laptopExchange(device.token,receipt)
 await assert.rejects(wk.laptopExchange(device.token,{...receipt,result:{success:true,result:{changed:true}}}),/differs/)
 assert.equal((await tr.requestLaptopTraining(actor,undefined,queued.jobId)).status,'completed')
 assert.equal((await db.query('SELECT payload FROM weave_laptop_training_jobs WHERE id=$1',[job.id])).rows[0].payload,null)
 const state=await wk.laptopState();assert(!JSON.stringify(state).includes(device.token));assert(!JSON.stringify(state).includes(job.lease))
 await tr.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE');await assert.rejects(wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status}),/not the appointed/)
 const oldEnv={...process.env}
 try{
  process.env.WEAVE_WORKSHOP_ADMIN_IDS=actor+','+other
  process.env.WEAVE_HOST_PROVIDER='windows'
  process.env.WEAVE_RELEASE_SHA='a'.repeat(40)
  process.env.WEAVE_ORIGIN_LAPTOP_DEVICE_ID=device.deviceId
  const snapshot={windows:true,originProbeAllowed:true}
  await wk.laptopExchange(device.token,{action:'poll',snapshot:{windows:true}})
  await assert.rejects(wk.queueLaptopJob(actor,device.deviceId,'inspect_origin','CHECK WEAVE ORIGIN'),/OriginProbe/)
  await wk.laptopExchange(device.token,{action:'poll',snapshot})
  await assert.rejects(wk.queueLaptopJob(other,device.deviceId,'inspect_origin','CHECK WEAVE ORIGIN'),/appointed Windows/)
  await assert.rejects(wk.queueLaptopJob(actor,device.deviceId,'inspect_origin','YES'),/exact operation/)
  assert.equal((await wk.laptopState(other)).originDeviceId,null)
  assert.equal((await wk.laptopState(actor)).originDeviceId,device.deviceId)
  let acting=other
  const routeDeps={'next/server':{NextResponse:Response},'node:fs/promises':fsp,'node:path':path,'node:crypto':crypto,'@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:true,session:{user:{id:acting}}})},'@/lib/weave-laptop-worker':wk}
  const adminRoute=load('app/api/admin/laptop-worker/route.ts',routeDeps)
  const workerRoute=load('app/api/system/laptop-worker/route.ts',routeDeps)
  const request=(body,token)=>new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
  const queueBody={action:'queue',deviceId:device.deviceId,operation:'inspect_origin',confirmation:'CHECK WEAVE ORIGIN'}
  assert.equal((await adminRoute.POST(request(queueBody))).status,403)
  acting=actor
  const queuedResponse=await adminRoute.POST(request(queueBody))
  assert.equal(queuedResponse.status,201)
  const queued=await queuedResponse.json()
  assert.match(await wk.eightReadOriginEvidence(actor),/queued/)
  assert.match(await wk.eightReadOriginEvidence(other),/No active appointed/)
  const job=(await (await workerRoute.POST(request({action:'poll',snapshot},device.token))).json()).job
  assert.equal(job.id,queued.jobId);assert.equal(job.operation,'inspect_origin')
  const ready={status:'ready',release:process.env.WEAVE_RELEASE_SHA,checks:{database:true,accounts:true,media:true,fileFolders:true}}
  const receipt={action:'result',jobId:job.id,lease:job.lease,status:'succeeded',code:'origin_checked',snapshot,originEvidence:{loopback:ready,canonical:ready}}
  await assert.rejects(wk.laptopExchange(device.token,{...receipt,lease:'f'.repeat(64)}),/receipt refused/)
  await assert.rejects(wk.laptopExchange(device.token,{...receipt,snapshot:{windows:true}}),/Local origin permission/)
  await assert.rejects(wk.laptopExchange(device.token,{...receipt,originEvidence:{loopback:{...ready,checks:{database:false,accounts:true,media:true,fileFolders:true}},canonical:ready}}),/Inconsistent/)
  assert.equal((await workerRoute.POST(request(receipt,device.token))).status,200)
  await wk.laptopExchange(device.token,receipt)
  await assert.rejects(wk.laptopExchange(device.token,{...receipt,originEvidence:{loopback:{status:'unverified',release:null,checks:null},canonical:ready}}),/differs/)
  assert.match(await wk.eightReadOriginEvidence(actor),/Both paths report matching readiness/)
  assert.match(await wk.eightReadOriginEvidence(other),/No active appointed/)
  const oldJob=await wk.queueLaptopJob(actor,device.deviceId,'inspect_origin','CHECK WEAVE ORIGIN')
  const claimedOld=(await wk.laptopExchange(device.token,{action:'poll',snapshot})).job
  assert.equal(claimedOld.id,oldJob.jobId??oldJob.id)
  const legacy={...ready,checks:{database:true,accounts:true,media:true}}
  const oldReceipt={...receipt,jobId:claimedOld.id,lease:claimedOld.lease,originEvidence:{loopback:legacy,canonical:legacy}}
  await wk.laptopExchange(device.token,oldReceipt)
  await wk.laptopExchange(device.token,oldReceipt)
  assert.match(await wk.eightReadOriginEvidence(actor),/Local application readiness is unverified/)
  assert.doesNotMatch(await wk.eightReadOriginEvidence(actor),/Both paths report matching readiness/)
  process.env.WEAVE_RELEASE_SHA='b'.repeat(40)
  assert.match(await wk.eightReadOriginEvidence(actor),/No fresh inspection receipt/)
  const pending=await wk.queueLaptopJob(actor,device.deviceId,'inspect_origin','CHECK WEAVE ORIGIN')
  process.env.WEAVE_RELEASE_SHA='c'.repeat(40)
  assert.equal((await wk.laptopExchange(device.token,{action:'poll',snapshot})).job,null)
  assert.equal((await wk.laptopState(actor)).jobs.find(j=>j.id===pending.jobId).status,'cancelled')
  console.log('PASS: restricted origin migration, actor and device scope, exact approval, opt-in, authenticated lease, replay, malformed evidence, current release cancellation.')
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eight-transport-fixture-'))
  try{
   const repo=path.join(temp,'repo'),root=path.join(temp,'root'),plan=path.join(temp,'plan.json')
   fs.mkdirSync(repo);fs.mkdirSync(root);fs.mkdirSync(path.join(repo,'lib'))
   fs.writeFileSync(path.join(repo,'WEAVE_SOURCE_REPO_ONLY'),'WEAVE DEV SOURCE ONLY')
   fs.writeFileSync(path.join(root,'WEAVE_DISPOSABLE_SOURCE_ROOT'),'WEAVE SOURCE REHEARSAL ONLY')
   const git=process.platform==='win32'?execFileSync('where.exe',['git.exe'],{encoding:'utf8'}).split(/\r?\n/)[0].trim():execFileSync('which',['git'],{encoding:'utf8'}).trim()
   const g=args=>execFileSync(git,args,{cwd:repo,stdio:['ignore','pipe','pipe'],encoding:'utf8'}).trim()
   const original='export const value=1\n'
   fs.writeFileSync(path.join(repo,'lib','value.mjs'),original)
   g(['init']);g(['add','.']);g(['-c','user.name=Fixture','-c','user.email=fixture@invalid','commit','-m','fixture'])
   const revision=g(['rev-parse','HEAD']),hash=x=>crypto.createHash('sha256').update(x).digest('hex')
   const bytes=JSON.stringify({revision,test:'syntax-only',files:[{path:'lib/value.mjs',originalSha256:hash(original),edits:[{before:'=1',after:'=2'}]}]})
   fs.writeFileSync(plan,bytes)
   const planSha=hash(bytes),sourceBody={action:'queue',deviceId:device.deviceId,operation:'rehearse_source',revision,planSha,confirmation:'REHEARSE '+planSha}
   const {sourceWorker}=require('../scripts/eight-source-worker.cjs')
   const localConfig={git,repo,root,plan,approval:'REHEARSE '+planSha}
   let queuedSource=false,receiptCount=0,firstReceipt,sourceJob
   const exchange=async body=>{
    const response=await workerRoute.POST(request(body,device.token))
    const reply=await response.json()
    assert.equal(response.status,200,JSON.stringify(reply))
    if(body.action==='source_poll'&&!queuedSource){
     queuedSource=true
     acting=other;assert.equal((await adminRoute.POST(request(sourceBody))).status,403)
     acting=actor;assert.equal((await adminRoute.POST(request({...sourceBody,confirmation:'YES'}))).status,400)
     assert.equal((await adminRoute.POST(request({...sourceBody,revision:'b'.repeat(40)}))).status,409)
     const queued=await adminRoute.POST(request(sourceBody));assert.equal(queued.status,201);sourceJob=(await queued.json()).jobId
     assert.equal((await wk.laptopState(other)).jobs.some(j=>j.id===sourceJob),false)
     assert.equal((await wk.laptopExchange(device.token,{action:'poll',snapshot:{windows:true}})).job,null)
    }
    if(body.action==='source_result'){
     receiptCount++
     if(receiptCount===1){firstReceipt=body;throw Error('Synthetic lost response')}
     assert.deepEqual(body,firstReceipt)
    }
    return reply
   }
   const outcome=await sourceWorker(localConfig,exchange,{pause:async()=>{},attempts:4})
   assert.deepEqual(outcome,{status:'succeeded',passed:true});assert.equal(receiptCount,2)
   assert.equal(fs.readdirSync(root).filter(n=>n.startsWith('weave-source-')).length,1)
   assert.equal(g(['status','--porcelain']),'')
   assert.equal((await wk.laptopState(actor)).devices.find(d=>d.id===device.deviceId).snapshot.sourceRehearsalAllowed,false)
   assert.match(await wk.eightReadSourceRehearsal(actor),/All fixed syntax checks passed/)
   assert.match(await wk.eightReadSourceRehearsal(other),/No source rehearsal belongs/)
   assert.deepEqual(await wk.eightPassedSourceReceipt(actor),firstReceipt.sourceReceipt)
   assert.equal(await wk.eightPassedSourceReceipt(other),null)
   const altered={...firstReceipt,sourceReceipt:{...firstReceipt.sourceReceipt,planSha256:'f'.repeat(64)}}
   assert.equal((await workerRoute.POST(request(altered,device.token))).status,400)
   const wrongLane={...firstReceipt,action:'result'}
   assert.equal((await workerRoute.POST(request(wrongLane,device.token))).status,403)
   assert.equal((await workerRoute.POST(request(firstReceipt,'f'.repeat(64)))).status,401)
   const count=fs.readdirSync(root).length
   await assert.rejects(sourceWorker(localConfig,async body=>body.action==='source_done'?{accepted:true}:{job:{id:sourceJob,lease:'e'.repeat(64),operation:'rehearse_source',revision,planSha,command:'arbitrary'}},{pause:async()=>{},attempts:1}),/does not match/)
   assert.equal(fs.readdirSync(root).length,count)
   await assert.rejects(sourceWorker({...localConfig,approval:'REHEARSE '+ 'f'.repeat(64)},async()=>{throw Error('Must not contact worker')},{attempts:1}),/Owner-local plan approval/)

   console.log('PASS: owner-local real Git rehearsal via actual authenticated paired queue/poll/result HTTP handlers; exact plan pin, owner isolation, separate lane, one run on lost response, malformed and wrong-token refusal.')
  }finally{fs.rmSync(temp,{recursive:true,force:true})}

 }finally{for(const k of ['WEAVE_WORKSHOP_ADMIN_IDS','WEAVE_HOST_PROVIDER','WEAVE_RELEASE_SHA','WEAVE_ORIGIN_LAPTOP_DEVICE_ID']){if(oldEnv[k]===undefined)delete process.env[k];else process.env[k]=oldEnv[k]}}
 await wk.revokeLaptop(actor,device.deviceId,'DISCONNECT LAPTOP');await assert.rejects(wk.laptopExchange(device.token,{action:'heartbeat'}),/refused/)
 console.log('PASS: seven owner-managed training tables, owner DDL refused, restricted actual pairing/status/node/report/poll/receipt replay/payload scrub/revocation. No worker instruction executed or checkpoint activated.')
}finally{if(prior===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS;else process.env.WEAVE_WORKSHOP_ADMIN_IDS=prior;if(trainingPrior===undefined)delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID;else process.env.WEAVE_FLAME_TRAINING_DEVICE_ID=trainingPrior;try{await db.exec('ROLLBACK');await db.exec('RESET ROLE');if(createdSchema)await db.exec('DROP SCHEMA '+schema+' CASCADE');if(createdRole)await db.exec('DROP ROLE '+role)}finally{await (embedded?db.close():db.end())}}
