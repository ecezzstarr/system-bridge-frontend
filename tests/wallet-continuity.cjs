// Run with WEAVE_WALLET_NOTICE_PGLITE_MODULE pointing to a local PGlite install.
// No network, production data, or payment provider is used.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const load=require('./helpers/load-ts-module.cjs')
const {checkoutResult}=load('lib/wallet-checkout.ts')
const {walletHistoryStatus}=load('lib/wallet-history.ts')
const owner='10000000-0000-4000-8000-000000000001'
const other='10000000-0000-4000-8000-000000000002'
const ready={success:true,reference:'TEST-1',paymentLink:'https://checkout.paystack.com/test',amountNgn:5000}
assert.equal(checkoutResult(200,ready,500000).state,'ready')
assert.equal(checkoutResult(200,ready,500001).state,'unknown')
assert.equal(checkoutResult(200,{...ready,paymentLink:'https://example.org/test'},500000).state,'unknown')
assert.equal(checkoutResult(502,null,500000).state,'unknown')
assert.equal(checkoutResult(403,null,500000).state,'blocked')
function route(file,overrides){
  const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const exports={}
  new Function('require','exports',outputText)(key=>overrides[key]??load(key.replace('@/','')+'.ts'),exports)
  return exports
}
async function main(){
  const embedded=process.env.WEAVE_WALLET_NOTICE_PGLITE_MODULE
  const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Use a disposable local test database or embedded PostgreSQL')
  const db=embedded?new (require(embedded).PGlite)():new (require('pg').Client)({connectionString:url})
  if(!embedded){await db.connect();db.exec=db.query.bind(db)}
  let live=false,providerCalls=0
  const overrides={
    'next/server':{NextResponse:Response},
    '@/lib/db':{getPool:()=>db},
    '@/lib/auth-api':{getAuthUser:async()=>({id:owner,role:'bridger',email:'fixture@example.invalid'})},
    '@/lib/trx-payment':{getTrxPaymentNgnRate:async()=>({source:live?'live':'fallback',rateNgnPerTrx:500})},
    '@/lib/paystack':{createPaystackReference:()=>ready.reference,initializePaystackTransaction:async()=>{
      providerCalls++
      return {authorizationUrl:ready.paymentLink}
    }},
    '@/lib/paystack-config':{getPaystackConfig:async()=>({publicOrigin:'https://example.invalid'})},
    '@/lib/deposit-notifications':{notifyDepositSubmitted:async()=>true},
  }
  const {GET}=route('app/api/wallet/history/route.ts',overrides)
  const {POST}=route('app/api/deposit/paystack/route.ts',overrides)
  const read=async(kind,params={})=>{
    const result=await GET({nextUrl:{searchParams:new URLSearchParams({kind,...params})}})
    assert.equal(result.status,200)
    return result.json()
  }
  const deposit=()=>POST({json:async()=>({amount:5000})})
  try {
    const blocked=await deposit()
    assert.equal(checkoutResult(blocked.status,await blocked.json(),500000).state,'blocked')
    assert.equal(providerCalls,0)
    live=true
    await db.exec(`
      CREATE TEMP TABLE deposits(id uuid default gen_random_uuid(),user_id uuid,created_at timestamptz default now(),updated_at timestamptz,verified_at timestamptz,status text,method text,currency text,amount_trx numeric,amount_usd numeric,receipt_data text);
      CREATE TEMP TABLE ledger_entries(id uuid default gen_random_uuid(),user_id uuid,created_at timestamptz default now(),entry_type text,amount numeric,currency text,description text,balance_before numeric,balance_after numeric,transaction_id uuid,metadata jsonb);
      CREATE TEMP TABLE withdrawal_requests(id uuid default gen_random_uuid(),user_id uuid,created_at timestamptz default now(),updated_at timestamptz,status text,method text,amount_trx numeric,amount_ngn numeric);
    `)
    const response=await deposit()
    assert.equal(checkoutResult(response.status,await response.json(),500000).state,'ready')
    assert.equal(providerCalls,1)
    const row=(await read('deposit')).entries[0]
    assert.equal(row.reference,'TEST-1')
    assert.equal(row.events.length,1)
    assert.equal(Number(row.credit_count),0)
    assert.equal((await read('activity')).entries.length,1)
    assert.equal((await read('withdrawal')).entries.length,0)
    await db.exec(`
      ALTER TABLE ledger_entries DROP COLUMN transaction_id;
      ALTER TABLE deposits DROP COLUMN verified_at;
      ALTER TABLE withdrawal_requests DROP COLUMN amount_ngn;
      INSERT INTO deposits(user_id,method,receipt_data) VALUES ('${other}','paystack','OTHER'),('${owner}','manual','private');
      INSERT INTO withdrawal_requests(user_id,status) SELECT '${owner}','pending' FROM generate_series(1,24);
      INSERT INTO withdrawal_requests(user_id,status) VALUES ('${other}','approved');
    `)
    const basic=await read('deposit')
    assert.equal(basic.limited,true)
    assert.equal(basic.entries.length,2)
    assert(!JSON.stringify(basic).includes('private'))
    assert.match(walletHistoryStatus('deposit',basic.entries[0]),/credit unverified/)
    assert.equal((await read('deposit',{search:'OTHER'})).entries.length,0)
    assert.equal((await read('deposit',{search:'TEST-1'})).entries.length,1)
    assert.equal((await read('activity')).limited,true)
    const first=await read('withdrawal')
    const second=await read('withdrawal',{cursor:first.nextCursor})
    const all=[...first.entries,...second.entries]
    assert.equal(new Set(all.map(r=>r.id)).size,24)
    assert(all.every(r=>r.status==='pending'))
    assert.equal(second.nextCursor,null)
    await db.exec('ALTER TABLE deposits ADD COLUMN verified_at timestamptz')
    overrides['@/lib/paystack'].createPaystackReference=()=> 'TEST-INTERRUPTED'
    overrides['@/lib/paystack'].initializePaystackTransaction=async()=>{throw Error('Simulated timeout')}
    const interrupted=await deposit()
    assert.equal(checkoutResult(interrupted.status,await interrupted.json(),500000).state,'unknown')
    const pending=(await read('deposit',{search:'TEST-INTERRUPTED'})).entries[0]
    assert.equal(pending.status,'pending')
    assert.match(walletHistoryStatus('deposit',pending),/Checkout unconfirmed/)
    assert.equal(Number(pending.credit_count),0)
    console.log('PASS: checkout states, pending ledger link, scoped history and limited pagination')
  }finally{await (embedded?db.close():db.end())}
}
main().catch(error=>{console.error(error);process.exitCode=1})
