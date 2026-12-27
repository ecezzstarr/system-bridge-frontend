const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
function load(path,deps={},env={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:x=>deps[x]??{},process:{env},console})
 return exports
}
const schema='guard_watch_'+randomUUID().replaceAll('-',''),role='guard_role_'+randomUUID().replaceAll('-','')
;(async()=>{
 const module=process.env.WEAVE_TEST_PGLITE_MODULE,url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 let db,close
 if(module){const {PGlite}=require(module);db=new PGlite();close=()=>db.close()}
 else{
  if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/weave_switch_test')throw Error('Disposable loopback database only')
  const {Client}=require('pg');db=new Client({connectionString:url});await db.connect();close=()=>db.end()
 }
 const q=(...args)=>db.query(...args)
 const exec=async text=>module?db.exec(text):q(text)
 const lib=load('lib/security-guard.ts')
 const pool={connect:async()=>({query:q,release(){}}),query:(arg)=>typeof arg==='string'?q(arg):q(arg.text,arg.values)}
 const env={}
 const monitor=load('lib/security-guard-monitor.ts',{'@/lib/db':{getPool:()=>pool},'@/lib/security-guard':lib},env)
 const sample=(state)=>lib.SECURITY_GUARD_CHECKS.map(([id,label])=>({id,label,status:id==='session-residue'?state:'clear',detail:'private fixture not to be sent'}))
 const at=(n)=>new Date(Date.now()-120000+n*1000).toISOString()
 const count=async(type)=>Number((await q('SELECT count(*)::int AS n FROM notifications'+(type?' WHERE type=$1':''),type?[type]:[])).rows[0].n)
 try{
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'disabled')
  await assert.rejects(monitor.recordSecurityGuardObservation(pool,at(0),sample('attention')))
  env.WEAVE_SECURITY_GUARD_WATCH_ENABLED='1'
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'unverified')
  await exec(`CREATE ROLE ${role}; CREATE SCHEMA ${schema}; SET search_path=${schema},pg_catalog;
    CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
    CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,link text);
    INSERT INTO users VALUES ('00000000-0000-4000-8000-000000000001','admin',true),('00000000-0000-4000-8000-000000000002','admin',true),('00000000-0000-4000-8000-000000000003','admin',false),('00000000-0000-4000-8000-000000000004','agent',true);
  `)
  await exec(readFileSync('migrations/20261227_security_guard_monitor.sql','utf8'))
  await exec(`GRANT USAGE ON SCHEMA ${schema} TO ${role}; GRANT SELECT ON users TO ${role}; GRANT SELECT,INSERT ON notifications TO ${role}; GRANT SELECT,INSERT,UPDATE ON weave_security_guard_state TO ${role}; SET ROLE ${role};`)
  const preflight=()=>q(readFileSync('scripts/security-guard-monitor-preflight.sql','utf8'))
  assert.ok(Object.values((await preflight()).rows[0]).every(x=>x===true))
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'unverified')
  await monitor.recordSecurityGuardObservation(pool,at(1),sample('attention'))
  assert.equal(await count('security_guard_attention'),2)
  await monitor.recordSecurityGuardObservation(pool,at(2),sample('attention'));assert.equal(await count(),2)
  await monitor.recordSecurityGuardObservation(pool,at(3),sample('unverified'));assert.equal(await count(),2)
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'partial')
  await monitor.recordSecurityGuardObservation(pool,at(4),sample('attention'));assert.equal(await count(),2)
  await monitor.recordSecurityGuardObservation(pool,at(5),sample('clear'));assert.equal(await count('security_guard_recovery'),2)
  await monitor.recordSecurityGuardObservation(pool,at(4),sample('attention'));assert.equal(await count(),4,'stale observation cannot rewind')
  await monitor.recordSecurityGuardObservation(pool,at(6),sample('attention'));assert.equal(await count('security_guard_attention'),4)
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'recent')
  assert.equal((await q("SELECT count(*)::int AS n FROM notifications n JOIN users u ON n.user_id=u.id WHERE u.role<>'admin' OR NOT u.is_active")).rows[0].n,0)
  assert.equal((await q("SELECT count(*)::int AS n FROM notifications WHERE content LIKE '%private fixture%'")).rows[0].n,0)
  await assert.rejects(monitor.recordSecurityGuardObservation(pool,at(7),sample('clear').slice(0,1)))
  await exec(`RESET ROLE; REVOKE INSERT ON notifications FROM ${role}; SET ROLE ${role};`)
  assert.equal((await preflight()).rows[0].notification_access,false)
  await assert.rejects(monitor.recordSecurityGuardObservation(pool,at(7),sample('clear')))
  assert.equal((await q("SELECT last_verified_state FROM weave_security_guard_state WHERE signal_id='session-residue'")).rows[0].last_verified_state,'attention','notification failure must roll back transition')
  await exec(`RESET ROLE; GRANT INSERT ON notifications TO ${role}; SET ROLE ${role};`)
  await monitor.recordSecurityGuardObservation(pool,at(8),sample('clear'));assert.equal(await count('security_guard_recovery'),4)
  await exec(`RESET ROLE; ALTER TABLE weave_security_guard_state ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture_state_visible ON weave_security_guard_state FOR SELECT USING (true); SET ROLE ${role};`)
  assert.equal((await monitor.readSecurityGuardWatchStatus()).state,'unverified','even a permissive RLS policy is not complete visibility evidence')
  await assert.rejects(monitor.recordSecurityGuardObservation(pool,at(9),sample('attention')))
  assert.equal(await count(),8)
  await exec(`RESET ROLE; ALTER TABLE weave_security_guard_state DISABLE ROW LEVEL SECURITY; SET ROLE ${role};`)
  if(!module){
   const {Client}=require('pg')
   const other=new Client({connectionString:url})
   await other.connect()
   try{
    await other.query('SET search_path='+schema+',pg_catalog')
    await other.query('SET ROLE '+role)
    const otherPool={connect:async()=>({query:(...args)=>other.query(...args),release(){}})}
    await Promise.all([monitor.recordSecurityGuardObservation(pool,at(10),sample('attention')),monitor.recordSecurityGuardObservation(otherPool,at(10),sample('attention'))])
    assert.equal(await count('security_guard_attention'),6,'two PostgreSQL clients cannot duplicate a verified transition')
   }finally{await other.end()}
  }

  console.log('PASS: guard watch active-admin-only transition alerts, no duplicates or unknown false-clear, stale rejection, atomic rollback and retry, no private content')
 }finally{
  await exec(`RESET ROLE; RESET search_path; DROP SCHEMA IF EXISTS ${schema} CASCADE; DROP ROLE IF EXISTS ${role};`).catch(()=>{})
  await close()
 }
})().catch(error=>{console.error(error);process.exitCode=1})
