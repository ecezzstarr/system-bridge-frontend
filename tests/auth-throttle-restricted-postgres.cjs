// Disposable database and synthetic subjects only.
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {load}=require('./security-boundaries.cjs')
const schema='auth_fixture_'+randomUUID().replaceAll('-','')
const role='auth_role_'+randomUUID().replaceAll('-','')
let db,close
;(async()=>{
 const url=process.env.WEAVE_SECURITY_TEST_DATABASE_URL
 const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
 if(embedded){const {PGlite}=require(embedded);db=new PGlite();close=()=>db.close()}
 else{
  if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/weave_security_test')throw Error('Disposable loopback security database required')
  const {Client}=require('pg');db=new Client({connectionString:url});await db.connect();close=()=>db.end()
 }
 const q=(...args)=>db.query(...args)
 try{
  await q('CREATE ROLE '+role+' NOLOGIN')
  await q('CREATE SCHEMA '+schema)
  await q('SET search_path TO '+schema)
  const migration=readFileSync('migrations/20261227_auth_throttle_owner.sql','utf8')
  if(embedded)await db.exec(migration);else await q(migration)
  await q('GRANT USAGE ON SCHEMA '+schema+' TO '+role)
  await q('GRANT SELECT,INSERT,UPDATE,DELETE ON weave_auth_attempts TO '+role)
  // Role has table rights, not schema/object-creation rights.
  await q('SET ROLE '+role)
  const permissions=(await q('SELECT has_schema_privilege(current_user,$1,\'CREATE\') AS can_create',[schema])).rows[0]
  assert.equal(permissions.can_create,false)
  const preflight=()=>q(readFileSync('scripts/auth-throttle-preflight.sql','utf8'))
  assert.ok(Object.values((await preflight()).rows[0]).every(x=>x===true))
  const operations=[]
  const runtime={query:(text,values)=>{operations.push(text);return q(text,values)}}
  const engine=()=>load('lib/auth-throttle.ts',{'@/lib/db':{getPool:()=>runtime}})
  let throttle=engine()
  const result=await Promise.all(Array.from({length:12},()=>throttle.consumeAuthAttempt('login-email',' SYNTHETIC@EXAMPLE.TEST ')))
  assert.equal(result.filter(x=>x.allowed).length,10)
  assert.equal((await engine().consumeAuthAttempt('login-email','synthetic@example.test')).allowed,false,'restart must not renew account quota')
  assert.equal((await throttle.consumeAuthAttempt('login-client','synthetic-file-number')).allowed,true)
  assert.equal((await q('SELECT count(*)::int AS n FROM weave_auth_attempts')).rows[0].n,2)
  assert.ok(operations.every(x=>!/\b(CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(x)))
  await q('RESET ROLE')
  await q('REVOKE DELETE ON weave_auth_attempts FROM '+role)
  await q('SET ROLE '+role)
  assert.equal((await preflight()).rows[0].scoped_access,false)
  throttle=engine()
  const denied=await Promise.allSettled(Array.from({length:4},()=>throttle.consumeAuthAttempt('login-email','new@example.test')))
  assert.ok(denied.every(x=>x.status==='rejected'),'concurrent attempts cannot skip an unavailable required cleanup')
  await assert.rejects(throttle.consumeAuthAttempt('login-email','new@example.test'),'failed cleanup must not allow a subsequent attempt to skip verification')
  assert.equal((await q('SELECT count(*)::int AS n FROM weave_auth_attempts')).rows[0].n,2)
  console.log('PASS: restricted role with no schema CREATE retains atomic auth limits; no runtime DDL, unavailable retention fails closed')
 }finally{
  await q('RESET ROLE').catch(()=>{})
  await q('SET search_path TO public').catch(()=>{})
  await q('DROP SCHEMA IF EXISTS '+schema+' CASCADE').catch(()=>{})
  await q('DROP ROLE IF EXISTS '+role).catch(()=>{})
  await close()
 }
})().catch(error=>{console.error(error);process.exitCode=1})
