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
    await c.query('CREATE TEMP TABLE weave_flame_usage_movements(status text,completed_at timestamptz,units int,kind text)')
    await c.query('CREATE TEMP TABLE weave_flame_usage_purchases(created_at timestamptz,units int,id uuid,user_id uuid,usd_cents int,amount_trx numeric,plan_id text)')
    await c.query('CREATE TEMP TABLE ledger_entries(user_id uuid,entry_type text,currency text,amount numeric,balance_before numeric,balance_after numeric,metadata jsonb)')
    await c.query('CREATE TEMP TABLE notifications(user_id uuid,is_read boolean,private_text text)')
    await c.query(`INSERT INTO weave_flame_usage_movements VALUES
      ('used',NOW()-INTERVAL '1 second',5,'model_reply'),('used',NOW()-INTERVAL '13 day',1,'native_reply'),('used',NOW()-INTERVAL '15 day',7,'unknown'),
      ('used',NOW()+INTERVAL '5 minute',100,'model_reply'),('released',NOW()-INTERVAL '1 day',3,'workshop_operation'),('reserved',NULL,2,'workshop_operation')`)
    const p1='80000000-0000-4000-8000-000000000003',p2='80000000-0000-4000-8000-000000000004',p3='80000000-0000-4000-8000-000000000005',treasury='be4f0618-d666-4e13-ae8f-13c986784ff7'
    await c.query(`INSERT INTO weave_flame_usage_purchases VALUES(NOW()-INTERVAL '1 second',300,$1,$4,300,20,'go'),(NOW()-INTERVAL '1 day',1200,$2,$4,900,60,'plus'),(NOW()-INTERVAL '15 day',6000,$3,$4,3900,260,'pro')`,[p1,p2,p3,one])
    const meta=JSON.stringify({source:'flame_usage_purchase',purchaseId:p1})
    await c.query("INSERT INTO ledger_entries VALUES($1,'fee','Flame Coin',20,100,80,$3::jsonb),($2,'earning','Flame Coin',20,100,120,$3::jsonb)",[one,treasury,meta])
    const config={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/flame-treasury.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(config,config.exports,require)
    const helper={exports:{}};const hs=ts.transpileModule(fs.readFileSync('lib/flame-provider-report.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',hs)(helper,helper.exports,k=>k==='@/lib/flame-treasury'?config.exports:require(k))
    const check=await helper.exports.readFlameProviderRevenue(c,14,new Date((await c.query('SELECT NOW() AS at')).rows[0].at))
    assert.equal(check.reconciled_purchases,'1');assert.equal(check.unmatched_purchases,'1');assert.equal(check.usd_cents,'300');assert.equal(check.amount_trx,'20')
    assert.deepEqual(check.plans,[{plan:'go',packs:'1',units:'300',usd_cents:'300',amount_trx:'20'}])
    // A duplicated ledger credit never inflates verified revenue.
    await c.query("INSERT INTO ledger_entries VALUES($1,'earning','Flame Coin',20,120,140,$2::jsonb)",[treasury,meta])
    const blocked=await helper.exports.readFlameProviderRevenue(c,14,new Date((await c.query('SELECT NOW() AS at')).rows[0].at))
    assert.equal(blocked.reconciled_purchases,'0');assert.equal(blocked.unmatched_purchases,'2')
    await c.query("DELETE FROM ledger_entries WHERE balance_before=120 AND entry_type='earning'")
    // New destination is attributed to the actual matched purchase, not to an
    // arbitrary current wallet. Legacy evidence remains reconciled.
    const newMeta=JSON.stringify({source:'flame_usage_purchase',purchaseId:p2,settlementAccountFingerprint:require('node:crypto').createHash('sha256').update('flame-settlement:'+two).digest('hex')})
    await c.query("INSERT INTO ledger_entries VALUES($1,'fee','Flame Coin',60,100,40,$3::jsonb),($2,'earning','Flame Coin',60,100,160,$3::jsonb)",[one,two,newMeta])
    const both=await helper.exports.readFlameProviderRevenue(c,14,new Date((await c.query('SELECT NOW() AS at')).rows[0].at))
    assert.equal(both.reconciled_purchases,'2');assert.equal(both.usd_cents,'1200')
    await c.query("UPDATE ledger_entries SET metadata=jsonb_set(metadata,'{settlementAccountFingerprint}',to_jsonb($2::text)) WHERE metadata->>'purchaseId'=$1 AND entry_type='earning'",[p2,treasury])
    const mismatch=await helper.exports.readFlameProviderRevenue(c,14,new Date((await c.query('SELECT NOW() AS at')).rows[0].at))
    assert.equal(mismatch.reconciled_purchases,'1');assert.equal(mismatch.unmatched_purchases,'1')
    await c.query("DELETE FROM ledger_entries WHERE metadata->>'purchaseId'=$1",[p2])
    await c.query('CREATE TEMP TABLE users(id uuid PRIMARY KEY,role text,is_active boolean)')
    await c.query('CREATE TEMP TABLE wallets(user_id uuid,balance_trx numeric,is_primary boolean)')
    await c.query("INSERT INTO users VALUES($1,'admin',true)",[treasury])
    await c.query("INSERT INTO wallets VALUES($1,0,true)",[treasury])
    await c.query("INSERT INTO notifications VALUES($1,false,'PRIVATE THIS INBOX'),($1,true,'READ'),($2,false,'PRIVATE OTHER INBOX')",[one,two])
    const m={exports:{}}
    const src=ts.transpileModule(fs.readFileSync('app/api/admin/flame-provider/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
    new Function('module','exports','require',src)(m,m.exports,k=>({
      'next/server':{NextResponse},'@/lib/auth-api':{getAuthUser:r=>r.user},'@/lib/flame-provider-report':helper.exports,'@/lib/flame-treasury':config.exports,
      '@/lib/db':{getPool:()=>({query:(...args)=>{queries++;assert.match(args[0],/^(?:SELECT |WITH dates AS)/);if(unavailable&&args[0].includes('weave_flame_usage_purchases'))throw Object.assign(Error('fixture'),{code:'42P01'});return c.query(...args)}})},
    })[k])
    const call=async user=>m.exports.GET({user})
    assert.equal((await call(null)).status,401)
    for(const role of ['client','agent','bridger','legion'])assert.equal((await call({role,id:one})).status,403)
    assert.equal(queries,0)
    const response=await call({role:'admin',id:one})
    assert.equal(response.status,200)
    assert.match(response.headers.get('cache-control'),/no-store/)
    const first=await response.json()
    assert.deepEqual({days:first.days,usage:first.usage,prepaid:first.prepaid,inbox:first.inbox},{days:14,usage:{completed:'2',used_units:'6',released_units:'3',reserved_units:'2'},prepaid:{purchases:'2',purchased_units:'1500'},inbox:{unread:'1'}})
    assert.equal(first.settlement,'ready');assert.equal(first.revenue.usd_cents,'300');assert.equal(first.revenue.unmatched_purchases,'1');assert.ok(first.activities.some(a=>a.activity==='model_reply'&&a.units_used==='5'));assert.ok(!JSON.stringify(first).includes(one))
    await c.query('UPDATE notifications SET is_read=true WHERE user_id=$1',[two])
    assert.equal((await (await call({role:'admin',id:two})).json()).inbox.unread,'0')
    unavailable=true
    const partial=await (await call({role:'admin',id:two})).json()
    assert.equal(partial.prepaid,null);assert.equal(partial.revenue,null);assert.ok(partial.activities)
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
