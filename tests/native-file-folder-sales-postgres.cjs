// Disposable embedded or native loopback Postgres only; no external service.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),{randomUUID}=require('node:crypto')
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE,url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname)||new URL(url).pathname!=='/weave_switch_test'))throw Error('Disposable loopback PostgreSQL required')
function load(path,deps={}){const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports,name=>{if(name in deps)return deps[name];throw Error('Unexpected dependency '+name)});return m.exports}
;(async()=>{
 const database='native_sales_'+randomUUID().replaceAll('-','').slice(0,16)
 let owner,db
 if(embedded){const {PGlite}=require(embedded);db=new PGlite();await db.waitReady}
 else{const {Pool}=require('pg');owner=new Pool({connectionString:url,max:1});await owner.query('CREATE DATABASE '+database);const uri=new URL(url);uri.pathname='/'+database;db=new Pool({connectionString:uri.toString(),max:1})}
 const exec=async text=>embedded?db.exec(text):db.query(text)
 const native=load('lib/native-file-folder-sales.ts')
 let notices=[],providerCalls=0,initializers=0,reviewWrites=0,failActionEvidence=false
 const oldFetch=global.fetch;global.fetch=()=>{providerCalls++;throw Error('External requests prohibited')}
 const guard=()=>{initializers++;throw Error('Sales read or run must not initialize schema')}
 const pool={query:async(text,values)=>{if(failActionEvidence&&text.includes('AS evidence_state'))throw Error('Fixture evidence read failure');if(/^(?:INSERT|UPDATE|DELETE|CREATE|ALTER)\b/i.test(text.trim()))reviewWrites++;return db.query(text,values)}}
 const manager=load('lib/file-folder-sales-manager.ts',{'@/lib/db':{getPool:()=>pool},'@/lib/email-outreach':{ensureEmailOutreachSchema:guard},'@/lib/flame-schema':{ensureFlameSchema:guard},'@/lib/market':{ensureMarketTables:guard},'@/lib/native-file-folder-sales':native,'@/lib/deposit-notifications':{notifyUser:async(id,message)=>{notices.push({id,message})}}})
 const admin=randomUUID(),bridger=randomUUID(),inactive=randomUUID()
 try{
  await exec(fs.readFileSync('db/migrations/20261002_echo_file_folder_sales_manager.sql','utf8'))
  await exec(`
  CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
  INSERT INTO users VALUES('${admin}','admin',true),('${bridger}','bridger',true),('${inactive}','bridger',false);
  CREATE TABLE file_folder_purchases(id uuid DEFAULT gen_random_uuid(),file_number text,amount_trx numeric,confirmed_at timestamptz,confirmed_by uuid,created_at timestamptz,status text,buyer_name text,buyer_email text);
  CREATE TABLE bridge_deposits(id uuid DEFAULT gen_random_uuid(),file_number text,tier_trx numeric,verified_at timestamptz,created_at timestamptz,status text,prospect_name text,bridger_id uuid);
  INSERT INTO file_folder_purchases(file_number,amount_trx,confirmed_at,confirmed_by,created_at,status,buyer_name,buyer_email) VALUES
  ('A',100,now(),'${admin}',now(),'confirmed','PRIVATE-A','private@example.invalid'),
  ('A',100,now(),'${admin}',now(),'confirmed','PRIVATE-DUP','private@example.invalid'),
  ('B',200,now(),'${admin}',now(),'confirmed','PRIVATE-B','private@example.invalid'),
  ('C',50,now()-interval '9 days','${admin}',now()-interval '9 days','confirmed','PRIVATE-C','private@example.invalid'),
  ('UNVERIFIED',900,now(),NULL,now(),'confirmed','PRIVATE-UNVERIFIED','private@example.invalid'),
  ('',999,now(),'${admin}',now(),'confirmed','PRIVATE-NO-FOLDER','private@example.invalid'),
  ('FUTURE',999,now()+interval '1 day','${admin}',now(),'confirmed','PRIVATE-FUTURE','private@example.invalid'),
  ('PENDING',50,NULL,NULL,now()-interval '2 days','pending_admin_confirmation','PRIVATE-PENDING','private@example.invalid');
  INSERT INTO bridge_deposits(file_number,tier_trx,verified_at,created_at,status,prospect_name,bridger_id) VALUES
  ('A',100,now(),now(),'approved','PRIVATE-DUP','${bridger}'),
  ('B',300,now(),now(),'approved','PRIVATE-DISAGREE','${bridger}'),
  ('C',50,now(),now(),'approved','PRIVATE-OLD-SALE','${bridger}'),
  (NULL,75,NULL,now()-interval '1 day','pending','PRIVATE-PENDING','${bridger}');
  CREATE TABLE weave_email_prospect_leads(id int PRIMARY KEY,contactable boolean,consent_basis text,status text,name text,email text);
  INSERT INTO weave_email_prospect_leads VALUES (1,true,'recorded permission','contacted','PRIVATE-WARM','private@example.invalid'),(2,false,'withdrawn','contacted','PRIVATE-WITHDRAWN','private@example.invalid'),(3,true,'','contacted','PRIVATE-UNKNOWN','private@example.invalid');
  CREATE TABLE weave_email_outreach(id uuid DEFAULT gen_random_uuid(),lead_id int,actor_id uuid,status text,sent_at timestamptz,replied_at timestamptz,created_at timestamptz);
  INSERT INTO weave_email_outreach(lead_id,actor_id,status,sent_at,replied_at,created_at) VALUES
  (1,'${admin}','replied',now()-interval '2 days',now(),now()-interval '2 days'),
  (2,'${admin}','replied',now()-interval '2 days',now(),now()-interval '2 days'),
  (3,'${admin}','sent',now()-interval '4 days',NULL,now()-interval '4 days');
  CREATE TABLE market_prospect_contacts(id int PRIMARY KEY,status text,whatsapp_number text,phone text);
  INSERT INTO market_prospect_contacts VALUES(1,'available','+0000','+0000'),(2,'available','+0001','+0001'),(3,'available','+0002','+0002');
  CREATE TABLE market_prospect_outreach(id uuid DEFAULT gen_random_uuid(),contact_id int,bridger_id uuid,status text,last_activity_at timestamptz);
  INSERT INTO market_prospect_outreach(contact_id,bridger_id,status,last_activity_at) VALUES (1,'${bridger}','responded',now()-interval '2 days'),(2,'${inactive}','responded',now()-interval '2 days');
  CREATE TABLE chatgpt_bridge_sessions(opened_at timestamptz);
  `)
  const snapshot=await manager.getFileFolderSalesManagerSnapshot()
  assert.equal(snapshot.metrics.confirmedSales,2,'Distinct new File Numbers only')
  assert.equal(snapshot.metrics.confirmedValueTrx,100,'Consistent quote counted once; conflicting B excluded')
  assert.equal(snapshot.metrics.unpricedConfirmedSales,1)
  assert.equal(snapshot.metrics.emailReplied,1,'Withdrawn lead excluded')
  assert.equal(snapshot.metrics.directPurchasesPending,1)
  assert.equal(snapshot.metrics.bridgeDepositsPending,1)
  assert.equal(reviewWrites,0,'snapshot must not write or initialize')
  assert.equal(initializers,0)
  const r=await manager.runFileFolderSalesManager()
  assert.equal(r.candidateCount,4,'Two original proof reviews, one consented email, one active Bridger messaging review')
  assert.equal(r.echo.actions.length,4)
  assert(r.echo.actions.slice(0,2).every(a=>a.actionType==='verify_purchase'))
  assert(r.echo.actions.filter(a=>a.channel!=='admin').every(a=>a.actionType==='review'))
  assert.equal(r.eight.mode,'native-evidence');assert.match(r.eight.message,/not external cash or profit/);assert.match(r.eight.message,/Independent Gmail campaigns and external inboxes were not inspected/)
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE-|private@example.invalid|\+000[0-9]/)
  const noticeCount=notices.length;assert.ok(noticeCount>0);assert.doesNotMatch(JSON.stringify(notices),/PRIVATE-|private@example.invalid/)
  await manager.runFileFolderSalesManager()
  assert.equal(notices.length,noticeCount,'Existing review movements do not send repeat notifications')
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM weave_file_folder_sales_actions')).rows[0].n,4)
  const initialEvidence=await manager.getFileFolderSalesManagerSnapshot()
  assert.equal(initialEvidence.actions.filter(a=>a.evidence_state==='reviewable').length,4)
  const unchangedWrites=reviewWrites,unchangedNotices=notices.length
  await db.query(`UPDATE file_folder_purchases SET status='confirmed',confirmed_at=NOW(),confirmed_by=$1 WHERE status='pending_admin_confirmation'`,[admin])
  await db.query("UPDATE weave_email_prospect_leads SET contactable=false WHERE id=1")
  await db.query("UPDATE users SET is_active=false WHERE id=$1",[bridger])
  let observed=await manager.getFileFolderSalesManagerSnapshot()
  const state=prefix=>observed.actions.find(a=>a.action_key.startsWith(prefix)).evidence_state
  assert.equal(state('purchase:'),'proof_confirmed');assert.equal(state('bridge-deposit:'),'reviewable');assert.equal(state('email:'),'consent_revoked');assert.equal(state('whatsapp:'),'owner_changed')
  assert.equal(observed.actions.filter(a=>a.status==='open').length,4,'Historical suggestions preserved')
  assert.equal(reviewWrites,unchangedWrites);assert.equal(notices.length,unchangedNotices)
  await db.query("DELETE FROM bridge_deposits WHERE status='pending'")
  observed=await manager.getFileFolderSalesManagerSnapshot();assert.equal(state('bridge-deposit:'),'unverified')
  failActionEvidence=true;observed=await manager.getFileFolderSalesManagerSnapshot();assert(observed.actions.every(a=>a.evidence_state==='unverified'));failActionEvidence=false
  assert.equal(reviewWrites,unchangedWrites,'Evidence read and failure never write action statuses');assert.equal(notices.length,unchangedNotices)
  await db.query("UPDATE weave_file_folder_sales_manager SET enabled=false WHERE id=1")
  const before=reviewWrites;assert.equal((await manager.runFileFolderSalesManager()).enabled,false);assert.equal(reviewWrites,before)
  assert.equal(providerCalls,0);assert.equal(initializers,0)
  const NextResponse=require('next/server').NextResponse
  let authorized=false
  const cron=load('app/api/cron/file-folder-sales-manager/route.ts',{'next/server':{NextResponse},'@/lib/file-folder-sales-manager':{runFileFolderSalesManager:async()=>r},'@/lib/weave-scheduler-auth':{hasWeaveSchedulerAuthority:async()=>authorized}})
  assert.equal((await cron.GET({})).status,401);authorized=true
  const result=await (await cron.GET({})).json()
  assert.deepEqual(result,{success:true,enabled:true,status:r.status,confirmedSales:2,remainingSales:0,reviewMovements:4})
  assert.doesNotMatch(JSON.stringify(result),/owner|targetRef|action_key|PRIVATE-|@/)
  const api=load('app/api/admin/file-folder-sales-manager/route.ts',{'next/server':{NextResponse},'@/lib/auth-api':{getAuthUser:async()=>({id:admin,role:authorized?'admin':'client'})},'@/lib/file-folder-sales-manager':manager})
  authorized=false;assert.equal((await api.GET({})).status,403)
  authorized=true;assert.equal((await api.POST({json:async()=>({})})).status,400)
  assert.equal((await api.GET({})).status,200)
  assert.equal(providerCalls,0)
  console.log('PASS native weekly sales evidence: deduped quotes and historical dates, consent filters, review-only actions, idempotent notices, paused and read-only paths, no provider traffic')
 }finally{global.fetch=oldFetch;await (embedded?db.close():db.end());if(owner){await owner.query('DROP DATABASE '+database);await owner.end()}}
})().catch(e=>{console.error(e);process.exitCode=1})
