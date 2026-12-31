const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
async function run(){
 const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,pglite=process.env.WEAVE_FLAME_USAGE_PGLITE_MODULE
 if(!pglite&&(!uri||new URL(uri).pathname!=='/weave_switch_test'))throw Error('Disposable /weave_switch_test PostgreSQL required')
 const db=pglite?new (require(pglite).PGlite)():new (require('pg').Client)({connectionString:uri})
 if(!pglite)await db.connect()
 const user='10000000-0000-4000-8000-000000000001',admin='10000000-0000-4000-8000-000000000002',other='10000000-0000-4000-8000-000000000003'
 const treasury='be4f0618-d666-4e13-ae8f-13c986784ff7'
 const req='20000000-0000-4000-8000-000000000001',next='20000000-0000-4000-8000-000000000002'
 const realFetch=global.fetch,oldTreasury=process.env.FLAME_TREASURY_USER_ID
 delete process.env.FLAME_TREASURY_USER_ID
 let usageReads=0,rateReads=0
 try{
  const exec=pglite?db.exec.bind(db):db.query.bind(db)
  await exec(`CREATE TEMP TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
 CREATE TEMP TABLE wallets(id uuid PRIMARY KEY,user_id uuid,balance_trx numeric,is_primary boolean,updated_at timestamptz);
 CREATE TEMP TABLE ledger_entries(id uuid,user_id uuid,entry_type text,amount numeric,currency text,description text,balance_before numeric,balance_after numeric,metadata jsonb,created_at timestamptz);
 CREATE TEMP TABLE weave_flame_usage_accounts(user_id uuid PRIMARY KEY,units bigint,updated_at timestamptz);
 CREATE TEMP TABLE weave_flame_usage_movements(id uuid PRIMARY KEY,user_id uuid,kind text,units int,status text,completed_at timestamptz,created_at timestamptz DEFAULT NOW());
 CREATE TEMP TABLE weave_flame_usage_purchases(id uuid PRIMARY KEY,user_id uuid,request_id uuid,units int,usd_cents int,usd_per_trx numeric,amount_trx numeric,created_at timestamptz DEFAULT NOW(),plan_id text,UNIQUE(user_id,request_id));`)
  for(const [id,role] of [[user,'agent'],[admin,'admin'],[other,'client'],[treasury,'admin']]){
   await db.query('INSERT INTO users VALUES($1,$2,true)',[id,role])
   await db.query('INSERT INTO wallets VALUES(gen_random_uuid(),$1,100,true,NOW())',[id])
  }
  const q=async(s,v)=>{if(pglite&&s.includes('pg_advisory_xact_lock'))return {rows:[]};return db.query(s,v)}
  const sql=async(s,...v)=>{
    const query=s.reduce((a,x,i)=>a+(i?'$'+i:'')+x,'')
    assert(!/\b(?:CREATE|ALTER)\b/.test(query),'Installed schema must not require runtime DDL')
    if(/SELECT.*COALESCE|FROM weave_flame_usage_movements/s.test(query)&&query.includes('FROM weave_flame_usage_movements'))usageReads++
    return (await q(query,v)).rows
  }
  function load(path,deps){const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>deps[n]||require(n));return m.exports}
  const policy=load('lib/flame-usage-policy.ts',{})
  const treasuryConfig=load('lib/flame-treasury.ts',{})
 const fn=load('lib/flame-usage.ts',{'next/server':{NextResponse:Response},'@/lib/db':{sql,getPool:()=>({query:q,connect:async()=>({query:q,release(){}})})},'@/lib/flame-usage-policy':policy,'@/lib/flame-treasury':treasuryConfig})
  global.fetch=async()=>{rateReads++;return Response.json({tron:{usd:1}})}
  assert.equal((await fn.reserveFlameUsage(admin,'admin','native_reply')).id,null)
  await assert.rejects(fn.buyFlamePack(admin,'admin',req,'go',300,3),/exempt/)
  assert.equal(rateReads,0)
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'ready')
  // Reproduce the reported missing primary settlement wallet with funded buyer.
  await db.query('UPDATE wallets SET is_primary=false WHERE user_id=$1',[treasury])
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'primary_wallet_unavailable')
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'go',300,3),/Company settlement wallet unavailable/)
  assert.equal(Number((await db.query('SELECT balance_trx FROM wallets WHERE user_id=$1',[user])).rows[0].balance_trx),100)
  assert.equal(Number((await db.query('SELECT COUNT(*) AS n FROM ledger_entries')).rows[0].n),0)
  assert.equal(Number((await db.query('SELECT COUNT(*) AS n FROM weave_flame_usage_purchases')).rows[0].n),0)
  assert.equal(Number((await db.query('SELECT COUNT(*) AS n FROM weave_flame_usage_accounts')).rows[0].n),0)
  process.env.FLAME_TREASURY_USER_ID=other
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'identity_unavailable')
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'go',300,3),/Company settlement wallet unavailable/)
  process.env.FLAME_TREASURY_USER_ID='invalid'
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'configuration_invalid')
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'go',300,3),/Company settlement wallet unavailable/)
  process.env.FLAME_TREASURY_USER_ID=admin
  await db.query('UPDATE users SET is_active=false WHERE id=$1',[admin])
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'identity_unavailable')
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'go',300,3),/Company settlement wallet unavailable/)
  await db.query('UPDATE users SET is_active=true WHERE id=$1',[admin])
  await db.query('INSERT INTO wallets VALUES(gen_random_uuid(),$1,0,true,NOW())',[admin])
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'primary_wallet_unavailable')
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'go',300,3),/Company settlement wallet unavailable/)
  await db.query('DELETE FROM wallets WHERE user_id=$1 AND balance_trx=0',[admin])
  assert.equal(await treasuryConfig.flameTreasuryState({query:q}),'ready')
  const bought=await fn.buyFlamePack(user,'agent',req,'go',300,3)
  assert(!bought.replayed)
  assert.equal(Number((await db.query('SELECT balance_trx FROM wallets WHERE user_id=$1',[admin])).rows[0].balance_trx),103)
  assert.equal(Number((await db.query('SELECT balance_trx FROM wallets WHERE user_id=$1',[treasury])).rows[0].balance_trx),100)
  const markers=(await db.query("SELECT metadata->>'settlementAccountFingerprint' AS destination FROM ledger_entries")).rows
  assert.equal(markers.length,2);assert(markers.every(m=>m.destination===require('node:crypto').createHash('sha256').update('flame-settlement:'+admin).digest('hex')))
  assert.equal((await fn.readRecentFlamePurchases(user)).length,1)
  assert.deepEqual(await fn.readRecentFlamePurchases(other),[])
  process.env.FLAME_TREASURY_USER_ID='invalid'
  assert((await fn.buyFlamePack(user,'agent',req,'go',300,3)).replayed)
  process.env.FLAME_TREASURY_USER_ID=admin
  await assert.rejects(fn.buyFlamePack(user,'agent',req,'plus',900,9),/different plan/)
  assert.equal(Number((await db.query('SELECT balance_trx FROM wallets WHERE user_id=$1',[user])).rows[0].balance_trx),97)
  assert.equal(Number((await db.query('SELECT COUNT(*) AS n FROM ledger_entries')).rows[0].n),2)
  const reservation=await fn.reserveFlameUsage(user,'agent','native_reply')
  let status=await fn.flameUsageStatus(user,'agent')
  assert.deepEqual([status.units,status.used,status.reserved,usageReads],[299,0,1,1]);assert.deepEqual(status.activities,[{activity:'native_reply',used:'0',reserved:'1',returned:'0'}])
  await fn.finishFlameUsage(reservation.id,other,true)
  await fn.finishFlameUsage(reservation.id,user,false)
  await fn.finishFlameUsage(reservation.id,user,false)
  status=await fn.flameUsageStatus(user,'agent')
  assert.deepEqual([status.units,status.used,status.reserved,usageReads],[300,0,0,2]);assert.equal(status.activities[0].returned,'1')
  const used=await fn.reserveFlameUsage(user,'agent','native_reply')
  await fn.finishFlameUsage(used.id,user,true)
  await fn.finishFlameUsage(used.id,user,false)
  status=await fn.flameUsageStatus(user,'agent')
  assert.deepEqual([status.units,status.used,status.reserved,usageReads],[299,1,0,3]);assert.equal(status.activities[0].used,'1');assert.equal(status.activities[0].returned,'1')
  await db.query("UPDATE users SET role='admin' WHERE id=$1",[user])
  await assert.rejects(fn.buyFlamePack(user,'agent',next,'go',300,3),/current eligible account/)
  await db.query("UPDATE users SET role='agent',is_active=false WHERE id=$1",[user])
  await assert.rejects(fn.buyFlamePack(user,'agent',next,'go',300,3),/current eligible account/)
  assert.equal(Number((await db.query('SELECT COUNT(*) AS n FROM weave_flame_usage_purchases')).rows[0].n),1)
  console.log('PASS: Flame atomic usage snapshot, exact purchase replay, exemption, role-change safety and once-only settlement')
 }finally{global.fetch=realFetch;if(oldTreasury===undefined)delete process.env.FLAME_TREASURY_USER_ID;else process.env.FLAME_TREASURY_USER_ID=oldTreasury;await (pglite?db.close():db.end())}
}
run().catch(e=>{console.error(e);process.exitCode=1})
