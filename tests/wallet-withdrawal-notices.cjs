const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
async function run(){
 const pglite=process.env.WEAVE_WALLET_NOTICE_PGLITE_MODULE
 const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 if(!pglite&&(!uri||new URL(uri).pathname!=='/weave_switch_test'))throw Error('Disposable /weave_switch_test PostgreSQL required')
 const db=pglite?new (require(pglite).PGlite)():new (require('pg').Client)({connectionString:uri})
 if(!pglite){await db.connect();db.exec=db.query.bind(db)}
 const requester='00000000-0000-4000-8000-000000000001'
 const admin='00000000-0000-4000-8000-000000000002'
 const observer='00000000-0000-4000-8000-000000000003'
 const inactive='00000000-0000-4000-8000-000000000004'
 const stranger='00000000-0000-4000-8000-000000000005'
 try{
  await db.exec(`CREATE TEMP TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
    CREATE TEMP TABLE withdrawal_requests (id int PRIMARY KEY,user_id uuid,amount_trx numeric,status text,admin_note text,updated_at timestamptz);
    CREATE TEMP TABLE wallets (id int PRIMARY KEY,user_id uuid,balance_trx numeric,updated_at timestamptz,is_primary boolean);
    CREATE TEMP TABLE ledger_entries(user_id uuid,entry_type text,amount numeric,currency text,balance_before numeric,balance_after numeric,description text,metadata jsonb);
    CREATE TEMP TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,link text);`)
  for(const [id,role,active] of [[requester,'agent',true],[admin,'admin',true],[observer,'admin',true],[inactive,'admin',false],[stranger,'bridger',true]])
   await db.query('INSERT INTO users VALUES($1,$2,$3)',[id,role,active])
  await db.query('INSERT INTO wallets VALUES(1,$1,100,NOW(),true)',[requester])
  for(const id of [1,2,3])await db.query("INSERT INTO withdrawal_requests VALUES($1,$2,10,'pending',NULL,NOW())",[id,requester])
  const deps={'next/server':{NextResponse:{json:(body,opts)=>Response.json(body,opts)}},'@/lib/auth-api':{getAuthUser:async req=>req.headers.get('x-test-role')==='admin'?{id:admin,role:'admin'}:{id:stranger,role:'bridger'}},'@/lib/db':{getPool:()=>({connect:async()=>({query:db.query.bind(db),release(){}})})}}
  const m={exports:{}}
  const compiled=ts.transpileModule(fs.readFileSync('app/api/admin/withdrawal/verify/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  new Function('module','exports','require',compiled)(m,m.exports,n=>deps[n]||require(n))
  const call=(id,status,role='admin')=>m.exports.POST(new Request('http://localhost/api/admin/withdrawal/verify',{method:'POST',headers:{'x-test-role':role},body:JSON.stringify({withdrawalId:id,status,rejectionNote:'TEST-PRIVATE-REFERENCE'})}))
  const notices=async()=> (await db.query('SELECT * FROM notifications ORDER BY user_id')).rows
  const balance=async()=>Number((await db.query('SELECT balance_trx FROM wallets')).rows[0].balance_trx)
  assert.equal((await call(1,'approved','bridger')).status,403)
  assert.equal((await notices()).length,0)
  assert.equal(await balance(),100)
  const approval=await call(1,'approved')
  assert.equal(approval.status,200)
  assert.match((await approval.json()).message,/payout has not been verified/)
  assert.equal(await balance(),90)
  let rows=await notices()
  assert.deepEqual(rows.map(r=>r.user_id),[requester,admin,observer])
  assert.match(rows[0].content,/does not confirm an external payout/)
  assert(!JSON.stringify(rows).includes('TEST-PRIVATE'))
  assert.equal(rows[0].link,'/wallet/deposit-withdraw')
  assert(rows.slice(1).every(r=>r.link==='/admin/control-center'))
  const error=console.error
  console.error=()=>{}
  try {
   assert.notEqual((await call(1,'approved')).status,200)
   assert.equal((await notices()).length,3)
   assert.equal(await balance(),90)
   assert.equal((await call(2,'rejected')).status,200)
   rows=await notices()
   assert.equal(rows.filter(r=>r.type==='withdrawal_rejected').length,3)
   assert.equal(await balance(),90)
   await db.exec("ALTER TABLE notifications ADD CONSTRAINT test_reject_notice CHECK (type='not-used') NOT VALID")
   assert.equal((await call(3,'approved')).status,200)
   assert.equal(await balance(),80)
   const ledger=(await db.query("SELECT amount,balance_before,balance_after,metadata FROM ledger_entries ORDER BY balance_before DESC")).rows
   assert.equal(ledger.length,2)
   assert(ledger.every(entry=>entry.metadata.payout_verified===false))
   assert.deepEqual(ledger.map(entry=>Number(entry.balance_after)),[90,80])
  } finally {console.error=error}
  console.log('PASS: authorized withdrawal decision notices, requester/admin privacy, replay, financial semantics, and fail-open bell')
 }finally{await (pglite?db.close():db.end())}
}
run().catch(e=>{console.error(e);process.exitCode=1})
