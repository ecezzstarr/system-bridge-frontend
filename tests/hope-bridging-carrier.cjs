// Service-level regression using a disposable in-memory transaction double.
// The production migration and actual PostgreSQL locking require a separate DB integration run.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
function load(file,deps={}){
  const exports={}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,
    {exports,require:n=>{if(n in deps)return deps[n];throw Error(n)},console,Date,URL})
  return exports
}
const policy=load('lib/hope-bridging-policy.ts')
assert.equal(policy.validBridgingPrice(1000),true)
assert.equal(policy.validBridgingPrice(5000),true)
assert.equal(policy.validBridgingPrice(10000),true)
for(const x of [0,999,2000,'1000',10000.1,Infinity])assert.equal(policy.validBridgingPrice(x),false)
assert.equal(policy.publicProfile('javascript:alert(1)'),null)
assert.equal(policy.publicProfile('https://example.com/a?access_token=private'),'https://example.com/a')
assert.equal(policy.publicProfile('https://facebook.com/profile.php?id=123'),'https://facebook.com/profile.php?id=123')
assert.equal(policy.normalizeBuyerContact('TEST@Example.com'),'test@example.com')
assert.equal(policy.normalizeBuyerContact('+234 (801) 234-5678'),'2348012345678')
assert.equal(policy.normalizeBuyerContact('unknown'),null)
assert.equal(policy.eligibleCaseClaim('forensic','a',['forensic'],{mandate_id:'a'}),false)
assert.equal(policy.eligibleCaseClaim('attorney','a',['mandate'],{}),false)
assert.equal(policy.eligibleCaseClaim('mandate','a',['mandate'],{mandate_id:'b'}),false)
assert.equal(policy.eligibleCaseClaim('forensic','c',['forensic'],{mandate_id:'a',attorney_id:'b'}),true)

const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const admin={id:uuid(1),role:'admin'},bridge={id:uuid(2),role:'bridger'},other={id:uuid(3),role:'bridger'},mandate={id:uuid(4),role:'bridger'},attorney={id:uuid(5),role:'bridger'},forensic={id:uuid(6),role:'bridger'},unappointed={id:uuid(7),role:'bridger'}
const appointments=new Map([[mandate.id,['mandate','forensic']],[attorney.id,['lawyer']],[forensic.id,['forensic']],[unappointed.id,['mandate']]])
let job, snapshot, purchase, history=[]
const client={
  release(){},
  async query(raw,args=[]){
    const sql=raw.replace(/\s+/g,' ').trim()
    if(sql==='BEGIN'){snapshot=job&&{...job};return {rows:[]}}
    if(sql==='COMMIT')return {rows:[]}
    if(sql==='ROLLBACK'){job=snapshot;return {rows:[]}}
    if(sql.startsWith('SELECT id FROM users'))return {rows:[{id:args[0]}]}
    if(sql.startsWith('INSERT INTO hope_bridging_jobs')){
      if(job)throw Object.assign(Error('duplicate'),{code:'23505'})
      job={id:uuid(9),platform:args[0],username:args[1],profile_url:args[2],occupation:args[3],price_ngn:args[4],stage:'available'}
      return {rows:[{id:job.id}]}
    }
    if(sql.startsWith('INSERT INTO hope_bridging_events')){history.push(args);return {rows:[]}}
    if(sql.startsWith('SELECT * FROM hope_bridging_jobs WHERE id='))return {rows:job?.id===args[0]?[{...job}]:[]}
    if(sql.includes('FROM weave_guidance_staff_applications'))return {rows:appointments.get(args[0])?.includes(args[1])?[{}]:[]}
    if(sql.includes('FROM weave_regional_manager_appointments'))return {rows:args[0]===mandate.id?[{}]:[]}
    if(sql.includes('FROM file_folder_purchases'))return {rows:purchase&&purchase.ref===args[0]&&purchase.status==='confirmed'&&purchase.bridger===args[1]?[purchase]:[]}
    if(sql.includes('FROM client_file_folders'))return {rows:[{}]}
    if(sql.startsWith('UPDATE hope_bridging_jobs SET ')){
      const assignments=sql.slice('UPDATE hope_bridging_jobs SET '.length,sql.indexOf(',updated_at=now() WHERE'))
      for(const expr of assignments.split(',')){
        let [key,value]=expr.split('=')
        job[key]=value==='NULL'?null:value==='now()'?new Date():value.startsWith('$')?args[Number(value.slice(1))-1]:value.slice(1,-1)
      }
      return {rows:[]}
    }
    throw Error('Unexpected query '+sql)
  }
}
const service=load('lib/hope-bridging.ts',{
  '@/lib/db':{getPool:()=>({connect:async()=>client,query:(...args)=>client.query(...args)})},
  '@/lib/deposit-notifications':{notifyUser:async()=>true,notifyAdministrators:async()=>true},
  '@/lib/weave-guidance-departments':{getGuidanceStaffDepartments:async a=>appointments.get(a.id)||[]},
  '@/lib/regional-manager-commission':{ensureRegionalManagerCommissionSchema:async()=>{}},
  '@/lib/hope-bridging-schema':{ensureHopeBridgingSchema:async()=>{}},
  '@/lib/hope-bridging-policy':policy
})
const publish={action:'publish',platform:'Threads',username:'@QA',profileUrl:'https://threads.com/@qa',occupation:'Tailor',priceNgn:5000}
const run=(a,action,extra={})=>service.mutateBridging(a,{action,id:uuid(9),...extra})
const note='Prospect explicitly agreed to continue with the company.'
async function test(){
  await assert.rejects(service.mutateBridging(bridge,publish),/Administrations/)
  await assert.rejects(service.mutateBridging(admin,{...publish,priceNgn:2000}),/Choose/)
  await service.mutateBridging(admin,publish)
  await assert.rejects(service.mutateBridging(admin,publish),/already recorded/)
  await run(bridge,'claim')
  assert.equal(job.stage,'bridging')
  await assert.rejects(run(other,'claim'),/no longer available/)
  await assert.rejects(run(other,'submit',{note,willingConnection:true}),/assigned Bridger/)
  await assert.rejects(run(bridge,'submit',{note}),/agreed/)
  await run(bridge,'submit',{note,willingConnection:true})
  assert.equal(policy.connectionPaymentState(job),'not_earned')
  await assert.rejects(run(bridge,'verify',{note}),/Administrations/)
  await assert.rejects(run(mandate,'claim_case'),/appointment/)
  await run(admin,'return',{note:'Please document the agreed handoff channel.'})
  assert.equal(job.stage,'bridging')
  await run(bridge,'submit',{note,willingConnection:true})
  await run(admin,'verify',{note})
  assert.equal(job.stage,'mandate')
  assert.equal(policy.connectionPaymentState(job),'due','Connection earns the fixed amount even with no purchase')
  await assert.rejects(run(admin,'record_payment',{amountNgn:1000,paymentReference:'transfer-ABC',paidExternally:true}),/full earned amount/)
  await run(admin,'record_payment',{amountNgn:5000,paymentReference:'transfer-ABC',paidExternally:true})
  assert.equal(policy.connectionPaymentState(job),'paid')
  await assert.rejects(run(admin,'record_payment',{amountNgn:5000,paymentReference:'transfer-ABC',paidExternally:true}),/already recorded/)
  await assert.rejects(run(unappointed,'claim_case'),/appointment/)
  await assert.rejects(run(attorney,'claim_case'),/appointment/)
  await run(mandate,'claim_case')
  await run(mandate,'complete_case',{note})
  assert.equal(job.stage,'attorney')
  await run(attorney,'claim_case')
  await assert.rejects(run(attorney,'complete_case',{note,buyerContact:'bad'}),/agreed purchase email/)
  await run(attorney,'complete_case',{note,buyerContact:'buyer@example.com'})
  assert.equal(job.stage,'forensic')
  await assert.rejects(run(mandate,'claim_case'),/independent/)
  await run(forensic,'claim_case')
  purchase={ref:'purchase-hash',file_number:'QA-FF',email:'buyer@example.com',status:'pending',bridger:mandate.id}
  await assert.rejects(run(forensic,'complete_case',{note,purchaseSource:'direct',purchaseReference:purchase.ref}),/No unique verified/)
  purchase.status='confirmed';purchase.email='different@example.com'
  await assert.rejects(run(forensic,'complete_case',{note,purchaseSource:'direct',purchaseReference:purchase.ref}),/does not match/)
  purchase.email='buyer@example.com'
  await run(forensic,'complete_case',{note,purchaseSource:'direct',purchaseReference:purchase.ref})
  assert.equal(job.stage,'confirmed');assert.equal(job.file_number,'QA-FF')
  assert.equal(job.price_ngn,5000);assert.equal(policy.connectionPaymentState(job),'paid')
  assert.equal(history.filter(e=>e[2]==='record_payment').length,1)
  const migration=fs.readFileSync('migrations/20261220_hope_bridging_carrier.sql','utf8')
  assert(fs.readFileSync('lib/hope-bridging-schema.ts','utf8').includes(migration))
  const src=fs.readFileSync('lib/hope-bridging.ts','utf8')
  assert(src.includes('FOR UPDATE'))
  assert(src.includes('FOR SHARE'))
  console.log('PASS: fixed price, claiming, consent, review, pre-sale payment, positions, forensic verification and duplicate prevention')
}
test().catch(e=>{console.error(e);process.exitCode=1})
