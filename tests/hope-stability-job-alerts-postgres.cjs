const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {Pool}=require('pg')
const {NextRequest}=require('next/server')
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
  throw Error('Use an isolated loopback database or embedded Postgres.')
function load(path,dependencies={}){
  const m={exports:{}}
  const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  vm.runInNewContext(js,{exports:m.exports,require:key=>dependencies[key]??require(key),console,Buffer,URL,Uint8Array},{filename:path})
  return m.exports
}
const uuid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0')
const roles={admin:'admin',secondAdmin:'admin',inactiveAdmin:'admin',mandate:'bridger',forensic:'bridger',mandateNoSeat:'bridger',unpaidForensic:'bridger',
  restrictedForensic:'bridger',attorney:'bridger',manager:'agent',bridger:'bridger',agent:'agent',otherAgent:'agent',legionAgent:'agent',client:'client'}
const users=Object.fromEntries(Object.entries(roles).map(([name,role],i)=>[name,{role,id:uuid(i+1)}]))
const dept={mandate:['mandate','forensic'],forensic:['forensic'],mandateNoSeat:['mandate'],unpaidForensic:['forensic'],restrictedForensic:['forensic'],attorney:['lawyer']}
const migration=name=>fs.readFileSync('migrations/'+name,'utf8')
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xc0QAAAAASUVORK5CYII=','base64')
async function run(){
  let db,owner
  try{
    if(embedded){
      const {PGlite}=require(embedded)
      const server=new PGlite()
      db={query:async(sql,args)=>{const v=await server.query(sql,args);return {...v,rowCount:v.affectedRows??v.rows.length}},ddl:s=>server.exec(s),end:()=>server.close()}
      db.connect=async()=>({...db,release(){}})
    }else{
      const testUrl=new URL(url);testUrl.pathname='/weave_work_alerts_test'
      owner=new Pool({connectionString:url,max:1})
      try{await owner.query('CREATE DATABASE weave_work_alerts_test')}catch(e){if(e.code!=='42P04')throw e}
      db=new Pool({connectionString:testUrl.toString(),max:5})
      db.ddl=s=>db.query(s)
    }
    await db.ddl(`
      DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL DEFAULT true);
      CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),type text NOT NULL,
        title text NOT NULL,content text NOT NULL,from_user_name text,link text);
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN CREATE ROLE weave_app; END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO weave_app;
      CREATE TABLE weave_regional_manager_appointments(user_id uuid PRIMARY KEY,status text,source_role text);
      CREATE TABLE enterprise_legions(active boolean NOT NULL DEFAULT true);
      INSERT INTO enterprise_legions VALUES(false);
      CREATE TABLE weave_guidance_staff_applications(user_id uuid,source_role text,department text,status text);
      CREATE TABLE bridger_agentic_purchases(user_id uuid PRIMARY KEY);
      CREATE TABLE market_prospect_outreach(id uuid PRIMARY KEY);
      CREATE TABLE ledger_entries(id uuid PRIMARY KEY);
      CREATE TABLE file_folder_purchases(id uuid PRIMARY KEY,file_number text,payment_reference text,buyer_phone text,buyer_email text,bridger_id uuid,status text,confirmed_at timestamptz,amount_trx numeric);
      CREATE TABLE client_file_folders(file_number text PRIMARY KEY);
    `)
    await db.ddl(migration('20261220_hope_bridging_carrier.sql'))
    await db.ddl(migration('20261220_hope_bridging_pricing.sql'))
    await db.ddl(migration('20261220_stability_physical_jobs.sql'))
    await db.ddl(migration('20261221_work_alert_schema_prerequisites.sql'))
    await db.ddl(migration('20261221_work_alert_schema_prerequisites.sql'))
    const legacy=(await db.query("SELECT active,source_user_id,employment_status FROM enterprise_legions")).rows
    assert.deepEqual(legacy,[{active:false,source_user_id:null,employment_status:'active'}])
    assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM weave_regional_manager_agents')).rows[0].n,0)
    assert.equal((await db.query("SELECT has_column_privilege('weave_app','notifications','id','INSERT') AS insert_id")).rows[0].insert_id,true)
    const rights=(await db.query(`SELECT has_table_privilege('weave_app','notifications','INSERT') AS insert_all,
      has_column_privilege('weave_app','weave_regional_manager_agents','assigned_by','SELECT') AS assigned_by`)).rows[0]
    assert.deepEqual(rights,{insert_all:false,assigned_by:false})
    await db.ddl(migration('20261221_work_transition_alerts.sql'))
    await db.ddl(migration('20261221_work_transition_alerts.sql'))
    for(const [name,u] of Object.entries(users))await db.query('INSERT INTO users VALUES($1,$2,$3)',[u.id,u.role,name!=='inactiveAdmin'])
    for(const [name,positions] of Object.entries(dept)){
      if(name!=='unpaidForensic')await db.query('INSERT INTO bridger_agentic_purchases VALUES($1)',[users[name].id])
      for(const p of positions)await db.query("INSERT INTO weave_guidance_staff_applications VALUES($1,'bridger',$2,'approved')",[users[name].id,p])
    }
    for(const name of ['restrictedForensic','legionAgent'])await db.query("INSERT INTO enterprise_legions (source_user_id,active,employment_status) VALUES($1,true,'active')",[users[name].id])
    await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'active','agent'),($2,'active','bridger')",[users.manager.id,users.mandate.id])
    await db.query("INSERT INTO weave_regional_manager_agents (regional_manager_user_id,agent_user_id,status) VALUES($1,$2,'active'),($1,$3,'active')",[users.manager.id,users.agent.id,users.legionAgent.id])
    const admins=['admin','secondAdmin']
    async function assertAlert(title,recipientNames,clear=true){
      const rows=(await db.query("SELECT user_id,type,link,content,from_user_name FROM notifications WHERE title=$1 ORDER BY user_id",[title])).rows
      assert.deepEqual(rows.map(row=>row.user_id),recipientNames.map(name=>users[name].id).sort(),title)
      assert(!JSON.stringify(rows).match(/PRIVATE|sample@example|07000000000|tracking|₦5,000/))
      assert(rows.every(row=>row.link.startsWith('/')&&row.from_user_name==='WEAVE'))
      if(clear)await db.query('DELETE FROM notifications WHERE title=$1',[title])
    }
    let credited=0
    const service=load('lib/hope-bridging.ts',{
      '@/lib/db':{getPool:()=>db},
      '@/lib/deposit-notifications':{notifyUser:async()=>{throw Error('new writer must not send fallback notices')},notifyAdministrators:async()=>{throw Error('new writer must not send fallback notices')}},
      '@/lib/weave-guidance-departments':{getGuidanceStaffDepartments:async u=>dept[Object.keys(users).find(name=>users[name].id===u.id)]||[]},
      '@/lib/regional-manager-commission':{ensureRegionalManagerCommissionSchema:async()=>{}},
      '@/lib/hope-bridging-schema':{ensureHopeBridgingSchema:async()=>{}},
      '@/lib/hope-bridging-policy':load('lib/hope-bridging-policy.ts'),
      '@/lib/trx-payment':{getTrxPaymentNgnRate:async()=>({rateNgnPerTrx:500})},
      '@/lib/hope-bridging-credit':{creditBridgerForConnection:async()=>{credited++;return {amount:10,reference:'PRIVATE-CREDIT',rate:500,rateSource:'synthetic',ledgerId:null}}},
    })
    const publication={action:'publish',platform:'Threads',username:'@synthetic',profileUrl:'https://threads.com/@synthetic',occupation:'Tailor',priceNgn:5000}
    const published=await service.mutateBridging(users.admin,publication)
    const hop=(person,action,data={},image)=>service.mutateBridging(users[person],{id:published.id,action,...data},image)
    const note='PRIVATE Example: consent and interaction were verified in fixture only.'
    await hop('bridger','claim')
    await assert.rejects(hop('bridger','claim'))
    await assertAlert('Bridger job picked up',[...admins,'bridger'])
    await assertAlert('Bridger job published',admins)
    // A schema-first deploy or old-package rollback cannot emit a trigger alert.
    await db.query("INSERT INTO hope_bridging_events(job_id,actor_id,action,to_stage) VALUES($1,$2,'publish','available')",[published.id,users.admin.id])
    await assertAlert('Bridger job published',[])
    await hop('bridger','submit',{note,willingConnection:true},png)
    await assertAlert('Bridging evidence awaiting Mandate',[...admins,'mandate'])
    await hop('mandate','claim_case')
    await hop('mandate','return_connection',{note})
    await assertAlert('Connection evidence returned',[...admins,'bridger'])
    await hop('bridger','submit',{note,willingConnection:true},png)
    await assertAlert('Bridging evidence awaiting Mandate',[...admins,'mandate'])
    await hop('mandate','claim_case')
    await hop('mandate','confirm_connection',{note,interactionConfirmed:true})
    await assertAlert('Bridging reward ready for Forensics',[...admins,'forensic','bridger'])
    await assertAlert('Bridging reward ready for Forensics',[],false)
    await hop('forensic','credit_bridging',{confirmCredit:true})
    await assert.rejects(hop('forensic','credit_bridging',{confirmCredit:true}))
    assert.equal(credited,1)
    await assertAlert('Bridging reward credited',[...admins,'bridger'])
    await hop('mandate','complete_case',{note})
    await assertAlert('Carrier handoff advanced',[...admins,'attorney'])
    await hop('attorney','claim_case')
    await hop('attorney','complete_case',{note,buyerContact:'sample@example.com'})
    await assertAlert('Carrier handoff advanced',[...admins,'forensic'])
    await hop('forensic','claim_case')
    await db.query("INSERT INTO client_file_folders VALUES('PRIVATE-SYNTHETIC-FOLDER')")
    await db.query("INSERT INTO file_folder_purchases VALUES($1,'PRIVATE-SYNTHETIC-FOLDER','PRIVATE-PURCHASE',NULL,'sample@example.com',$2,'confirmed',NOW(),100)",[uuid(30),users.mandate.id])
    await assert.rejects(hop('forensic','complete_case',{note,purchaseSource:'direct',purchaseReference:'PRIVATE-NOMATCH'}))
    await assertAlert('Carrier purchase verified',[])
    await hop('forensic','complete_case',{note,purchaseSource:'direct',purchaseReference:'PRIVATE-PURCHASE'})
    await assertAlert('Carrier purchase verified',[...admins,'bridger'])

    const reach=load('app/api/reach-delivery/requests/route.ts',{
      '@/lib/auth-api':{getAuthUser:r=>users[r.headers.get('x-person')]??null},
      '@/lib/db':{getPool:()=>db},
      '@/lib/weave-guidance-departments':{getGuidanceStaffDepartments:u=>(dept[Object.keys(users).find(name=>users[name].id===u.id)]||[])},
      '@/lib/reach-physical-jobs':load('lib/reach-physical-jobs.ts'),
    })
    async function send(person,data,expected=true){
      const req=new NextRequest('http://localhost/api/reach-delivery/requests',{method:'POST',headers:{'x-person':person,'content-type':'application/json'},body:JSON.stringify(data)})
      const r=await reach.POST(req)
      const result=await r.json()
      assert.equal(r.ok,expected,JSON.stringify(result))
      return result
    }
    const submitted=await send('',{action:'submit',kind:'lawful_task',senderName:'PRIVATE Sender',senderPhone:'07000000000',
      recipientName:'PRIVATE Recipient',originAddress:'PRIVATE pickup',destinationAddress:'PRIVATE drop',
      requestDetails:'PRIVATE reason for a routine lawful physical task',consentConfirmed:true})
    await assertAlert('Physical request awaiting costing',[...admins,'forensic','mandate'])
    const {id}= (await db.query('SELECT id FROM weave_reach_delivery_requests WHERE public_reference=$1',[submitted.reference])).rows[0]
    const go=(person,action,fields={})=>send(person,{action,requestId:id,...fields})
    const track=(action,fields={})=>send('',{action,trackingCode:submitted.trackingCode,...fields})
    await go('forensic','quote',{itemCostNgn:1000,travelCostNgn:500,agentCompensationNgn:500,otherCostNgn:0,companyProfitNgn:500})
    await assertAlert('Physical request ready for a ticket',[...admins,'mandate','mandateNoSeat'])
    await go('mandate','issue_ticket')
    await track('accept')
    await go('mandate','refer_obstacle',{managerId:users.manager.id})
    await assertAlert('Physical job obstacle referred',[...admins,'manager'])
    const defer={amount:500,dueDate:'2090-01-01',terms:'PRIVATE fixture terms for a voluntary later payment.'}
    await go('manager','offer_pay_later',defer)
    await track('accept_pay_later',defer)
    await go('mandate','confirm_funding',{receivedAmount:2000,fundingReference:'PRIVATE-FUNDS',coverageReference:'PRIVATE-COVERAGE'})
    await assertAlert('Physical request released',[...admins,'mandate','mandateNoSeat','manager'])
    await go('mandate','publish_job',{jobLabel:'Local in-person errand',serviceArea:'Warri'})
    await send('mandate',{action:'publish_job',requestId:id,jobLabel:'Local in-person errand',serviceArea:'Warri'},false)
    await send('otherAgent',{action:'claim_job',requestId:id},false)
    await assertAlert('Regional Agent job posted',[...admins,'manager','agent'])
    await go('agent','claim_job')
    await assertAlert('Physical job assigned',[...admins,'agent','manager'])
    await go('agent','start_movement')
    await go('agent','complete',{evidenceKind:'handoff_record',evidenceReference:'PRIVATE-FIRST'})
    await send('agent',{action:'complete',requestId:id,evidenceKind:'handoff_record',evidenceReference:'PRIVATE-RETRY'},false)
    await assertAlert('Physical work evidence awaiting Forensics',[...admins,'mandate','forensic'])
    await go('forensic','return_evidence',{evidenceNote:'PRIVATE correction reason',evidenceReference:'PRIVATE-FIRST'})
    await assertAlert('Physical work evidence returned',[...admins,'agent'])
    await go('agent','complete',{evidenceKind:'handoff_record',evidenceReference:'PRIVATE-SECOND'})
    await assertAlert('Physical work evidence awaiting Forensics',[...admins,'mandate','forensic'])
    await go('forensic','verify_completion',{evidenceReference:'PRIVATE-SECOND'})
    await assertAlert('Physical work verified',[...admins,'agent','manager'])
    await assertAlert('Agent fee recorded paid',[])
    await go('forensic','settle_agent_fee',{receivedAmount:500,agentPaymentReference:'PRIVATE-FEE'})
    await send('forensic',{action:'settle_agent_fee',requestId:id,receivedAmount:500,agentPaymentReference:'PRIVATE-FEE'},false)
    await assertAlert('Agent fee recorded paid',[...admins,'agent'])
    await assertAlert('Client repayment recorded',[])
    await go('forensic','settle_deferred',{receivedAmount:500,settlementReference:'PRIVATE-SETTLEMENT'})
    await assertAlert('Client repayment recorded',[...admins,'manager'])
    if(embedded){
      // Runtime holds only the table rights already needed by these routes.
      await db.ddl(`GRANT SELECT ON users,hope_bridging_jobs,weave_reach_delivery_requests,weave_reach_physical_job_records TO weave_app;
        GRANT INSERT (user_id,type,title,content,from_user_name,link) ON notifications TO weave_app;
        GRANT INSERT ON hope_bridging_events TO weave_app;
        GRANT UPDATE ON weave_reach_physical_job_records TO weave_app;`)
      await db.ddl(migration('20261221_work_transition_alerts.sql'))
      await db.ddl('SET ROLE weave_app')
      try{
        await db.ddl("BEGIN; SELECT set_config('weave.hope_work_alerts','v1',true)")
        await db.query("INSERT INTO hope_bridging_events(job_id,actor_id,action,to_stage) VALUES($1,$2,'publish','available')",[published.id,users.admin.id])
        await db.ddl('COMMIT')
        await assert.rejects(db.ddl("CREATE TABLE should_not_create (id int)"),/permission denied/)
      }finally{await db.ddl('RESET ROLE')}
      await assertAlert('Bridger job published',admins)
    }
    await db.query("SELECT weave_work_alert(ARRAY[$1::uuid],'physical_work','coalescing test','Generic summary','/weave/reach-delivery','fixture-window')",[users.admin.id])
    await db.query("SELECT weave_work_alert(ARRAY[$1::uuid],'physical_work','coalescing test','Generic summary','/weave/reach-delivery','fixture-window')",[users.admin.id])
    await assertAlert('coalescing test',['admin'])
    console.log('PASS: actual Hope and Stability transition alerts, role isolation, retry/return handling, separate settlement and privacy')
  }finally{if(db)await db.end();if(owner)await owner.end()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
