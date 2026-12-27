const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {Pool}=require('pg')
function load(path,bindings={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>bindings[name]??{},process:{env:{}},console})
 return exports
}
const lib=load('lib/security-guard.ts')
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Disposable loopback or embedded PostgreSQL only')
;(async()=>{
 const pool=embedded?null:new Pool({connectionString:url,max:1})
 const pg=embedded?new(require(embedded).PGlite)():null
 const db=pg||await pool.connect()
 const name='guard_'+randomBytes(6).toString('hex')
 const exec=sql=>pg?pg.exec(sql):db.query(sql)
 let actor=null
 const seen=[]
 let releases=0
 const server=load('lib/security-guard-server.ts',{
  '@/lib/db':{getPool:()=>({connect:async()=>({
   query:arg=>{const text=typeof arg==='string'?arg:arg.text;seen.push(text);return db.query(text)},
   release:()=>{releases++},
  })})},
  '@/lib/security-guard':lib,
 })
 const route=load('app/api/admin/security-guard/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/auth-api':{getAuthUser:async()=>actor},
  '@/lib/security-guard-server':server,
  '@/lib/security-guard-monitor':{readSecurityGuardWatchStatus:async()=>({state:'disabled',observedAt:null})},
 })
 try{
  await exec(`
   CREATE ROLE ${name} LOGIN;
   CREATE SCHEMA ${name};
   GRANT USAGE ON SCHEMA ${name} TO ${name};
   SET search_path=${name},pg_catalog;
   CREATE TABLE users(id uuid,is_active boolean);
   CREATE TABLE sessions(user_id uuid,token text,expires_at timestamptz);
   CREATE TABLE weave_auth_attempts(scope text,subject_hash text,attempts integer,reset_at timestamptz);
   GRANT SELECT ON users,sessions,weave_auth_attempts TO ${name};
   INSERT INTO users VALUES ('00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000002',false);
   INSERT INTO sessions VALUES ('00000000-0000-4000-8000-000000000001','synthetic-active-secret',now()+interval '1 hour');
   INSERT INTO weave_auth_attempts VALUES ('login-email','synthetic-hash-secret',10,now()+interval '1 hour');
   SET ROLE ${name};
  `)
  const req=new Request('https://example.test/api/admin/security-guard?query=malicious')
  assert.equal((await route.GET(req)).status,401)
  actor={role:'agent'}
  assert.equal((await route.GET(req)).status,403)
  actor={role:'legion'}
  assert.equal((await route.GET(req)).status,403)
  assert.equal(seen.length,0)
  actor={role:'admin'}
  let result=await route.GET(req)
  assert.equal(result.status,200)
  assert.equal(result.headers.get('cache-control'),'private, no-store')
  assert.match(result.headers.get('vary'),/Cookie/)
  let report=await result.json()
  const status=(r,id)=>r.checks.find(c=>c.id===id).status
  assert(report.checks.every(c=>c.status==='clear'))
  assert.equal(report.watch.state,'disabled')
  assert.equal(releases,3)
  assert.equal(seen.filter(q=>q==='BEGIN READ ONLY').length,3)
  assert(seen.every(q=>!q.includes('malicious')))
  await exec(`RESET ROLE;
   INSERT INTO sessions VALUES ('00000000-0000-4000-8000-000000000002','synthetic-inactive-secret',now()+interval '1 hour');
   INSERT INTO sessions VALUES ('00000000-0000-4000-8000-000000000001','ssb_00000000-0000-4000-8000-000000000001_1',now()+interval '1 hour');
   INSERT INTO weave_auth_attempts VALUES ('login-client','synthetic-hash-2',11,now()+interval '1 hour'),('login-email','expired-hash',11,now()-interval '1 hour');
   SET ROLE ${name};`)
  report=await (await route.GET(req)).json()
  assert.equal(status(report,'session-residue'),'attention')
  assert.equal(status(report,'auth-pressure'),'attention')
  assert.match(report.checks[1].detail,/^2 /)
  assert.match(report.checks[2].detail,/^1 /)
  assert(!JSON.stringify(report).includes('synthetic'))
  assert(!JSON.stringify(report).includes('00000000'))
  let workshop=false
  const eight=load('app/api/eight/dev/route.ts',{
   'next/server':{NextResponse:Response},
   '@google-cloud/vertexai':{VertexAI:class{getGenerativeModel(){throw Error('Must stay native')}}},
   '@/lib/auth-api':{getAuthUser:async()=>actor},
   '@/lib/eight-workshop-directory':{eightWorkshopGuide:()=>null},
   '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:workshop,session:{user:{id:'admin-fixture'}}})},
   '@/lib/security-guard-server':server,
  })
  const ask=()=>eight.POST({json:async()=>({command:'Check security guard'})})
  actor={role:'agent',id:'admin-fixture'}
  assert.equal((await ask()).status,403)
  actor={role:'admin',id:'admin-fixture'}
  assert.equal((await ask()).status,403)
  workshop=true
  const reply=await (await ask()).json()
  assert.equal(reply.mode,'native')
  assert.match(reply.message,/review needed/)
  assert.match(reply.message,/not clearance/)
  assert(!reply.message.includes('synthetic'))
  await exec(`RESET ROLE; ALTER TABLE sessions ENABLE ROW LEVEL SECURITY; REVOKE SELECT ON weave_auth_attempts FROM ${name}; SET ROLE ${name};`)
  const unavailable=await (await route.GET(req)).json()
  assert.equal(status(unavailable,'session-residue'),'unverified')
  assert.equal(status(unavailable,'auth-pressure'),'unverified')
  assert.equal(status(unavailable,'database-role'),'clear')
  const partial=lib.parseSecurityGuard({observedAt:new Date().toISOString(),checks:[report.checks[1],report.checks[1]]})
  assert(partial.checks.every(c=>c.status==='unverified'))
  assert.equal(lib.parseSecurityGuard({observedAt:'invalid',checks:[]}),null)
  const failed=await lib.inspectSecurityGuard(async()=>{throw Error('private token and host name')})
  assert(failed.every(c=>c.status==='unverified'))
  assert(!JSON.stringify(failed).includes('private token'))
  console.log('PASS: Security Guard admin-only reports, limited role, aggregate risk signals, partial/RLS/denied results, read-only transactions, no identifiers.')
 }finally{
  try{await exec(`RESET ROLE; RESET search_path; DROP SCHEMA IF EXISTS ${name} CASCADE; DROP ROLE IF EXISTS ${name};`)}finally{if(pg)await pg.close();else{db.release();await pool.end()}}
 }
})().catch(error=>{console.error(error);process.exitCode=1})
