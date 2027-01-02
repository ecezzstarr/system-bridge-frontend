// Actual fixed SQL against disposable PostgreSQL. Optional PGlite for local
// syntax/logic verification; CI uses native PostgreSQL with a read-only role.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomBytes}=require('node:crypto')
const ts=require('typescript')
const {NextResponse}=require('next/server')
const {Pool}=require('pg')
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Disposable loopback or embedded PostgreSQL required')
function load(path,deps={}){
 const m={exports:{}}
 const source=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 new Function('module','exports','require',source)(m,m.exports,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
 return m.exports
}
const policy=load('lib/eight-continuity-policy.ts')
const continuity=load('lib/eight-continuity.ts',{'server-only':{},'@/lib/eight-continuity-policy':policy})
const treasury=load('lib/flame-treasury.ts')
const provider=load('lib/flame-provider-report.ts',{'@/lib/flame-treasury':treasury})
const actorId='8f000000-0000-4000-8000-000000000001',member='8f000000-0000-4000-8000-000000000002'
const other='8f000000-0000-4000-8000-000000000003'
;(async()=>{
 const database='eight_ops_'+randomBytes(6).toString('hex'),role=database+'_reader'
 const owner=embedded?null:new Pool({connectionString:url,max:1})
 if(owner)await owner.query('CREATE DATABASE '+database)
 const testUrl=embedded?null:new URL(url);if(testUrl)testUrl.pathname='/'+database
 const pool=embedded?null:new Pool({connectionString:testUrl.toString(),max:1})
 const conn=embedded?new(require(embedded).PGlite)():await pool.connect()
 const exec=text=>embedded?conn.exec(text):conn.query(text)
 const schema='weave_runtime'
 const oldEnvironment=process.env.NODE_ENV;process.env.NODE_ENV='production'
 let actor=null,operator=null,reads=0,transactions=0,releases=0,modelCalls=0,conversationWrites=0
 const seen=[]
 const originalFetch=global.fetch
 global.fetch=async()=>{throw Error('Eight operations must not contact an external provider')}
 const db={connect:async()=>{
   reads++
   return {query:async(text,args)=>{
     seen.push(text)
     assert.match(text,/^(?:BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|SAVEPOINT|ROLLBACK|RELEASE SAVEPOINT|SELECT|WITH)/,'Report only reads')
     if(text.startsWith('BEGIN')){
       transactions++
       const r=await conn.query(text,args)
       assert.equal((await conn.query('SHOW transaction_read_only')).rows[0].transaction_read_only,'on')
       return r
     }
     return conn.query(text,args)
   },release:(discard)=>{assert.equal(discard,false);releases++}}
 }}
 const lib=load('lib/eight-operations-report.ts',{'server-only':{},'@/lib/db':{getPool:()=>db},
   '@/lib/eight-continuity':continuity,'@/lib/eight-continuity-policy':policy,'@/lib/flame-provider-report':provider})
 const route=load('app/api/eight/dev/route.ts',{
   'next/server':{NextResponse},'@google-cloud/vertexai':{VertexAI:class{getGenerativeModel(){modelCalls++;throw Error('Must stay native')}}},
   '@/lib/auth-api':{getAuthUser:async()=>actor},'@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>operator?{authorized:true,session:{user:{id:operator}}}:{authorized:false}},
   '@/lib/db':{sql:async(text)=>{if(text.join('').includes('INSERT'))conversationWrites++;return text.join('').includes('AS ready')?[{ready:true}]:[]}},
   '@/lib/eight':{recordToScroll:async()=>{conversationWrites++}},'@/lib/eight-operations-report':lib,
   '@/lib/eight-constants':{},'@/lib/eight-web':{},'@/lib/weave-laptop-worker':{},'@/lib/eight-release-preparation':{},'@/lib/eight-source-commit-evidence':{},
   '@/lib/eight-study':{},'@/lib/eight-study-policy':{eightStudyIntent:()=>false},'@/lib/flame-web-search':{flameWebQuery:()=>null},'@/lib/flame-procedures':{windowsReleaseGuidance:()=>null},
   '@/lib/eight-dialogue':load('lib/eight-dialogue.ts',{}),'@/lib/eight-workshop-directory':load('lib/eight-workshop-directory.ts'), '@/lib/flame-institutional-intelligence':{publicResearchTopic:()=>null},
   '@/lib/personal-flame':{flameOrdinaryReply:()=>null,personalFlameNativeReply:()=>null,nativeFlameClarification:()=> 'Native clarification fixture'},
 })
 const post=(command='Check company operations',extra={})=>route.POST(new Request('https://fixture.invalid/api/eight/dev',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command,...extra})}))
 try{
  await exec(`
   CREATE ROLE ${role} NOLOGIN; CREATE SCHEMA ${schema};
   GRANT USAGE ON SCHEMA ${schema},public TO ${role}; SET search_path=${schema},public,pg_catalog;
   CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean,file_number text);
   INSERT INTO users VALUES('${actorId}','admin',true,NULL),('${member}','client',true,'PRIVATE-A'),('${other}','client',false,'PRIVATE-B');
   CREATE TABLE file_folder_purchases(file_number text,client_id uuid,status text,created_at timestamptz,confirmed_at timestamptz,confirmed_by uuid,payment_reference text);
   INSERT INTO file_folder_purchases VALUES
    (NULL,NULL,'pending_admin_confirmation',now()-interval '30 hours',NULL,NULL,'PRIVATE-TX1'),
    (NULL,NULL,'pending_admin_confirmation',now()-interval '1 hour',NULL,NULL,'PRIVATE-TX2'),
    (NULL,NULL,'pending_payment',now()-interval '2 days',NULL,NULL,'PRIVATE-UNPAID'),
    ('PRIVATE-A','${member}','confirmed',now()-interval '6 days',now()-interval '6 days','${actorId}','PRIVATE-MATCH'),
    ('PRIVATE-A','${member}','confirmed',now()-interval '3 days',now()-interval '3 days','${actorId}','PRIVATE-DUPLICATE'),
    ('PRIVATE-B','${other}','confirmed',now()-interval '3 days',now()-interval '2 days','${actorId}','PRIVATE-INACTIVE'),
    ('PRIVATE-D',NULL,'confirmed',now()-interval '21 days',now()-interval '20 days','${actorId}','PRIVATE-OLD'),
    ('PRIVATE-C',NULL,'confirmed',now()-interval '1 day',now()-interval '1 day',NULL,'PRIVATE-MISSING'),
    ('PRIVATE-FUTURE',NULL,'confirmed',now(),now()+interval '1 day','${actorId}','PRIVATE-FUTURE-HASH');
   CREATE TABLE client_file_folders(file_number text,client_id uuid,status text,claimed_at timestamptz);
   INSERT INTO client_file_folders VALUES('PRIVATE-A','${member}','active',now()-interval '1 day'),('PRIVATE-B','${other}','active',now()-interval '1 day');
   CREATE TABLE bridge_deposits(file_number text,status text,created_at timestamptz,verified_at timestamptz,tx_hash text);
   INSERT INTO bridge_deposits VALUES
    (NULL,'pending',now()-interval '3 days',NULL,'PRIVATE-BRIDGE1'),
    ('PRIVATE-A','approved',now()-interval '1 day',now()-interval '1 day','PRIVATE-BRIDGE2'),
    ('PRIVATE-F','approved',now()-interval '2 days',now()-interval '2 days','PRIVATE-BRIDGE3'),
    (NULL,'approved',now(),NULL,'PRIVATE-BRIDGE4');
   CREATE TABLE deposits(user_id uuid,method text,status text,created_at timestamptz);
   INSERT INTO deposits VALUES
    ('${member}','tron','pending',now()-interval '2 days'),('${member}','paystack','pending',now()-interval '1 hour'),
    ('${actorId}','paystack','pending',now()-interval '2 days'),('${member}','paystack','approved',now()-interval '1 hour');
   CREATE TABLE withdrawal_requests(user_id uuid,status text,created_at timestamptz);
   INSERT INTO withdrawal_requests VALUES('${member}','pending',now()-interval '2 days'),('${member}','approved',now());
   CREATE TABLE client_customer_door_settlements(order_id int,created_at timestamptz);
   INSERT INTO client_customer_door_settlements VALUES(1,now()-interval '1 second'),(1,now()-interval '1 day'),(2,now()-interval '15 days'),(3,now()+interval '1 day');
   CREATE TABLE weave_flame_launch_cases(state text,submitted_at timestamptz);
   INSERT INTO weave_flame_launch_cases VALUES('submitted',now()-interval '2 days'),('approved',now());
   CREATE TABLE hope_bridging_jobs(id integer,bridger_id uuid,stage text,connected_at timestamptz,verified_at timestamptz,mandate_confirmed_at timestamptz,mandate_confirmed_by uuid,paid_at timestamptz);
   CREATE TABLE hope_bridging_evidence(job_id integer,submitted_by uuid);
   INSERT INTO hope_bridging_jobs VALUES
    (1,'${member}','mandate',now()-interval '3 days',now()-interval '2 days',now()-interval '2 days','${actorId}',NULL),
    (2,'${member}','review',now()-interval '1 hour',NULL,NULL,NULL,NULL),
    (3,'${member}','review',now()-interval '2 days',NULL,NULL,NULL,NULL);
   INSERT INTO hope_bridging_evidence VALUES(1,'${member}'),(2,'${member}'),(3,'${other}');
   CREATE TABLE weave_reach_delivery_requests(id integer,status text,agent_compensation_ngn numeric);
   CREATE TABLE weave_reach_physical_job_records(request_id integer,evidence_submitted_at timestamptz,evidence_verified_at timestamptz,agent_paid_at timestamptz);
   INSERT INTO weave_reach_delivery_requests VALUES(1,'completed',6000),(2,'in_movement',1000),(3,'completed',0);
   INSERT INTO weave_reach_physical_job_records VALUES
    (1,now()-interval '3 days',now()-interval '2 days',NULL),(2,now()-interval '1 hour',NULL,NULL),(3,now()-interval '3 days',now()-interval '2 days',NULL);
   CREATE TABLE weave_email_prospect_leads(id int,contactable boolean,consent_basis text,email text);
   INSERT INTO weave_email_prospect_leads VALUES(1,true,'recorded permission','private@example.invalid'),(2,false,'withdrawn','blocked@example.invalid'),(3,true,'','missing@example.invalid');
   CREATE TABLE weave_email_outreach(lead_id int,status text,replied_at timestamptz,message_body text);
   INSERT INTO weave_email_outreach VALUES(1,'replied',now()-interval '1 hour','PRIVATE-THREAD'),(1,'replied',now()-interval '2 hours','PRIVATE-DUPLICATE-THREAD'),(2,'replied',now(),'PRIVATE-BLOCKED'),(3,'replied',now(),'PRIVATE-NO-CONSENT'),(1,'sent',NULL,'PRIVATE-SENT');
   CREATE TABLE weave_flame_usage_movements(status text,completed_at timestamptz,units int,kind text);
   INSERT INTO weave_flame_usage_movements VALUES('used',now()-interval '1 hour',5,'model_reply'),('used',now()-interval '15 days',50,'creative_image'),('released',now()-interval '1 day',3,'workshop_operation'),('reserved',NULL,2,'workshop_operation');
   CREATE TABLE weave_flame_usage_purchases(created_at timestamptz,units int,id uuid,user_id uuid,usd_cents int,amount_trx numeric,plan_id text);
   CREATE TABLE ledger_entries(user_id uuid,entry_type text,currency text,amount numeric,balance_before numeric,balance_after numeric,metadata jsonb);
  `)
  const purchase='8f000000-0000-4000-8000-000000000004', unmatched='8f000000-0000-4000-8000-000000000005'
  await conn.query("INSERT INTO weave_flame_usage_purchases VALUES(now()-interval '1 hour',300,$1,$3,300,20,'go'),(now()-interval '2 hours',1200,$2,$3,900,60,'plus')",[purchase,unmatched,member])
  const metadata=JSON.stringify({source:'flame_usage_purchase',purchaseId:purchase,privateNote:'PRIVATE-LEDGER'})
  await conn.query("INSERT INTO ledger_entries VALUES($1,'fee','TRX',20,100,80,$3::jsonb),($2,'earning','TRX',20,100,120,$3::jsonb)",[member,treasury.LEGACY_FLAME_TREASURY,metadata])
  // The exact current pattern: owner-protected ledger/user/usage/work and
  // Customer Door settlement tables are public, File Folder purchases/claims
  // and optional app-owned relations live in weave_runtime. Empty public
  // purchase/claim decoys must never override the runtime-owned records.
  for(const rel of ['users','deposits','withdrawal_requests','ledger_entries','weave_flame_usage_purchases','weave_flame_usage_movements',
   'client_customer_door_settlements','hope_bridging_jobs','hope_bridging_evidence','weave_reach_delivery_requests','weave_reach_physical_job_records']){
   await exec('ALTER TABLE '+schema+'.'+rel+' SET SCHEMA public')
  }
  await exec(`CREATE TABLE public.file_folder_purchases(LIKE ${schema}.file_folder_purchases INCLUDING ALL);
   CREATE TABLE public.client_file_folders(LIKE ${schema}.client_file_folders INCLUDING ALL);
   GRANT SELECT ON ALL TABLES IN SCHEMA ${schema},public TO ${role}; SET ROLE ${role}`)
  assert.equal((await post()).status,403)
  actor={role:'client',id:member}
  assert.equal((await post()).status,403)
  actor={role:'admin',id:actorId}
  assert.equal((await post()).status,403)
  operator=other
  assert.equal((await post()).status,403)
  operator=actorId
  assert.equal((await post('Check company operations',{mode:'assisted-draft'})).status,503)
  assert.equal(reads,0,'Denied or unapproved assisted requests must not read data')

  const evidence=await lib.readEightOperations()
  assert.deepEqual(evidence.direct,{pending:2,pendingOlder:1,confirmed14d:2,active14d:1,activationGap:2,gapOlder:2,incomplete:2})
  assert.deepEqual(evidence.bridge,{pending:1,pendingOlder:1,confirmed14d:2,active14d:1,activationGap:1,gapOlder:1,incomplete:1})
  assert.deepEqual(evidence.wallet,{tron:1,tronOlder:1,paystack:2,paystackOlder:1})
  assert.deepEqual(evidence.withdrawal,{pending:1,older:1})
  assert.equal(evidence.door,1);assert.equal(evidence.replies,1)
  assert.equal(evidence.revenue.usd_cents,'300')
  assert.equal(evidence.revenue.unmatched_purchases,'1')
  assert.equal(evidence.continuity.find(r=>r.id==='hope-review').waiting,1)
  assert.equal(evidence.continuity.find(r=>r.id==='hope-credit').waiting,1)
  assert.equal(evidence.continuity.find(r=>r.id==='stability-pay').waiting,1)
  assert.equal(evidence.continuity.find(r=>r.id==='stability-proof').waiting,1)
  const resp=await post()
  assert.equal(resp.status,200);assert.match(resp.headers.get('cache-control'),/no-store/)
  const {message,mode,operationsLinks,readIntent}=await resp.json()
  assert.equal(readIntent,'operations')
  assert.equal(mode,'native');assert.deepEqual(operationsLinks,['/admin/control-center#bridge','/admin/file-folder-health'])
  for(const pattern of [/Operating brief/,/2 waiting \(1 older than 24 hours\)/,/2 distinct confirmed File Numbers/,/1 with matched active, claimed Client records/,/channels may overlap/i,/\$3\.00 USD \/ 20 TRX-equivalent/,/1 unmatched purchase records/,/5 units used and 3 returned/,/1 distinct contactable leads/,/Next work · prioritized review/,/\/admin\/control-center#bridge/,/not external cash receipts, profit/,/Independent Gmail campaigns and external inboxes have not been inspected/])assert.match(message,pattern)
  assert.doesNotMatch(message,/PRIVATE-|8f000000|private@example|blocked@example/)
  for(const command of ['What should we work on next?','How can Weave earn more income?','Check company revenue.','Show operating brief','Where should we work today?','Eight, could you check our company revenue please?','What needs our attention now?']){
    const result=await post(command);assert.equal(result.status,200);assert.match((await result.json()).message,/Operating brief/)
  }
  const beforeRefresh=reads
  const refreshed=await post('Check it again',{priorReadIntent:'operations'})
  assert.equal(refreshed.status,200);assert.equal((await refreshed.json()).readIntent,'operations');assert.ok(reads>beforeRefresh)
  const before=reads
  assert.equal((await post('Check company operations and approve all withdrawals')).status,200)
  assert.equal(reads,before,'A compound financial command does not become an operating brief')
  assert.equal(modelCalls,0)
  assert.equal(transactions,releases)

  // An owner-managed ledger shadow must not be considered valid evidence even
  // with a fully readable schema; other independent queues remain readable.
  await exec(`RESET ROLE; CREATE TABLE ${schema}.ledger_entries(LIKE public.ledger_entries INCLUDING ALL);
   GRANT SELECT ON ${schema}.ledger_entries TO ${role}; SET ROLE ${role}`)
  const shadow=await lib.readEightOperations()
  assert.equal(shadow.revenue,null);assert.ok(shadow.activities);assert.equal(shadow.wallet.tron,1)
  await exec(`RESET ROLE; DROP TABLE ${schema}.ledger_entries; CREATE TABLE ${schema}.hope_bridging_jobs(LIKE public.hope_bridging_jobs INCLUDING ALL);
   GRANT SELECT ON ${schema}.hope_bridging_jobs TO ${role}; SET ROLE ${role}`)
  const hopeShadow=await lib.readEightOperations()
  assert.equal(hopeShadow.continuity.find(x=>x.id==='hope-credit').waiting,null)
  assert.equal(hopeShadow.continuity.find(x=>x.id==='stability-pay').waiting,1)
  await exec(`RESET ROLE; DROP TABLE ${schema}.hope_bridging_jobs; SET ROLE ${role}`)
  // A missing grant cannot fabricate zero income, and removes only the affected evidence.
  await exec(`RESET ROLE; REVOKE SELECT ON weave_flame_usage_purchases FROM ${role}; REVOKE SELECT ON client_file_folders FROM ${role}; SET ROLE ${role}`)
  const partial=await lib.readEightOperations()
  assert.equal(partial.direct,null);assert.equal(partial.bridge,null);assert.equal(partial.revenue,null)
  assert.equal(partial.continuity.find(x=>x.id==='folder-proof').waiting,2,'Separate proof review evidence survives missing activation access')
  assert.equal(partial.wallet.tron,1);assert.equal(partial.door,1);assert.equal(partial.replies,1);assert.ok(partial.activities)
  const partialMessage=lib.formatEightOperations(partial)
  assert.match(partialMessage,/Flame settlement evidence unavailable; do not treat as zero income/)
  assert.match(partialMessage,/File Folder payment proofs: 2 waiting/)
  assert.match(partialMessage,/Unverified evidence/)
  const noPool=await lib.readEightOperations({connect:async()=>{throw Error('Disconnected')}})
  const unavailable=lib.formatEightOperations(noPool)
  assert.match(unavailable,/No current database observation could be verified/)
  assert.doesNotMatch(unavailable,/\$0\.00|0 waiting/)
  await exec(`RESET ROLE`)
  const after=(await conn.query("SELECT COUNT(*)::int AS n FROM ledger_entries")).rows[0].n
  assert.equal(after,2)
  assert.equal(transactions,releases)
  // The operating brief short-circuit never stores the evidence in code history;
  // only the deliberately invalid compound request used the ordinary chat path.
  assert.equal(conversationWrites,3)
  console.log('PASS: Eight native operating brief, appointed operator, runtime schema resolution, exact channel deduplication, settlement evidence, partial failure, no writes or external calls.')
 }finally{
  global.fetch=originalFetch
  if(oldEnvironment===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnvironment
  await exec('ROLLBACK; RESET ROLE; RESET search_path').catch(()=>{})
  if(embedded)await conn.close();else{
    conn.release();await pool.end()
    try{await owner.query('DROP DATABASE '+database);await owner.query('DROP ROLE IF EXISTS '+role)}
    finally{await owner.end()}
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1})
