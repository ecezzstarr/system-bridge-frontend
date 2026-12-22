import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const embedded=process.env.WEAVE_RECEIPT_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Only disposable loopback test database or embedded PostgreSQL is allowed')
const db=embedded ? new (require(embedded).PGlite)() : new (require('pg').Client)({connectionString:url})
if(!embedded){await db.connect();db.exec=db.query.bind(db)}
const ownerSql=fs.readFileSync('migrations/20261222_receipt_owner_schema.sql','utf8').replace(/^BEGIN;$/m,'').replace(/^COMMIT;$/m,'')
const providerSql=fs.readFileSync('migrations/20261221_flame_provider_purchase_notices.sql','utf8')
const ID=n=>'a1234567-0000-4000-8000-'+String(n).padStart(12,'0')
const owner=ID(1),other=ID(2),admin=ID(3),inactive=ID(4),purchase=ID(9),purchase2=ID(10)
const load=(file,deps)=>{
  const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const module={exports:{}}
  new Function('module','exports','require',outputText)(module,module.exports,key=>{if(!(key in deps))throw Error('Unexpected dependency '+key);return deps[key]})
  return module.exports
}
const tag=async(strings,...args)=>{
  const query=strings.map((s,i)=>s+(i<args.length?'$'+(i+1):'')).join('')
  return (await db.query(query,args)).rows
}
try {
  await db.exec('BEGIN; SET LOCAL search_path=public,pg_catalog;')
  const check=(await db.query("SELECT to_regclass('public.users') IS NULL AND to_regclass('public.weave_receipts') IS NULL AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app') AS clean")).rows[0].clean
  assert.equal(check,true,'Requires a fresh disposable schema and role; never modify existing test or production tables.')
  await db.exec(`CREATE TABLE users(id uuid primary key,role text,is_active boolean);
    CREATE TABLE weave_flame_usage_purchases(id uuid primary key,user_id uuid NOT NULL,units integer NOT NULL);
    CREATE TABLE notifications(id uuid default gen_random_uuid(),user_id uuid,type text,title text,content text,from_user_name text,link text);
    CREATE ROLE weave_app; REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO weave_app;
    GRANT SELECT(id,role,is_active) ON users TO weave_app;
    GRANT SELECT(id,user_id,units) ON weave_flame_usage_purchases TO weave_app;
    GRANT INSERT(user_id,type,title,content,from_user_name,link) ON notifications TO weave_app;`)
  for(const [id,role,active] of [[owner,'client',true],[other,'client',true],[admin,'admin',true],[inactive,'admin',false]])await db.query('INSERT INTO users VALUES($1,$2,$3)',[id,role,active])
  await db.query('INSERT INTO weave_flame_usage_purchases VALUES($1,$2,20),($3,$2,10)',[purchase,owner,purchase2])
  // Exact source-only receipt migration twice and existing canonical provider migration twice.
  for(let i=0;i<2;i++){
    await db.exec(ownerSql)
    await db.exec(providerSql)
  }
  await db.exec('SET ROLE weave_app')
  assert.equal((await db.query("SELECT has_schema_privilege(current_user,'public','CREATE') AS ok")).rows[0].ok,false)
  let auth=owner
  await db.exec('SAVEPOINT denied_runtime_ddl')
  await assert.rejects(db.exec('CREATE INDEX IF NOT EXISTS idx_weave_receipts_source ON weave_receipts(source,source_id)'),/permission denied|must be owner/)
  await db.exec('ROLLBACK TO SAVEPOINT denied_runtime_ddl')
  const receipts=load('lib/weave-receipts.ts',{'./db':{getSql:()=>tag}})
  const create=(userId,sourceId)=>receipts.issueWeaveReceipt({userId,kind:'purchase',source:'synthetic_rehearsal',sourceId,amount:11,currency:'TRX',description:'synthetic fixture only'})
  await create(owner,'OWN-1')
  await create(owner,'OWN-2')
  await create(other,'OTHER-1')
  const route=load('app/api/receipts/route.ts',{'next/server':{NextResponse:Response},'@/lib/auth-api':{getAuthUser:async()=>auth?{id:auth}:null},'@/lib/db':{getSql:()=>tag},'@/lib/weave-receipts':receipts})
  const read=async()=>{const response=await route.GET({});return {status:response.status,body:await response.json(),cache:response.headers.get('cache-control')}}
  let result=await read();assert.equal(result.status,200);assert.equal(result.body.receipts.length,2);assert(result.body.receipts.every(r=>r.user_id===owner));assert.match(result.cache,/no-store/)
  auth=other; result=await read();assert.equal(result.body.receipts.length,1);assert.equal(result.body.receipts[0].source_id,'OTHER-1')
  auth=null;assert.equal((await read()).status,401)
  await db.exec('RESET ROLE')
  await db.exec("ALTER TABLE notifications ADD CONSTRAINT simulate_failure CHECK(title<>'Flame usage purchase settled') NOT VALID")
  await db.exec('SET ROLE weave_app')
  const notice=load('lib/flame-provider-notifications.ts',{'@/lib/db':{getPool:()=>({query:db.query.bind(db)})}})
  await notice.notifyFlameProviderPurchase(purchase,other)
  await db.exec('SAVEPOINT injected_notice_failure')
  await notice.notifyFlameProviderPurchase(purchase,owner)
  await db.exec('ROLLBACK TO SAVEPOINT injected_notice_failure; RESET ROLE;')
  assert.equal((await db.query('SELECT count(*)::int n FROM weave_flame_provider_purchase_notices')).rows[0].n,0)
  assert.equal((await db.query('SELECT count(*)::int n FROM notifications')).rows[0].n,0)
  await db.exec('ALTER TABLE notifications DROP CONSTRAINT simulate_failure')
  await db.exec('SET ROLE weave_app')
  await notice.notifyFlameProviderPurchase(purchase,owner)
  await notice.notifyFlameProviderPurchase(purchase,owner)
  await notice.notifyFlameProviderPurchase(purchase2,other)
  await db.exec('RESET ROLE')
  const notices=(await db.query('SELECT user_id,title,content,link FROM notifications')).rows
  assert.equal(notices.length,1);assert.equal(notices[0].user_id,admin);assert(!notices[0].content.includes(owner));assert.equal(notices[0].link,'/admin/flame-provider')
  assert.equal((await db.query('SELECT count(*)::int n FROM weave_flame_provider_purchase_notices')).rows[0].n,1)
  console.log('PASS: receipt runtime DDL denied, guarded create/read, role remains restricted, no cross-owner receipt access; provider failure atomically rolls back, retry deduplicates, inactive admin and mismatched purchaser excluded.')
}finally{try{await db.exec('ROLLBACK')}finally{await (embedded?db.close():db.end())}}
