// Disposable PostgreSQL only. Chain confirmation is a synthetic fixture; no payment is submitted.
const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs'),{randomUUID}=require('node:crypto')
;(async()=>{
 const embedded=process.env.WEAVE_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 if(!embedded&&(!uri||!['localhost','127.0.0.1'].includes(new URL(uri).hostname)||new URL(uri).pathname!=='/weave_switch_test'))throw Error('Use a disposable loopback weave_switch_test database')
 const db=embedded?new (require(embedded).PGlite)():new(require('pg').Client)({connectionString:uri})
 if(!embedded)await db.connect()
 const schema='client_deposit_'+randomUUID().replaceAll('-','')
 const q=async(sql,params)=>{
  // PGlite cannot exercise cross-session advisory locks. Real CI PostgreSQL does.
  if(embedded&&sql.includes('pg_advisory_xact_lock'))return {rows:[],rowCount:0}
  const r=await db.query(sql,params)
  return {...r,rowCount:r.rowCount??r.affectedRows??r.rows.length}
 }
 const exec=sql=>embedded?db.exec(sql):db.query(sql)
 const buyer=randomUUID(),other=randomUUID(),admin=randomUUID(),hash='a'.repeat(64)
 let chain=true,verifyCalls=0
 try{
  await exec(`CREATE SCHEMA ${schema}; SET search_path TO ${schema};
    CREATE TABLE users(id uuid primary key,role text);
    CREATE TABLE deposits(id uuid primary key,user_id uuid,amount_trx numeric,status text,method text,currency text,receipt_data text,created_at timestamptz,updated_at timestamptz,verifier_id uuid,verified_at timestamptz);
    CREATE TABLE wallets(id uuid primary key,user_id uuid,balance_trx numeric,balance_usdt numeric,is_primary boolean,is_eight_engine_controlled boolean,created_at timestamptz,updated_at timestamptz);
    CREATE TABLE ledger_entries(user_id uuid,entry_type text,amount numeric,currency text,description text,metadata jsonb);
    CREATE TABLE weave_receipts(id uuid default gen_random_uuid(),receipt_number text,user_id uuid,kind text,source text,source_id text,amount numeric,currency text,status text,description text,metadata jsonb);
    CREATE TABLE file_folder_purchases(id uuid,payment_reference text);
    CREATE TABLE weave_flame_coin_orders(id uuid,payment_method text,bank_reference text);
    CREATE TABLE bridge_deposits(id uuid,tx_hash text,status text);
  `)
  await q('INSERT INTO users VALUES($1,\'client\'),($2,\'client\'),($3,\'admin\')',[buyer,other,admin])
  const compiled=ts.transpileModule(fs.readFileSync('lib/client-trx-deposits.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText
  const exports={}
  const deps={'node:crypto':require('node:crypto'),'@/lib/db':{getPool:()=>({connect:async()=>({query:q,release(){}})})},'@/lib/trx-payment':{trxPaymentToFlameCoin:amount=>amount},'@/lib/tron-deposit-proof':{verifyConfirmedTrxDeposit:async(h,a)=>{verifyCalls++;assert.equal(h,hash);assert.equal(a,10);if(!chain)throw Error('Synthetic chain proof rejected')}},'@/lib/weave-receipts':{ensureWeaveReceiptSchema:async()=>{}}}
  new Function('exports','require',compiled)(exports,n=>{assert(n in deps,n);return deps[n]})
  await assert.rejects(exports.submitClientTronDeposit(buyer,10,'wrong'),/transaction ID/)
  await q('INSERT INTO file_folder_purchases VALUES(gen_random_uuid(),$1)',['b'.repeat(64)])
  await assert.rejects(exports.submitClientTronDeposit(buyer,10,'b'.repeat(64)),/already recorded/)
  const a=await exports.submitClientTronDeposit(buyer,10,hash)
  const duplicate=await exports.submitClientTronDeposit(buyer,10,hash)
  assert.equal(a.id,duplicate.id);assert.equal(duplicate.existing,true)
  await assert.rejects(exports.submitClientTronDeposit(other,10,hash),/already belongs/)
  assert.equal(Number((await q('SELECT count(*) AS n FROM deposits')).rows[0].n),1)
  assert.equal(Number((await q('SELECT count(*) AS n FROM wallets')).rows[0].n),0)
  const proof={depositId:a.id,adminId:admin,decision:'approved',confirmation:'VERIFIED TRX',verifiedAmountTrx:10,ownershipConfirmed:true}
  await assert.rejects(exports.decideClientTronDeposit({...proof,ownershipConfirmed:false}),/owns the payment/)
  await assert.rejects(exports.decideClientTronDeposit({...proof,verifiedAmountTrx:11}),/exactly match/)
  chain=false;await assert.rejects(exports.decideClientTronDeposit(proof),/Synthetic chain proof rejected/)
  assert.equal(Number((await q('SELECT count(*) AS n FROM wallets')).rows[0].n),0)
  assert.equal(Number((await q('SELECT count(*) AS n FROM ledger_entries')).rows[0].n),0)
  chain=true;const result=await exports.decideClientTronDeposit(proof)
  assert.equal(result.balance,10);assert.equal(result.flameCoinAmount,10)
  await assert.rejects(exports.decideClientTronDeposit(proof),/already decided/)
  assert.equal(Number((await q('SELECT balance_trx FROM wallets')).rows[0].balance_trx),10)
  assert.equal(Number((await q('SELECT count(*) AS n FROM ledger_entries')).rows[0].n),1)
  assert.equal(Number((await q('SELECT count(*) AS n FROM weave_receipts')).rows[0].n),1)
  assert.equal(verifyCalls,2)
  console.log('PASS: disposable Client deposit proof intake, cross-payment collision, same-hash idempotency, independently verified exact synthetic credit, no duplicate ledger or receipt')
 }finally{await exec(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await(embedded?db.close():db.end())}
})().catch(e=>{console.error(e);process.exitCode=1})
