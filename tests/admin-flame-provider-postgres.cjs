const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const {Pool}=require('pg')
const {NextResponse}=require('next/server')
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Disposable test database only')
const one='80000000-0000-4000-8000-000000000001',two='80000000-0000-4000-8000-000000000002'
async function run(){
  const db=embedded?new (require(embedded).PGlite)():new Pool({connectionString:url,max:1})
  const c=embedded?db:await db.connect()
  let queries=0, unavailable=false
  try{
    await c.query('BEGIN')
    await c.query('CREATE TEMP TABLE weave_flame_usage_movements(status text,completed_at timestamptz,units int)')
    await c.query('CREATE TEMP TABLE weave_flame_usage_purchases(created_at timestamptz,units int)')
    await c.query('CREATE TEMP TABLE notifications(user_id uuid,is_read boolean,private_text text)')
    await c.query(`INSERT INTO weave_flame_usage_movements VALUES
      ('used',NOW(),5),('used',NOW()-INTERVAL '14 day',1),('used',NOW()-INTERVAL '15 day',7),
      ('used',NOW()+INTERVAL '5 minute',100),('released',NOW()-INTERVAL '1 day',3),('reserved',NULL,2)`)
    await c.query(`INSERT INTO weave_flame_usage_purchases VALUES(NOW(),300),(NOW()-INTERVAL '1 day',1200),(NOW()-INTERVAL '15 day',6000)`)
    await c.query("INSERT INTO notifications VALUES($1,false,'PRIVATE THIS INBOX'),($1,true,'READ'),($2,false,'PRIVATE OTHER INBOX')",[one,two])
    const m={exports:{}}
    const src=ts.transpileModule(fs.readFileSync('app/api/admin/flame-provider/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
    new Function('module','exports','require',src)(m,m.exports,k=>({
      'next/server':{NextResponse},'@/lib/auth-api':{getAuthUser:r=>r.user},
      '@/lib/db':{getPool:()=>({query:(...args)=>{queries++;assert.match(args[0],/^SELECT /);if(unavailable&&args[0].includes('weave_flame_usage_purchases'))throw Object.assign(Error('fixture'),{code:'42P01'});return c.query(...args)}})},
    })[k])
    const call=async user=>m.exports.GET({user})
    assert.equal((await call(null)).status,401)
    for(const role of ['client','agent','bridger','legion'])assert.equal((await call({role,id:one})).status,403)
    assert.equal(queries,0)
    const response=await call({role:'admin',id:one})
    assert.equal(response.status,200)
    assert.match(response.headers.get('cache-control'),/no-store/)
    const first=await response.json()
    assert.deepEqual(first,{days:14,usage:{completed:'2',used_units:'6',released_units:'3',reserved_units:'2'},prepaid:{purchases:'2',purchased_units:'1500'},inbox:{unread:'1'}})
    await c.query('UPDATE notifications SET is_read=true WHERE user_id=$1',[two])
    assert.equal((await (await call({role:'admin',id:two})).json()).inbox.unread,'0')
    unavailable=true
    const partial=await (await call({role:'admin',id:two})).json()
    assert.equal(partial.prepaid,null)
    assert.equal(partial.usage.completed,'2')
    assert.equal(partial.inbox.unread,'0')
    const work=fs.readFileSync('lib/admin-workplace-catalog.ts','utf8')
    const overview=fs.readFileSync('app/(app)/admin/flame-provider/page.tsx','utf8')
    assert(work.includes('/admin/flame-provider'))
    for(const href of ['/admin/flame-training','/admin/notification-health','/notifications'])assert(overview.includes(href))
    console.log('PASS: Flame provider permissions, exact records, 14-day bounds, no personal messages and own unread count')
  }finally{await c.query('ROLLBACK');if(!embedded)c.release();if(embedded)await db.close();else await db.end()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
