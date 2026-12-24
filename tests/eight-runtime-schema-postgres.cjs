const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{Client}=require('pg')
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!url||new URL(url).pathname!=='/weave_switch_test'||!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw Error('Disposable loopback database required')
const suffix=crypto.randomBytes(6).toString('hex'),runtime='eight_runtime_'+suffix,publicFixture='eight_public_'+suffix,app='eight_app_'+suffix
const db=new Client({connectionString:url})
;(async()=>{
 await db.connect()
 const q=(sql,args)=>db.query(sql,args)
 const owner=(await q('SELECT current_user AS name')).rows[0].name
 assert.match(owner,/^[a-z_][a-z0-9_]*$/i)
 try{
  await q('CREATE ROLE '+app)
  await q('CREATE SCHEMA '+publicFixture)
  await q('CREATE SCHEMA '+runtime+' AUTHORIZATION '+app)
  await q(`CREATE TABLE ${publicFixture}.weave_laptop_jobs(id integer PRIMARY KEY, source_receipt jsonb, CONSTRAINT weave_laptop_source_scope CHECK (source_receipt IS NULL)); INSERT INTO ${publicFixture}.weave_laptop_jobs VALUES(1,NULL)`)
  await q(`CREATE TABLE ${runtime}.weave_laptop_jobs(id integer PRIMARY KEY, operation varchar(24) NOT NULL, status varchar(24) NOT NULL, CONSTRAINT weave_laptop_jobs_operation_check CHECK(operation IN ('inspect','install_linux','install_docker'))); INSERT INTO ${runtime}.weave_laptop_jobs VALUES(1,'inspect','succeeded'); ALTER TABLE ${runtime}.weave_laptop_jobs OWNER TO ${app}`)
  const sql=fs.readFileSync('migrations/20261224_eight_windows_runtime_evidence.sql','utf8').replaceAll('weave_owner',owner).replaceAll('weave_app',app).replaceAll('weave_runtime',runtime).replaceAll('public',publicFixture)
  await q(sql)
  assert.deepEqual((await q(`SELECT id,operation,status,expected_release,origin_evidence,source_revision,source_plan_sha,source_receipt FROM ${runtime}.weave_laptop_jobs`)).rows,[{id:1,operation:'inspect',status:'succeeded',expected_release:null,origin_evidence:null,source_revision:null,source_plan_sha:null,source_receipt:null}])
  assert.deepEqual((await q(`SELECT * FROM ${publicFixture}.weave_laptop_jobs`)).rows,[{id:1,source_receipt:null}])
  assert.equal((await q("SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid=to_regclass($1) AND conname IN ('weave_laptop_jobs_operation_check','weave_laptop_origin_scope','weave_laptop_source_scope') AND convalidated",[runtime+'.weave_laptop_jobs'])).rows[0].n,3)
  await assert.rejects(q(sql),/already changed/);await q('ROLLBACK')
  await q('SET ROLE '+app+'; SET search_path='+runtime+','+publicFixture)
  assert.equal((await q("SELECT n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid=to_regclass('weave_laptop_jobs')")).rows[0].nspname,runtime)
  await assert.rejects(q("INSERT INTO weave_laptop_jobs(id,operation,status) VALUES(2,'inspect_origin','queued')"),/check constraint/)
  await q("INSERT INTO weave_laptop_jobs(id,operation,status,expected_release) VALUES(2,'inspect_origin','queued',$1)",['a'.repeat(40)])
  await q("UPDATE weave_laptop_jobs SET status='succeeded',origin_evidence='{}' WHERE id=2")
  await assert.rejects(q("INSERT INTO weave_laptop_jobs(id,operation,status,source_revision) VALUES(3,'rehearse_source','queued',$1)",['b'.repeat(40)]),/check constraint/)
  await q("INSERT INTO weave_laptop_jobs(id,operation,status,source_revision,source_plan_sha) VALUES(3,'rehearse_source','queued',$1,$2)",['b'.repeat(40),'c'.repeat(64)])
  await q("UPDATE weave_laptop_jobs SET status='succeeded',source_receipt='{}' WHERE id=3")
  assert.equal((await q("SELECT has_schema_privilege(current_user,$1,'CREATE') AS ok",[publicFixture])).rows[0].ok,false)
  console.log('PASS: runtime-shadow correction preserves old worker and public rows, rejects replay, resolves actual restricted-role relation, validates both new lanes.')
 }finally{
  await q('ROLLBACK').catch(()=>{});await q('RESET ROLE').catch(()=>{})
  await q('DROP SCHEMA IF EXISTS '+runtime+' CASCADE');await q('DROP SCHEMA IF EXISTS '+publicFixture+' CASCADE');await q('DROP ROLE IF EXISTS '+app)
  await db.end()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
