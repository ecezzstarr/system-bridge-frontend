// Actual SQL/route and notification dedupe, synthetic records only.
const assert=require('node:assert/strict')
const {randomUUID,createHash}=require('node:crypto')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
function load(path,deps={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:x=>deps[x]??{},console:{...console,error:()=>{}},process:{env:{NODE_ENV:'production'}},URL})
 return exports
}
const schema='file_review_'+randomUUID().replaceAll('-',''),role='file_role_'+randomUUID().replaceAll('-','')
;(async()=>{
 const embedded=process.env.WEAVE_TEST_PGLITE_MODULE,url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 let db,close
 if(embedded){const {PGlite}=require(embedded);db=new PGlite();close=()=>db.close()}
 else{
  if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/weave_switch_test')throw Error('Disposable loopback only')
  const {Client}=require('pg');db=new Client({connectionString:url});await db.connect();close=()=>db.end()
 }
 const q=(...args)=>db.query(...args),exec=text=>embedded?db.exec(text):q(text)
 const p='00000000-0000-4000-8000-000000000011',noProof='00000000-0000-4000-8000-000000000012',other='00000000-0000-4000-8000-000000000013',token='A'.repeat(43),hash=createHash('sha256').update(token).digest('hex')
 const pool={query:(text,...args)=>typeof text==='string'?q(text,...args):q(text.text,text.values),connect:async()=>({query:q,release(){}})}
 const alerts=load('lib/administrations-activity-notifications.ts',{'@/lib/db':{getPool:()=>pool}})
 const origin=load('lib/request-origin.ts',{'@/lib/weave-origin':{WEAVE_PUBLIC_ORIGIN:'https://weavingsystem.online'},'@/lib/weave-domains':{WEAVE_DOMAIN_ROLES:{}}})
 const route=load('app/api/public/file-folder/purchase/review-request/route.ts',{'next/server':{NextResponse:Response},'node:crypto':require('node:crypto'),'@/lib/db':{getPool:()=>pool},'@/lib/administrations-activity-notifications':alerts,'@/lib/request-origin':origin})
 const req=(purchaseId,accessToken,from='https://weavingsystem.online')=>new Request('https://weavingsystem.online/api/public/file-folder/purchase/review-request',{method:'POST',headers:{'Content-Type':'application/json',Origin:from},body:JSON.stringify({purchaseId,accessToken})})
 try{
  await exec(`CREATE ROLE ${role}; CREATE SCHEMA ${schema}; SET search_path=${schema},pg_catalog;
    CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
    CREATE TABLE file_folder_purchases(id uuid PRIMARY KEY,status text,payment_method text,payment_reference text);
    CREATE TABLE public_file_folder_purchase_access(purchase_id uuid PRIMARY KEY,token_hash text);
    CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_id uuid,from_user_name text,link text);
    INSERT INTO users VALUES ('00000000-0000-4000-8000-000000000001','admin',true),('00000000-0000-4000-8000-000000000002','admin',false),('00000000-0000-4000-8000-000000000003','agent',true);
    GRANT USAGE ON SCHEMA ${schema} TO ${role};
    GRANT SELECT ON users,file_folder_purchases,public_file_folder_purchase_access TO ${role};
    GRANT SELECT,INSERT ON notifications TO ${role};
  `)
  await q('INSERT INTO file_folder_purchases VALUES($1,\'pending_admin_confirmation\',\'trx\',$4),($2,\'pending_payment\',\'trx\',NULL),($3,\'confirmed\',\'trx\',$4)',[p,noProof,other,'f'.repeat(64)])
  for(const id of [p,noProof,other])await q('INSERT INTO public_file_folder_purchase_access VALUES($1,$2)',[id,hash])
  await q('SET ROLE '+role)
  assert.equal((await route.POST(req(p,token,'https://untrusted.example'))).status,403)
  assert.equal((await route.POST(req('bad',token))).status,400)
  assert.equal((await route.POST(req(p,'B'.repeat(43)))).status,403)
  assert.equal((await route.POST(req(noProof,token))).status,403,'No alert for unsubmitted proof')
  assert.equal((await route.POST(req(other,token))).status,409,'Confirmed purchase does not open another review')
  assert.equal((await q('SELECT count(*)::int AS n FROM notifications')).rows[0].n,0)
  assert.equal((await route.POST(req(p,token))).status,200)
  assert.equal((await route.POST(req(p,token))).status,200)
  const rows=(await q('SELECT * FROM notifications')).rows
  assert.equal(rows.length,1)
  assert.equal(rows[0].user_id,'00000000-0000-4000-8000-000000000001')
  assert.ok(!JSON.stringify(rows).includes(token)&&!JSON.stringify(rows).includes(hash)&&!JSON.stringify(rows).includes('f'.repeat(64)))
  assert.equal((await q('SELECT status FROM file_folder_purchases WHERE id=$1',[p])).rows[0].status,'pending_admin_confirmation')
  await exec(`RESET ROLE; REVOKE INSERT ON notifications FROM ${role}; SET ROLE ${role};`)
  assert.equal((await route.POST(req(p,token))).status,503)
  console.log('PASS: guest review requires bound existing payment proof, no account access, idempotent active-admin alert, no private receipt data or payment change')
 }finally{
  await exec(`RESET ROLE; RESET search_path; DROP SCHEMA IF EXISTS ${schema} CASCADE; DROP ROLE IF EXISTS ${role};`).catch(()=>{})
  await close()
 }
})().catch(error=>{console.error(error);process.exitCode=1})
