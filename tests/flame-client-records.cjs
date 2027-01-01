const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const load=(file,dependencies={})=>{const e={};new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(e,n=>{if(!(n in dependencies))throw Error(n);return dependencies[n]});return e}
const pgModule=process.env.WEAVE_DOOR_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
;(async()=>{
let db,admin,pool
if(pgModule){const {PGlite}=require(pgModule);db=new PGlite()}
else{
 if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable PostgreSQL required')
 const {Pool}=require('pg');admin=new Pool({connectionString:uri,max:1})
 await admin.query('CREATE DATABASE weave_flame_records_fixture')
 const url=new URL(uri);url.pathname='/weave_flame_records_fixture'
 pool=new Pool({connectionString:url.toString(),max:1})
 const conn=await pool.connect()
 db={exec:q=>conn.query(q),query:(...args)=>conn.query(...args),close:async()=>{conn.release();await pool.end();await admin.query('DROP DATABASE weave_flame_records_fixture');await admin.query('DROP ROLE IF EXISTS inspection_app');await admin.end()}}
}
try{
 await db.exec(`CREATE ROLE inspection_app; REVOKE CREATE ON SCHEMA public FROM PUBLIC;
 CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean,file_number text,name text);
 CREATE TABLE sessions(token text,user_id uuid,expires_at timestamptz);
 CREATE TABLE client_file_folders(client_id uuid,file_number text,status text);
 CREATE TABLE pro_file_folder_activations(file_number text,status text);
 CREATE TABLE client_file_folder_builds(id uuid PRIMARY KEY,client_id uuid,file_number text,title text,status text);
 CREATE TABLE weave_file_folder_items(item_key text PRIMARY KEY,name text);
 CREATE TABLE client_file_folder_build_parts(build_id uuid,client_id uuid,file_number text,item_key text,quantity int,effect_type text);
 CREATE TABLE client_built_systems(id uuid PRIMARY KEY,client_id uuid,file_number text,title text);
 CREATE TABLE client_file_folder_system_connections(client_id uuid,file_number text,source_system_id uuid,target_system_id uuid,status text,created_at timestamptz);
 CREATE TABLE client_business_stores(id uuid PRIMARY KEY,client_id uuid,file_number text);
 CREATE TABLE client_store_items(id uuid PRIMARY KEY,store_id uuid,name text,enabled boolean);
 CREATE TABLE client_store_orders(id uuid PRIMARY KEY,store_id uuid,item_id uuid,status text,payment_status text,created_at timestamptz);
 INSERT INTO users VALUES ('${id(1)}','client',true,'FF-A','Synthetic A'),('${id(2)}','client',true,'FF-B','Synthetic B');
 INSERT INTO sessions VALUES ('fixture-owner-a-session-long-32-chars','${id(1)}',NOW()+interval '1 day');
 INSERT INTO client_file_folders VALUES ('${id(1)}','FF-A','active'),('${id(2)}','FF-B','active');
 INSERT INTO client_file_folder_builds VALUES ('${id(3)}','${id(1)}','FF-A','Owner build','building'),('${id(4)}','${id(2)}','FF-B','Other private build','active');
 INSERT INTO weave_file_folder_items VALUES ('part-a','Owner part'),('part-b','Other private part');
 INSERT INTO client_file_folder_build_parts VALUES ('${id(3)}','${id(1)}','FF-A','part-a',2,'component'),('${id(4)}','${id(2)}','FF-B','part-b',9,'component'),('${id(4)}','${id(1)}','FF-A','part-b',9,'component');
 INSERT INTO client_built_systems VALUES ('${id(5)}','${id(1)}','FF-A','Owner source'),('${id(6)}','${id(1)}','FF-A','Owner target'),('${id(7)}','${id(2)}','FF-B','Other target');
 INSERT INTO client_file_folder_system_connections VALUES ('${id(1)}','FF-A','${id(5)}','${id(6)}','active',now()),('${id(1)}','FF-A','${id(5)}','${id(7)}','active',now());
 INSERT INTO client_business_stores VALUES ('${id(8)}','${id(1)}','FF-A'),('${id(9)}','${id(2)}','FF-B');
 INSERT INTO client_store_items VALUES ('${id(10)}','${id(8)}','Owner offer',true),('${id(11)}','${id(9)}','Other private offer',true);
 INSERT INTO client_store_orders VALUES ('${id(12)}','${id(8)}','${id(10)}','pending','pending','2026-12-27 00:00:00+00'),('${id(13)}','${id(8)}','${id(10)}','pending','received','2026-12-27 23:59:59+00'),('${id(14)}','${id(8)}','${id(10)}','pending','pending','2026-12-28 00:00:00+00'),('${id(15)}','${id(9)}','${id(11)}','pending','received','2026-12-27 10:00:00+00');
 GRANT USAGE ON SCHEMA public TO inspection_app; GRANT SELECT ON ALL TABLES IN SCHEMA public TO inspection_app; SET ROLE inspection_app;`)
 let reads=0
 const sql=async(strings,...values)=>{const query=strings.reduce((s,p,i)=>s+p+(i<values.length?'$'+(i+1):''),'');assert.match(query,/^\s*SELECT/i);reads++;return (await db.query(query,values)).rows}
 const vault=load('lib/client-vault.ts',{'@/lib/session-security':{isPredictableSessionToken:()=>false},'@/lib/pg-neon':{neon:()=>sql}})
 const store=load('lib/file-folder-website-store.ts',{'node:crypto':require('node:crypto'),'@/lib/file-folder-hosted-website':{},'@/lib/client-file-folder-tier':{resolveVerifiedClientFileFolderTier:()=>assert.fail('No pending Pro activation in this read-only records fixture')}})
 const evidence=load('lib/flame-client-records.ts',{'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/client-vault':vault,'@/lib/file-folder-website-store':store})
 const phone=load('lib/weave-phone-setup.ts')
 const directions=[{title:'File Folder',href:'/client/system-switch',nextStep:'Review',requirements:'Client owner'}]
 const environment=load('lib/flame-environment.ts',{'@/lib/weave-phone-setup':phone,'@/lib/weave-action-search':{getWeaveSearchDirectory:()=>directions,isWeaveSearchRole:()=>true,searchWeaveActions:()=>[]}})
 const fail=()=>assert.fail('Unrelated or initializing workshop called')
 const runtime=load('lib/flame-environment-runtime.ts',{'@/lib/flame-client-records':evidence,'next/server':{NextRequest:Request},'@/lib/flame-environment':environment,'@/lib/file-folder-capability-graph':{},'@/lib/file-folder-productive-infrastructure':{},'@/lib/workshop-auth':{},'@/lib/flame-institutional-intelligence':{},'@/app/api/bridger/daily-prospect/route':{GET:fail,POST:fail},'@/app/api/agent/distribution/route':{GET:fail},'@/app/api/client/file-folder-world/route':{GET:fail},'@/app/api/client/website-studio/route':{GET:fail,POST:fail}})
 const req=new Request('https://example.invalid/api/personal-flame',{headers:{authorization:'Bearer fixture-owner-a-session-long-32-chars'}})
 const parts='Which parts are installed in my business system?'
 assert.equal((await runtime.runFlameEnvironment(req,'agent',parts)).state,'blocked');assert.equal(reads,0)
 assert.equal((await runtime.runFlameEnvironment(req,'client',parts,true)).state,'ready');assert.equal(reads,0)
 let result=await runtime.runFlameEnvironment(req,'client',parts);assert.equal(result.state,'verified');assert.match(result.summary,/Owner build.*2 × Owner part/);assert.doesNotMatch(result.summary,/Other private/)
 result=await runtime.runFlameEnvironment(req,'client','Which modules are connected?');assert.match(result.summary,/1 total, 1 active.*Owner source → Owner target/);assert.doesNotMatch(result.summary,/Other target/)
 result=await runtime.runFlameEnvironment(req,'client','Check my customer orders on 2026-12-27');assert.equal(result.state,'verified');assert.match(result.summary,/2026-12-27 \(UTC\)/);assert.match(result.summary,/1 × Owner offer.*payment record: pending.*1 × Owner offer.*payment record: received/);assert.doesNotMatch(result.summary,/Other private/)
 result=await runtime.runFlameEnvironment(req,'client','Check my customer orders on 2026-02-30');assert.equal(result.state,'blocked')
 result=await runtime.runFlameEnvironment(req,'client','How many customer door orders are recorded?');assert.match(result.summary,/1 recorded enabled offers, 3 recorded orders/)
 assert.equal(evidence.clientOrderDay('today',new Date('2026-12-27T23:59:59Z')).label,'2026-12-27')
 assert.equal(evidence.clientOrderDay('yesterday',new Date('2026-12-27T23:59:59Z')).label,'2026-12-26')
 assert.equal((await runtime.runFlameEnvironment(new Request('https://example.invalid'),'client',parts)).state,'blocked')
 console.log('PASS: restricted SELECT-only SQL; scoped parts, connections and UTC order counts; cross-owner exclusion and preview/role/token/date boundaries')
}finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
