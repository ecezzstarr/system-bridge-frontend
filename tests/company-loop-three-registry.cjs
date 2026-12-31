// Isolated registry rehearsal: no production connection, no payment or access mutations.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const modulePath=process.env.WEAVE_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!modulePath){assert(url);assert.equal(new URL(url).hostname,'127.0.0.1')}
const schema='weave_loop3_test_'+Date.now()
const db=modulePath?new(require(modulePath).PGlite)():new(require('pg').Client)({connectionString:url})
function load(file,deps={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,{exports,require:id=>{if(!(id in deps))throw Error(id);return deps[id]},Date,Intl},{filename:file})
 return exports
}
const schedule=load('lib/company-loop-two.ts')
const sql=async(strings,...values)=>{const query=strings.reduce((s,part,i)=>s+part+(i<values.length?'$'+(i+1):''),'');return (await db.query(query,values)).rows}
const registry=load('lib/company-loops.ts',{'@/lib/db':{sql},'@/lib/company-loop-two':schedule})
;(async()=>{
 if(!modulePath)await db.connect()
 try{
  await db.query('CREATE SCHEMA '+schema);await db.query('SET search_path TO '+schema+',public')
  await registry.ensureCompanyLoopsSchema(sql)
  const initial=(await db.query('SELECT * FROM company_loops WHERE loop_number=3')).rows[0]
  assert.equal(initial.purpose,schedule.COMPANY_LOOP_THREE_PURPOSE)
  assert.match(initial.purpose,/Millions Can Be Made in a Day \(Parade in Motion\)/)
  assert.match(initial.purpose,/opening of Weave of Presence in mechanized form/)
  const before2=(await db.query('SELECT id,title,purpose,stage FROM company_loops WHERE loop_number=2')).rows
  assert.match(before2[0].purpose,/UTC\+01:00/)
  assert.match(initial.purpose,/UTC\+01:00/)
  const oldGenerated2=before2[0].purpose.replace('UTC+01:00',registry.LEGACY_GENERATED_TIME_LABEL)
  const oldGenerated3=initial.purpose.replace('UTC+01:00',registry.LEGACY_GENERATED_TIME_LABEL)
  await db.query('UPDATE company_loops SET purpose=$1 WHERE id=$2',[oldGenerated2,before2[0].id])
  await db.query('UPDATE company_loops SET purpose=$1 WHERE id=$2',[oldGenerated3,initial.id])
  const authored=(await db.query("INSERT INTO company_loops(loop_number,title,purpose,stage,status,created_by) VALUES (2,'Country Formation',$1,'Movement','published',gen_random_uuid()),(3,'Self Upliftment',$2,'Scheduled','published',gen_random_uuid()) RETURNING id,purpose",[oldGenerated2,oldGenerated3])).rows
  const archived=(await db.query("INSERT INTO company_loops(loop_number,title,purpose,stage,status) VALUES (2,'Country Formation',$1,'Closing','archived'),(3,'Self Upliftment',$2,'Scheduled','draft') RETURNING id,purpose",[oldGenerated2,oldGenerated3])).rows
  await registry.ensureCompanyLoopsSchema(sql)
  const current=(await db.query('SELECT id,purpose FROM company_loops WHERE id=ANY($1::uuid[]) ORDER BY id',[[before2[0].id,initial.id]])).rows
  for (const row of current) assert.match(row.purpose,/UTC\+01:00/)
  for(const row of [...authored,...archived]) assert.equal((await db.query('SELECT purpose FROM company_loops WHERE id=$1',[row.id])).rows[0].purpose,row.purpose)
  await db.query('DELETE FROM company_loops WHERE id=ANY($1::uuid[])',[[...authored,...archived].map(row=>row.id)])
  await db.query("UPDATE company_loops SET purpose=$1 WHERE id=$2",['Company Loop 3 — Individual Event: Self Upliftment. Begins March 1, 2027 ('+registry.LEGACY_GENERATED_TIME_LABEL+'); the event ending and scroll remain to be authored.',initial.id])
  await db.query("INSERT INTO company_loops(loop_number,title,purpose,functions,stage,status) VALUES (3,'Self Upliftment','Author-defined individual purpose','Author-defined functions','Scheduled','published'),(3,'Self Upliftment','Private draft','Draft functions','Draft','draft'),(1,'Burning River','Preserved Loop 1','Original functions','Closing','published')")
  const beforeAuthored=(await db.query("SELECT id,purpose,functions,status FROM company_loops WHERE purpose IN ('Author-defined individual purpose','Private draft','Preserved Loop 1') ORDER BY id")).rows
  await registry.ensureCompanyLoopsSchema(sql)
  const updated=(await db.query('SELECT id,purpose FROM company_loops WHERE id=$1',[initial.id])).rows[0]
  assert.equal(updated.purpose,schedule.COMPANY_LOOP_THREE_PURPOSE)
  assert.deepEqual((await db.query("SELECT id,purpose,functions,status FROM company_loops WHERE purpose IN ('Author-defined individual purpose','Private draft','Preserved Loop 1') ORDER BY id")).rows,beforeAuthored)
  assert.deepEqual((await db.query('SELECT id,title,purpose,stage FROM company_loops WHERE loop_number=2')).rows,before2)
  await registry.ensureCompanyLoopsSchema(sql)
  assert.equal(Number((await db.query('SELECT count(*) FROM company_loops')).rows[0].count),5)
  console.log('PASS: generated Loop 3 title/host/purpose, exact old boilerplate reconciliation, preserved authored/older records and idempotence')
 }finally{
  await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE')
  if(modulePath)await db.close();else await db.end()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
