const assert=require('node:assert/strict')
const fs=require('node:fs')
const {stripTypeScriptTypes}=require('node:module')
const {createHash,randomBytes,randomUUID}=require('node:crypto')
function load(pool){
 const source=stripTypeScriptTypes(fs.readFileSync('lib/laptop-training-transport.ts','utf8').replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})
 return new Function('getPool','createHash','randomBytes',source+'\nreturn {trainingAction,trainingExchange,requestLaptopTraining,selectedTrainingDevice,trainingNodeOptions,appointTrainingNode}')( ()=>pool,createHash,randomBytes)
}
const lib=load(null),actor=randomUUID()
assert.throws(()=>lib.trainingAction({action:'exec',command:'anything'},actor))
assert.throws(()=>lib.trainingAction({action:'train',sha:'a'.repeat(64),steps:2001,confirmation:'START TRAINING'},actor))
assert.throws(()=>lib.trainingAction({action:'activate',id:'../escape',sha:'a'.repeat(64),confirmation:'DEPLOY PILOT'},actor))
assert.deepEqual(lib.trainingAction({action:'deactivate',confirmation:'DEACTIVATE PILOT',url:'https://evil',actor:'spoof'},actor),{action:'deactivate',actor,confirmation:'DEACTIVATE PILOT'})
assert.throws(()=>lib.trainingAction({action:'appoint_node',deviceId:randomUUID()},actor),'Node appointment is a separate authorized action, never a native job')
const snapshots={Eight:'a'.repeat(64),Echo:'b'.repeat(64),River:'c'.repeat(64)}
const cycle={action:'train_cycle',snapshots,steps:240,confirmation:'APPROVE PRIVATE FLAME CANDIDATES'}
assert.deepEqual(lib.trainingAction({...cycle,actor:'spoof',activate:true},actor),{...cycle,actor})
assert.throws(()=>lib.trainingAction({...cycle,steps:241},actor))
assert.throws(()=>lib.trainingAction({...cycle,snapshots:{...snapshots,Echo:snapshots.Eight}},actor))
assert.throws(()=>lib.trainingAction({...cycle,confirmation:'START TRAINING'},actor))
console.log('Training action allowlist, bounds, artifact references and server actor passed')
;(async()=>{
 const source=stripTypeScriptTypes(fs.readFileSync('app/api/admin/flame-training/route.ts','utf8').replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})
 const denied={status:401}
 const route=new Function('requireWorkshopAuthorization',source+'\nreturn {GET,POST}')(async()=>({authorized:false,response:denied}))
 const malicious={get body(){throw Error('Unauthorized bodies must not be read')}}
 assert.equal(await route.GET(malicious),denied)
 assert.equal(await route.POST(malicious),denied)
 const approved=new Function('requireWorkshopAuthorization','NextResponse','ensureLaptopSchema','selectedTrainingDevice','requestLaptopTraining',source+'\nreturn {POST}')(
  async()=>({authorized:true,session:{user:{id:actor}}}),{json:(body,options)=>({body,...options})},async()=>{},async()=>actor,
  async (verified,payload)=>({checked:lib.trainingAction(payload,verified),queued:true}))
 const answer=await approved.POST(new Request('http://localhost/api/admin/flame-training',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...cycle,actor:'spoof'})}))
 assert.equal(answer.status,200)
 assert.deepEqual(answer.body.result.checked,{...cycle,actor})
 console.log('Training workshop authorization precedes node selection, schema access and body consumption')
})().catch(e=>{console.error(e);process.exitCode=1})
if(process.env.WEAVE_LAPTOP_TEST_DATABASE_URL)(async()=>{
 const {Pool}=require('pg'),{load:loadLaptop}=require('./laptop-worker-regression.cjs')
 const control=new Pool({connectionString:process.env.WEAVE_LAPTOP_TEST_DATABASE_URL})
 const schema='training_test_'+randomBytes(6).toString('hex')
 await control.query('CREATE SCHEMA '+schema)
 const pool=new Pool({connectionString:process.env.WEAVE_LAPTOP_TEST_DATABASE_URL,options:'-c search_path='+schema+',public'})
 const prior=process.env.WEAVE_FLAME_TRAINING_DEVICE_ID,priorAdmin=process.env.WEAVE_WORKSHOP_ADMIN_IDS
 try{
  await pool.query('CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean)')
  await pool.query("INSERT INTO users VALUES($1,'admin',true)",[actor])
  process.env.WEAVE_WORKSHOP_ADMIN_IDS=actor
  const transport=load(pool),laptop=loadLaptop(pool,transport.trainingExchange)
  const pairing=await laptop.createLaptopPairing(actor,'Synthetic node','CONNECT LAPTOP')
  const device=await laptop.pairLaptop(pairing.code)
  delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
  assert.equal(await transport.selectedTrainingDevice(),null)
  await assert.rejects(transport.appointTrainingNode(actor,device.deviceId,'YES'))
  const otherActor=randomUUID()
  await pool.query("INSERT INTO users VALUES($1,'admin',true)",[otherActor])
  await assert.rejects(transport.appointTrainingNode(otherActor,device.deviceId,'USE PRIVATE TRAINING NODE'))
  await assert.rejects(transport.appointTrainingNode(actor,randomUUID(),'USE PRIVATE TRAINING NODE'))
  await transport.appointTrainingNode(actor,device.deviceId,'USE PRIVATE TRAINING NODE')
  assert.equal(await transport.selectedTrainingDevice(),device.deviceId)
  assert.deepEqual((await transport.trainingNodeOptions(actor)).devices.map(d=>d.id),[device.deviceId])
  assert.deepEqual((await transport.trainingNodeOptions(otherActor)).devices,[])
  process.env.WEAVE_FLAME_TRAINING_DEVICE_ID=device.deviceId
  await assert.rejects(transport.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE'))
  delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
  const status={ready:true,productionEnabled:false,corpus:null,runs:[],deployment:{current:null,previous:null}}
  await laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})
  assert.equal((await laptop.laptopState()).devices.find(d=>d.id===device.deviceId).online,true)
  assert.deepEqual(await transport.requestLaptopTraining(actor),status)
  const queued=await transport.requestLaptopTraining(actor,{action:'deactivate',confirmation:'DEACTIVATE PILOT'})
  await assert.rejects(transport.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE'))
  await assert.rejects(transport.requestLaptopTraining(actor,{action:'deactivate',confirmation:'DEACTIVATE PILOT'}))
  const claims=await Promise.all([laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status}),laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})])
  assert.equal(claims.filter(c=>c.job).length,1)
  const job=claims.find(c=>c.job).job
  const receipt={action:'training_result',jobId:job.id,lease:job.lease,result:{success:true,result:{current:null}}}
  await assert.rejects(laptop.laptopExchange(device.token,{...receipt,lease:'f'.repeat(64)}))
  await laptop.laptopExchange(device.token,receipt)
  await laptop.laptopExchange(device.token,receipt)
  await assert.rejects(laptop.laptopExchange(device.token,{...receipt,result:{success:true,result:{changed:true}}}))
  assert.equal((await transport.requestLaptopTraining(actor,undefined,queued.jobId)).status,'completed')
  assert.equal((await pool.query('SELECT payload FROM weave_laptop_training_jobs WHERE id=$1',[job.id])).rows[0].payload,null)
  await transport.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE')
  assert.equal(await transport.selectedTrainingDevice(),null)
  await assert.rejects(laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status}))
  await transport.appointTrainingNode(actor,device.deviceId,'USE PRIVATE TRAINING NODE')
  await transport.requestLaptopTraining(actor,{action:'deactivate',confirmation:'DEACTIVATE PILOT'})
  const exp=(await laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})).job
  await pool.query("UPDATE weave_laptop_training_jobs SET expires_at=now()-interval '1 minute' WHERE id=$1",[exp.id])
  await assert.rejects(laptop.laptopExchange(device.token,{...receipt,jobId:exp.id,lease:exp.lease}))
  await pool.query("UPDATE weave_laptop_training_status SET received_at=now()-interval '2 minutes' WHERE device_id=$1",[device.deviceId])
  await assert.rejects(transport.requestLaptopTraining(actor))
  const scrubbed=(await pool.query('SELECT status,payload FROM weave_laptop_training_jobs WHERE id=$1',[exp.id])).rows[0]
  assert.equal(scrubbed.status,'indeterminate')
  assert.equal(scrubbed.payload,null,'Expired payload must clear even when the node is offline')
  await laptop.revokeLaptop(actor,device.deviceId,'DISCONNECT LAPTOP')
  await assert.rejects(laptop.laptopExchange(device.token,{action:'training_poll',trainingStatus:status}))
  console.log('Training PostgreSQL: authenticated node, queue/claim races, receipt replay, expiry, payload removal and revocation passed')
 }finally{
  if(prior===undefined)delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID;else process.env.WEAVE_FLAME_TRAINING_DEVICE_ID=prior
  if(priorAdmin===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS;else process.env.WEAVE_WORKSHOP_ADMIN_IDS=priorAdmin
  await pool.end();await control.query('DROP SCHEMA '+schema+' CASCADE');await control.end()
 }
})().catch(e=>{console.error(e);process.exitCode=1})

