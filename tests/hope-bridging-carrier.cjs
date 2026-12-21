// Service-level regression using a disposable in-memory transaction double.
// Real PostgreSQL locking, upload handling and rollout still require integration testing.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
function load(file,deps={}){
  const exports={}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,
    {exports,require:n=>{if(n in deps)return deps[n];throw Error(n)},console,Date,URL,Buffer,Uint8Array})
  return exports
}
const policy=load('lib/hope-bridging-policy.ts')
const coin=load('lib/flame-coin.ts')
const credit=load('lib/hope-bridging-credit.ts',{'@/lib/flame-coin':coin,'@/lib/hope-bridging-policy':policy})
for(const n of [300,301,999,1000,2000,2350,5000,9999,10000])assert(policy.validBridgingPrice(n))
for(const x of [0,299,300.5,10001,'1000',10000.1,Infinity,NaN])assert(!policy.validBridgingPrice(x))
assert.equal(policy.publicProfile('javascript:alert(1)'),null)
assert.equal(policy.publicProfile('https://example.com/a?access_token=private'),'https://example.com/a')
assert.equal(policy.publicProfile('https://example.com/'),'https://example.com/')
assert.equal(policy.publicProfile('https://facebook.com/profile.php?id=123'),'https://facebook.com/profile.php?id=123')
assert.equal(policy.normalizeBuyerContact('TEST@Example.com'),'test@example.com')
assert.equal(policy.candidateNumber('+234 800 000 0000'),'2348000000000')
assert.equal(policy.candidateNumber('invalid'),null)
assert.equal(policy.NUMBER_BRIDGING_REWARD_NGN,300)
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xc0QAAAAASUVORK5CYII=','base64')
assert.equal(policy.evidenceImageType(png),'image/png')
assert.equal(policy.evidenceImageType(Buffer.from('<svg>not screenshot</svg>')),null)
assert.equal(policy.evidenceImageType(Buffer.alloc(3*1024*1024+1)),null)
assert(!policy.eligibleCaseClaim('mandate','a',['mandate'],{bridger_id:'a'}))
assert(!policy.eligibleCaseClaim('forensic','a',['forensic'],{mandate_id:'a'}))

const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const admin={id:uuid(1),role:'admin'},bridge={id:uuid(2),role:'bridger'},other={id:uuid(3),role:'bridger'},mandate={id:uuid(4),role:'bridger'},attorney={id:uuid(5),role:'bridger'},forensic={id:uuid(6),role:'bridger'},unappointed={id:uuid(7),role:'bridger'}
const appointments=new Map([[mandate.id,['mandate','forensic']],[attorney.id,['lawyer']],[forensic.id,['forensic']],[unappointed.id,['mandate']]])
let fallbackAlerts=0
let job, snapshot, purchase, history=[], evidence, balance=20, earnings=0, ledger=[]
const outreach={id:uuid(15),status:'pending',phone:'+2348000000000',whatsapp_number:null,bridger_id:bridge.id}
const client={
  release(){},
  async query(raw,args=[]){
    const sql=raw.replace(/\s+/g,' ').trim()
    if(sql==='BEGIN'){snapshot={job:job&&{...job},evidence,balance,earnings,ledger:[...ledger],history:[...history]};return {rows:[]}}
    if(sql==='COMMIT')return {rows:[]}
    if(sql==='ROLLBACK'){({job,evidence,balance,earnings,ledger,history}=snapshot);return {rows:[]}}
    if(sql.includes('FROM pg_trigger'))return {rows:[{version:null}]}
    if(sql.startsWith('SELECT id FROM users'))return {rows:[{id:args[0]}]}
    if(sql.startsWith('SELECT o.id,o.status,c.phone,c.whatsapp_number'))return {rows:args[0]===outreach.id&&args[1]===outreach.bridger_id?[outreach]:[]}
    if(sql.startsWith('SELECT id,stage FROM hope_bridging_jobs WHERE source_outreach_id'))return {rows:job?.source_outreach_id===args[0]&&job.bridger_id===args[1]?[job]:[]}
    if(sql.includes('pg_advisory_xact_lock'))return {rows:[]}
    if(sql.startsWith('SELECT 1 FROM market_prospect_outreach'))return {rows:args[0]===outreach.id&&args[1]===outreach.bridger_id&&outreach.status!=='invalid_number'?[{}]:[]}
    if(sql.startsWith('INSERT INTO hope_bridging_jobs')&&sql.includes('source_outreach_id')){
      if(job)throw Object.assign(Error('duplicate'),{code:'23505'})
      job={id:uuid(10),platform:'whatsapp',username:args[0],profile_url:args[1],price_ngn:args[2],bridger_id:args[3],stage:'bridging',source_kind:'number',source_outreach_id:args[4]}
      return {rows:[{id:job.id}]}
    }
    if(sql.startsWith('INSERT INTO hope_bridging_jobs')){
      if(job)throw Object.assign(Error('duplicate'),{code:'23505'})
      job={id:uuid(9),platform:args[0],username:args[1],profile_url:args[2],occupation:args[3],price_ngn:args[4],stage:'available'}
      return {rows:[{id:job.id}]}
    }
    if(sql.startsWith('INSERT INTO hope_bridging_events')){history.push(args);return {rows:[]}}
    if(sql.includes('FROM hope_bridging_jobs j WHERE j.id=$1 FOR UPDATE OF j'))return {rows:job?.id===args[0]?[{...job,has_evidence:!!evidence}]:[]}
    if(sql.startsWith('INSERT INTO hope_bridging_evidence')){evidence={job:args[0],submittedBy:args[1],type:args[2],bytes:args[3]};return {rows:[]}}
    if(sql.startsWith('DELETE FROM hope_bridging_evidence')){evidence=null;return {rows:[]}}
    if(sql.includes('FROM weave_guidance_staff_applications'))return {rows:appointments.get(args[0])?.includes(args[1])?[{}]:[]}
    if(sql.includes('FROM weave_regional_manager_appointments'))return {rows:args[0]===mandate.id||args[0]===bridge.id?[{}]:[]}
    if(sql.includes('FROM file_folder_purchases'))return {rows:purchase&&purchase.ref===args[0]&&purchase.status==='confirmed'&&purchase.bridger===args[1]?[purchase]:[]}
    if(sql.includes('FROM client_file_folders'))return {rows:[{}]}
    if(sql.startsWith('SELECT id,balance_trx FROM wallets'))return {rows:[{id:uuid(99),balance_trx:balance}]}
    if(sql.startsWith('SELECT id FROM ledger_entries'))return {rows:ledger.filter(x=>x.metadata.source_key===args[1])}
    if(sql.startsWith('UPDATE wallets')){balance+=args[0];return {rows:[{balance_trx:balance}]}}
    if(sql.startsWith('INSERT INTO ledger_entries')){
      ledger.push({id:uuid(98),user:args[0],amount:args[1],currency:sql.includes("'TRX'")?'TRX':'other',metadata:JSON.parse(args[5])})
      return {rows:[{id:uuid(98)}]}
    }
    if(sql.startsWith('UPDATE bridger_profiles')){earnings+=args[0];return {rowCount:1,rows:[]}}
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
  '@/lib/deposit-notifications':{notifyUser:async()=>{fallbackAlerts++;return true},notifyAdministrators:async()=>{fallbackAlerts++;return true}},
  '@/lib/weave-guidance-departments':{getGuidanceStaffDepartments:async a=>appointments.get(a.id)||[]},
  '@/lib/regional-manager-commission':{ensureRegionalManagerCommissionSchema:async()=>{}},
  '@/lib/hope-bridging-schema':{ensureHopeBridgingSchema:async()=>{}},
  '@/lib/hope-bridging-policy':policy,
  '@/lib/trx-payment':{getTrxPaymentNgnRate:async()=>({rateNgnPerTrx:500,source:'live'})},
  '@/lib/hope-bridging-credit':credit
})
const publish={action:'publish',platform:'Threads',username:'@QA',profileUrl:'https://threads.com/@qa',occupation:'Tailor',priceNgn:5000}
const run=(a,action,extra={},image)=>service.mutateBridging(a,{action,id:uuid(9),...extra},image)
const note='Prospect explicitly agreed to continue with the company.'
const payment=()=>policy.connectionPaymentState({...job,has_evidence:!!evidence})
async function test(){
  await assert.rejects(service.mutateBridging(bridge,publish),/Administrations/)
  await assert.rejects(service.mutateBridging(admin,{...publish,priceNgn:299}),/₦300/)
  await assert.rejects(service.mutateBridging(admin,{...publish,priceNgn:10001}),/₦10,000/)
  await service.mutateBridging(admin,publish)
  await assert.rejects(service.mutateBridging(admin,publish),/already recorded/)
  await run(bridge,'claim')
  await assert.rejects(run(other,'claim'),/no longer available/)
  await assert.rejects(run(other,'submit',{note,willingConnection:true},png),/assigned Bridger/)
  await assert.rejects(run(bridge,'submit',{note},png),/agreed/)
  await assert.rejects(run(bridge,'submit',{note,willingConnection:true}),/screenshot/)
  await assert.rejects(run(bridge,'submit',{note,willingConnection:true},Buffer.alloc(20)),/screenshot/)
  await run(bridge,'submit',{note,willingConnection:true},png)
  assert.equal(job.stage,'review');assert.equal(payment(),'not_earned')
  assert.equal(fallbackAlerts,1,'without the migration the old admin notice still runs')
  assert.equal(evidence.type,'image/png')
  await assert.rejects(run(admin,'verify',{note}),/Unknown/)
  await assert.rejects(run(forensic,'credit_bridging',{confirmCredit:true}),/Mandate confirmation/)
  await assert.rejects(run(unappointed,'claim_case'),/appointment/)
  appointments.set(bridge.id,['mandate','forensic'])
  await assert.rejects(run(bridge,'claim_case'),/already assigned or independent/)
  await run(mandate,'claim_case')
  await assert.rejects(run(mandate,'confirm_connection',{note}),/actually interacted/)
  await run(mandate,'return_connection',{note:'Please provide evidence showing the willing response.'})
  assert.equal(job.stage,'bridging');assert.equal(evidence,null)
  await run(bridge,'submit',{note,willingConnection:true},png)
  await run(mandate,'claim_case')
  await run(mandate,'confirm_connection',{note,interactionConfirmed:true})
  assert.equal(job.stage,'mandate');assert.equal(payment(),'due')
  await assert.rejects(run(admin,'credit_bridging',{confirmCredit:true}),/approved Forensics/)
  await assert.rejects(run(mandate,'credit_bridging',{confirmCredit:true}),/independent Mandate/)
  await assert.rejects(run(bridge,'credit_bridging',{confirmCredit:true}),/independent Mandate/)
  await assert.rejects(run(forensic,'credit_bridging',{}),/Confirm/)
  // No File Folder purchase exists yet. Credit full fixed price at the server rate.
  await run(forensic,'credit_bridging',{confirmCredit:true,amountNgn:10000})
  assert.equal(payment(),'paid');assert.equal(balance,30);assert.equal(earnings,10)
  assert.equal(ledger.length,1);assert.equal(ledger[0].metadata.amount_ngn,5000)
  assert.equal(ledger[0].currency,'TRX');assert.equal(ledger[0].metadata.rate_ngn_per_trx,500)
  assert.equal(job.credited_amount,10);assert.equal(job.credit_rate_ngn,500)
  await assert.rejects(run(forensic,'credit_bridging',{confirmCredit:true}),/unpaid reward/)
  assert.equal(balance,30);assert.equal(ledger.length,1)
  await run(mandate,'complete_case',{note})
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
  assert.equal(history.filter(e=>e[2]==='credit_bridging').length,1)
  // Administrations can publish arbitrary whole-naira rewards, not just presets.
  job=undefined;evidence=null
  await service.mutateBridging(admin,{...publish,username:'different',priceNgn:2350})
  assert.equal(job.price_ngn,2350)
  job=undefined
  // The original assigned number creates exactly one private ₦300 job;
  // user-supplied contact details and price cannot override the assigned source.
  const start={action:'start_number_job',outreachId:outreach.id,priceNgn:10000,phone:'+1234567890'}
  await assert.rejects(service.mutateBridging(other,start),/not assigned/)
  await assert.rejects(service.mutateBridging(admin,start),/Only Bridgers/)
  outreach.status='invalid_number'
  await assert.rejects(service.mutateBridging(bridge,start),/cannot start/)
  outreach.status='pending'
  const started=await service.mutateBridging(bridge,start)
  assert.equal(job.price_ngn,300);assert.equal(job.username,'2348000000000')
  assert.equal(job.bridger_id,bridge.id);assert.equal(job.stage,'bridging');assert.equal(job.source_kind,'number')
  const second=await service.mutateBridging(bridge,start)
  assert.equal(second.id,started.id);assert.equal(second.existing,true)
  assert.equal(balance,30);assert.equal(ledger.length,1)
  const numberRun=(a,action,extra={},image)=>run(a,action,{id:started.id,...extra},image)
  await assert.rejects(numberRun(other,'claim'),/no longer available/)
  outreach.status='invalid_number'
  await assert.rejects(numberRun(bridge,'submit',{note,willingConnection:true},png),/no longer an eligible/)
  outreach.status='pending'
  await numberRun(bridge,'submit',{note,willingConnection:true},png)
  await numberRun(mandate,'claim_case')
  await numberRun(mandate,'confirm_connection',{note,interactionConfirmed:true})
  await numberRun(forensic,'credit_bridging',{confirmCredit:true,amountNgn:10000})
  assert.equal(ledger.length,2);assert.equal(ledger[1].metadata.amount_ngn,300)
  assert.equal(ledger[1].amount,0.6);assert.equal(job.credited_amount,0.6)
  await assert.rejects(numberRun(forensic,'credit_bridging',{confirmCredit:true}),/unpaid reward/)
  // A second candidate row cannot fund the same number again.
  outreach.id=uuid(16)
  await assert.rejects(service.mutateBridging(bridge,{...start,outreachId:outreach.id}),/already recorded/)
  // An unfinished, different private candidate closure never releases its phone publicly.
  job=undefined;evidence=null;outreach.phone='+2348000000001'
  const separate=await service.mutateBridging(bridge,{...start,outreachId:outreach.id})
  await run(bridge,'release',{id:separate.id})
  assert.equal(job.stage,'closed');assert.equal(job.bridger_id,bridge.id)
  const pricing=fs.readFileSync('migrations/20261220_hope_bridging_pricing.sql','utf8')
  assert(fs.readFileSync('lib/hope-bridging-schema.ts','utf8').includes(pricing))
  assert(pricing.includes('price_ngn BETWEEN 300 AND 10000')&&pricing.includes("stage<>'available'"))
  const migration=fs.readFileSync('migrations/20261220_hope_bridging_carrier.sql','utf8')
  assert(fs.readFileSync('lib/hope-bridging-schema.ts','utf8').includes(migration))
  assert(migration.includes('image_bytes bytea'))
  const src=fs.readFileSync('lib/hope-bridging.ts','utf8')
  assert(src.includes('FOR UPDATE OF j')&&src.includes('FOR SHARE'))
  const market=fs.readFileSync('app/(app)/weave/market/prospects/page.tsx','utf8')
  assert(market.includes('<BridgingWorkspace scope="hope" embedded/>'))
  assert(market.includes('DailyProspectClaim')&&market.includes('Claim free package'))
  assert(fs.readFileSync('app/(app)/bridger/bridging/page.tsx','utf8').includes("redirect('/weave/market/prospects')"))
  assert(fs.readFileSync('app/api/hope/bridging/evidence/route.ts','utf8').includes('private, no-store'))
  console.log('PASS: unified Prospect Market, configurable ₦300–₦10,000 rewards, private assigned ₦300 number jobs, mandatory screenshot, Mandate and Forensics-only wallet credit, duplicate prevention and separate sale verification')
}
test().catch(e=>{console.error(e);process.exitCode=1})
