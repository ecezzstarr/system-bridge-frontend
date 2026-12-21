const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {Pool}=require('pg')
function load(path,bindings={},env={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 }).outputText,{exports,require:name=>bindings[name],process:{env}})
 return exports
}
const lib=load('lib/recovery-cockpit.ts')
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
 throw Error('Use only the disposable loopback test database or embedded PostgreSQL.')

;(async()=>{
 const dbPool=embedded?null:new Pool({connectionString:url,max:1})
 const client=dbPool?await dbPool.connect():null
 const pg=embedded?new (require(embedded).PGlite)():null
 const db=client??pg
 const ddl=sql=>pg?pg.exec(sql):client.query(sql)
 const name='recovery_'+randomBytes(6).toString('hex')
 try{
  await ddl(`
    BEGIN;
    CREATE ROLE ${name} LOGIN;
    CREATE SCHEMA ${name};
    GRANT USAGE ON SCHEMA ${name} TO ${name};
    SET LOCAL search_path=${name},pg_catalog;
    CREATE TABLE weave_river_board_turns(id uuid,user_id uuid,message text,response text,created_at timestamptz);
    CREATE TABLE eight_conversations(user_id uuid,role text,content text,created_at timestamptz);
    GRANT SELECT(id,user_id,message,response,created_at),INSERT(user_id,message,response)
      ON weave_river_board_turns TO ${name};
    GRANT SELECT,INSERT ON eight_conversations TO ${name};
    INSERT INTO weave_river_board_turns(message) VALUES('do not return this secret row');
    SET LOCAL ROLE ${name};
  `)
  // No business rows are needed; model the precise restricted trigger rights
  // and then remove one canonical non-Flame permission/presence independently.
  const alerts=lib.RECOVERY_CATALOG.find(group=>group.id==='work-alerts').requires
  const relations=[...new Set(alerts.map(row=>row.relation))]
  assert(relations.includes('weave_regional_manager_agents'))
  await ddl('RESET ROLE;')
  for(const relation of relations){
   const rights=alerts.filter(row=>row.relation===relation)
   const columns=[...new Set(rights.map(row=>row.column))]
   await ddl('CREATE TABLE '+relation+'('+columns.map(column=>column+' text').join(',')+');')
   for(const privilege of [...new Set(rights.map(row=>row.privilege))]){
    const permitted=rights.filter(row=>row.privilege===privilege).map(row=>row.column)
    await ddl('GRANT '+privilege+'('+permitted.join(',')+') ON '+relation+' TO '+name+';')
   }
  }
  await ddl('SET LOCAL ROLE '+name+';')
  const queries=[]
  const query=(text,values)=>{queries.push(text);return db.query(text,values)}
  assert.equal((await db.query("SELECT has_schema_privilege(current_schema(),'CREATE') AS ddl")).rows[0].ddl,false)
  let actor=null
  const route=load('app/api/admin/recovery-cockpit/route.ts',{
   'next/server':{NextResponse:Response},
   '@/lib/auth-api':{getAuthUser:async()=>actor},
   '@/lib/db':{getPool:()=>({query:config=>query(config.text,config.values)})},
   '@/lib/recovery-cockpit':lib,
  },{WEAVE_RELEASE_SHA:'b'.repeat(40)})
  const entry=new Request('https://example.test/api/admin/recovery-cockpit?sql=select-secret&host=other')
  assert.equal((await route.GET(entry)).status,401)
  actor={role:'agent'}
  assert.equal((await route.GET(entry)).status,403)
  assert.equal(queries.length,0)
  actor={role:'admin'}
  const response=await route.GET(entry)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const report=await response.json()
  const status=(r,id)=>r.checks.find(c=>c.id===id)?.status
  assert.equal(report.activeRelease,'b'.repeat(40))
  assert.equal(status(report,'app'),'passed')
  assert.equal(status(report,'database'),'passed')
  assert.equal(status(report,'river-history'),'passed','effective column-only grants must count')
  assert.equal(status(report,'eight-history'),'failed','missing column prevents a pass')
  assert.equal(status(report,'work-alerts'),'passed','canonical work alert tables and column grants are adequate')
  assert.equal(status(report,'wallet-history'),'failed')
  assert.equal(status(report,'wallet-checkout'),'failed')
  assert.match(report.checks.find(c=>c.id==='wallet-checkout').detail,/deposits/)
  assert.equal(status(report,'withdrawals'),'failed','unprovisioned withdrawal requests cannot be treated as available')
  assert.equal(status(report,'flame-usage'),'failed','missing tables prevent a pass')
  assert(!JSON.stringify(report).includes('secret'))
  assert.equal(queries.length,2)
  assert(queries.every(q=>/^\s*(?:WITH|SELECT)\b/i.test(q)))
  await ddl(`
    RESET ROLE;
    ALTER TABLE eight_conversations ADD COLUMN code_blocks jsonb;
    REVOKE INSERT ON weave_river_board_turns FROM ${name};
    REVOKE INSERT(user_id,message,response) ON weave_river_board_turns FROM ${name};
    ALTER TABLE eight_conversations ENABLE ROW LEVEL SECURITY;
    SET LOCAL ROLE ${name};
  `)
  const locked=await (await route.GET(entry)).json()
  assert.equal(status(locked,'river-history'),'failed','actual INSERT privilege is required')
  assert.equal(status(locked,'eight-history'),'unknown','RLS must not be treated as verified operational access')
  await ddl('RESET ROLE; REVOKE INSERT(id) ON notifications FROM '+name+'; SET LOCAL ROLE '+name+';')
  const deniedNotice=await (await route.GET(entry)).json()
  assert.match(deniedNotice.checks.find(c=>c.id==='work-alerts').detail,/effective privilege.*INSERT notifications\.id/)
  await ddl('RESET ROLE; GRANT INSERT(id) ON notifications TO '+name+'; DROP TABLE weave_regional_manager_agents; SET LOCAL ROLE '+name+';')
  const missingRegional=await (await route.GET(entry)).json()
  assert.equal(status(missingRegional,'work-alerts'),'failed')
  assert.match(missingRegional.checks.find(c=>c.id==='work-alerts').detail,/table or column.*weave_regional_manager_agents/)
  const offline=await lib.inspectRecoveryDatabase(async()=>{throw Error('private password and host')})
  assert.equal(offline[0].status,'unavailable')
  assert(offline.slice(1).every(c=>c.status==='unknown'))
  assert(!JSON.stringify(offline).includes('password'))
  const metadataUnavailable=await lib.inspectRecoveryDatabase(async text=>{
   if(text.startsWith('SELECT 1'))return {rows:[{reachable:1}]}
   throw Error('private catalog failure')
  })
  assert.equal(metadataUnavailable[0].status,'passed')
  assert(metadataUnavailable.slice(1).every(c=>c.status==='unknown'))
  console.log('Recovery cockpit verified authenticated role, no DB writes, column grants, denied grants, absent relations, RLS uncertainty and database vs catalog failures.')
 }finally{
  try{await ddl('ROLLBACK')}finally{
   await pg?.close()
   client?.release()
   await dbPool?.end()
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1})
