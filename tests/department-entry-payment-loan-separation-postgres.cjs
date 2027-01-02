const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto')
const root=process.cwd()
const load=(file,mocks)=>{
 const module={exports:{}}
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+'/'+file,'utf8'),{
   compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
 }).outputText,{module,exports:module.exports,require:id=>{if(!(id in mocks))throw Error(file+': '+id);return mocks[id]},console,Date,process,Buffer,Error})
 return module.exports
}
const uuid=()=>crypto.randomUUID()
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const req=(actor,body={},token='',trusted=true)=>({actor,trusted,json:async()=>body,headers:{get:k=>k==='Authorization'&&actor?'Bearer '+actor.id:k==='x-entry-ticket-token'?token:null},cookies:{get:()=>null},nextUrl:new URL('https://synthetic.test/')})
const next={NextResponse:{json:(body,opts={})=>({body,status:opts.status||200})}}
async function main(){
 assert(process.env.WEAVE_PGLITE_MODULE||process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,'Set an explicitly isolated synthetic PostgreSQL engine only')
 const embedded=Boolean(process.env.WEAVE_PGLITE_MODULE)
 if(!embedded) {
  const target=new URL(process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL)
  assert(['localhost','127.0.0.1','[::1]'].includes(target.hostname)&&target.pathname.endsWith('_test'),'Refuse any non-loopback or non-test database')
 }
 const schema='entry_test_'+uuid().replaceAll('-','')
 const raw=embedded?new(require(process.env.WEAVE_PGLITE_MODULE).PGlite)():
   new(require('pg').Pool)({connectionString:process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,max:8})
 // PGlite operates a single database connection; serialize physical transaction sessions.
 // CI PostgreSQL uses real concurrent connections and row locks. Both arrival orders
 // are exercised in either mode; provider calls remain strictly deterministic fakes.
 let tail=Promise.resolve()
 async function lease(){
  if(!embedded){const c=await raw.connect();await c.query('SET search_path TO '+schema+',pg_catalog');return c}
  let done;const prev=tail;tail=new Promise(r=>done=r);await prev
  return {query:async(...v)=>{const r=await raw.query(...v);return {...r,rowCount:r.rows.length||r.affectedRows||0}},release:()=>done()}
 }
 let admin,worker,initializeCalls=0,providerStatus='pending',providerAmount=100000,providerEmail='',providerPaidAt=null,providerBarrier=null,providerResponseLost=false,providerAcceptedReference=null,providerVerifyUnavailable=false
 const queries=[]
 let loanLockBarrier=null
 const pool={connect:async()=>{
  const c=await lease()
  return {query:async(q,v)=>{queries.push(String(q));const r=await c.query(q,v);
   if(loanLockBarrier&&String(q).includes('WHERE id=$1::uuid FOR UPDATE')&&String(q).includes('SELECT * FROM departmental_entry_tickets'))await loanLockBarrier()
   return r},release:()=>c.release()}
 },query:async(...args)=>{const c=await lease();try{return await c.query(...args)}finally{c.release()}}}
 const sql=async(parts,...values)=>{const query=parts.reduce((p,s,i)=>p+(i?'$'+i:'')+s,'');return (await pool.query(query,values)).rows}
 const db={sql,getPool:()=>pool,getSessionByToken:async token=>token===admin?.id?{role:'admin',user_id:admin.id}:null}
 const query=async(q,params=[])=>pool.query(q,params)
 const row=async(q,params=[]) => (await query(q,params)).rows[0]
 const schemaSql=`
 CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active bool,name text,email text UNIQUE,username text UNIQUE,
  gender text,password_hash text,departmental_code text,referral_code text,referred_by uuid,referred_by_bridger_id uuid,
  assigned_agent_id uuid,created_at timestamptz,updated_at timestamptz,terms_accepted_at timestamptz);
 CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,title text,content text,from_user_name text,link text);
 CREATE TABLE weave_regional_manager_appointments(user_id uuid,status text);
 CREATE TABLE wallets(id uuid PRIMARY KEY,user_id uuid,balance_trx numeric(30,8),balance_usdt numeric(30,8),is_primary bool,is_eight_engine_controlled bool,created_at timestamptz,updated_at timestamptz);
 CREATE TABLE ledger_entries(id uuid DEFAULT gen_random_uuid(),user_id uuid,entry_type text,amount numeric(20,6),currency text,balance_before numeric(20,6),balance_after numeric(20,6),description text,metadata jsonb);
 CREATE TABLE bridger_profiles(id uuid,user_id uuid,status text,referrals int,total_earnings numeric,commission_rate numeric,created_at timestamptz,updated_at timestamptz);
 CREATE TABLE agent_profiles(id uuid,user_id uuid,agent_type text,status text,rating numeric,total_earnings numeric,matches_completed int,commission_rate numeric,created_at timestamptz,updated_at timestamptz);
 CREATE TABLE sessions(id uuid,user_id uuid,token text,created_at timestamptz,expires_at timestamptz);
 CREATE TABLE terms_acceptance_log(user_id uuid,role text,terms_version int,full_name_confirmed text);`
 try {
  if(embedded)await raw.exec('CREATE SCHEMA '+schema+'; SET search_path TO '+schema+',pg_catalog')
  else await raw.query('CREATE SCHEMA '+schema)
  const c=await lease()
  try {
   if(embedded)await raw.exec(schemaSql+';'+fs.readFileSync('migrations/20260901_departmental_gate.sql','utf8'))
   else await c.query(schemaSql+';'+fs.readFileSync('migrations/20260901_departmental_gate.sql','utf8'))
  }finally{c.release()}
  admin={id:uuid(),role:'admin'};worker={id:uuid(),role:'bridger'}
  await query('INSERT INTO users(id,role,is_active,name) VALUES($1,$2,true,$3),($4,$5,true,$6)',[admin.id,'admin','Synthetic administrator',worker.id,'bridger','Synthetic bridger'])
  const codes={generateCode:()=> 'BRIDGER-'+crypto.randomBytes(8).toString('hex').toUpperCase(),validateDepartmentalCode:async(code,dept)=>{
    const r=await row("SELECT status FROM departmental_codes WHERE code=$1 AND department=$2 AND expires_at>NOW()",[code,dept])
    return {valid:r?.status==='ACTIVE',error:r?.status==='USED'?'Code has already been used.':'Code invalid'}
  }}
  const tickets=load('lib/department-entry-tickets.ts',{'node:crypto':crypto,'./db':db,'./opay-config':{WEAVE_OPAY_ACCOUNT_NUMBER:'test-only'},'./departmental-codes':codes,'./saturday-free-entry':{saturdayFreeEntryWindow:()=>({active:false})},'./department-entry-pricing':{departmentEntryTicketPrice:()=>10}})
  const loans=load('lib/department-entry-loan-support.ts',{'@/lib/db':db,'@/lib/departmental-codes':codes,'@/lib/department-entry-tickets':tickets})
  await tickets.ensureDepartmentEntryTicketSchema();await loans.ensureEntryLoanSupportSchema()
  const provider={
   createPaystackReference:()=> 'ENTRY-'+uuid(),
   initializePaystackTransaction:async x=>{initializeCalls++;providerAcceptedReference=x.reference;const reserved=await row('SELECT status,payment_reference FROM departmental_entry_tickets WHERE id=$1',[x.metadata.ticket_id]);assert.equal(reserved?.status,'VERIFYING');assert.equal(reserved?.payment_reference,x.reference,'Reservation must be visible on another DB connection before provider invocation');if(providerBarrier)await providerBarrier();if(providerResponseLost)throw Error('Synthetic provider accepted but response was lost');return {reference:x.reference,authorizationUrl:'https://synthetic.invalid/'+x.reference}},
   verifyPaystackTransaction:async ref=>{if(providerVerifyUnavailable)throw Error('Synthetic provider verification unavailable');return {status:providerStatus,reference:ref,amount:providerAmount,currency:'NGN',customer:{email:providerEmail},paid_at:providerPaidAt}},
   paystackTransactionMatches:({transaction:t,expectedReference:r,expectedAmountKobo:a,expectedEmail:e})=>
    t.status==='success'&&t.reference===r&&t.amount===a&&t.currency==='NGN'&&t.customer.email===e
  }
  const pay=load('lib/department-entry-paystack.ts',{'node:crypto':crypto,'@/lib/db':db,'@/lib/department-entry-pricing':{departmentEntryTicketPrice:()=>10},'@/lib/paystack-config':{getPaystackConfig:async()=>({publicOrigin:'https://synthetic.invalid'})},'@/lib/paystack':provider,'@/lib/department-entry-tickets':tickets,'@/lib/department-entry-loan-support':loans})
  const common={'next/server':next,'@/lib/db':db,'@/lib/request-origin':{trustedMutationOrigin:r=>r.trusted},'@/lib/department-entry-tickets':tickets,'@/lib/department-entry-loan-support':loans,'@/lib/department-entry-paystack':pay,'@/lib/auth-api':{getAuthUser:async r=>r.actor}}
  const adminLoans=load('app/api/admin/department-entry/loan-support/route.ts',common)
  const adminTickets=load('app/api/admin/department-entry/tickets/route.ts',common)
  const publicLoan=load('app/api/department-entry/loan-support/route.ts',common)
  const publicPay=load('app/api/department-entry/ticket/paystack/route.ts',common)
  const register=load('app/api/auth/register/route.ts',{...common,'node:crypto':crypto,'bcryptjs':{hash:async()=> 'not-a-real-password-hash',compare:async()=>false},'@/lib/regional-manager-operations':{},'@/lib/distribution-entry-bonuses':{},'@/lib/auth-throttle':{consumeAuthAttempt:async()=>({allowed:true})},'@/lib/client-monthly-subscription':{normalizeRegisteredGender:g=>g},'@/lib/bridger-referral-commission':{},'@/lib/departmental-codes':codes,'@/lib/weave-infrastructure':{getDivineShieldState:async()=>({active:false})},'@/lib/user-referral':{buildUserReferralCode:id=>id},'@/lib/referral-bonus':{},'@/lib/public-flame-movement':{publicFlameMovementCodeFromRequest:()=>null,recordPublicFlameMovementEvent:async()=>{}},'@/lib/administrations-activity-notifications':{notifyAdministrationsActivity:async()=>{}}})
  const fixture=async(name)=>{
   const id=uuid(),token=crypto.randomBytes(32).toString('hex'),email=name+'@synthetic.test'
   await query(`INSERT INTO departmental_entry_tickets(id,ticket_number,access_token_hash,department,status,price_flame_coin,trx_ngn_rate,amount_ngn,opay_account_number,expires_at)
     VALUES($1,$2,$3,'BRIDGER','PRESENTED',10,100,1000,'test-only',NOW()+INTERVAL '1 day')`,[id,'ENTRY-B-'+name,hash(token)])
   return {id,token,email}
  }
  const loanBody=f=>({name:'Synthetic Applicant',email:f.email,phone:'',statement:'Returning staff request for human review only',acceptsDeduction:true})
  const loanCall=f=>publicLoan.POST(req(null,loanBody(f),f.token))
  const payCall=f=>publicPay.POST(req(null,{payerName:'Synthetic Applicant',payerEmail:f.email},f.token))
  const decide=(id,status,actor=admin,trusted=true)=>adminLoans.PATCH(req(actor,{id,status,note:'Synthetic manual review of original ticket only'},'',trusted))
  const check=f=>adminTickets.PATCH(req(admin,{ticketId:f.id,action:'check_payment'}))
  const issue=f=>adminTickets.PATCH(req(admin,{ticketId:f.id,action:'approve'}))
  const getLoan=async f=>row('SELECT * FROM department_entry_loan_requests WHERE ticket_id=$1',[f.id])
  const getTicket=async f=>row('SELECT * FROM departmental_entry_tickets WHERE id=$1',[f.id])
  // Loan wins, payment initializer is rejected before calling provider.
  const one=await fixture('loan-first')
  let loanLocked,releaseLoan
  const lockedPromise=new Promise(r=>loanLocked=r),waitLoan=new Promise(r=>releaseLoan=r)
  loanLockBarrier=async()=>{loanLocked();await waitLoan}
  const pendingLoan=loanCall(one)
  await lockedPromise
  const competingPay=payCall(one)
  await new Promise(r=>setTimeout(r,20))
  releaseLoan()
  const [loanRecorded,paymentDenied]=await Promise.all([pendingLoan,competingPay])
  loanLockBarrier=null
  assert.equal(loanRecorded.status,201)
  assert.equal(paymentDenied.status,409)
  assert.equal(initializeCalls,0)
  assert.equal((await getTicket(one)).status,'PRESENTED')
  // Expired, never-paid review can only be reopened by Admin; no debt/code.
  const l1=await getLoan(one)
  await query("UPDATE departmental_entry_tickets SET status='EXPIRED',expires_at=NOW()-INTERVAL '1 day' WHERE id=$1",[one.id])
  assert.equal((await decide(l1.id,'approved')).status,409)
  assert.equal((await decide(l1.id,'reopen_review',worker)).status,403)
  assert.equal((await decide(l1.id,'reopen_review',admin,false)).status,403)
  assert.equal((await decide(l1.id,'reopen_review')).status,200)
  assert.equal((await getLoan(one)).status,'reviewing')
  assert.equal((await getTicket(one)).status,'PRESENTED')
  assert.equal((await getTicket(one)).price_flame_coin,'10.00000000')
  assert.equal((await row('SELECT count(*)::int n FROM departmental_codes')).n,0)
  assert.equal((await row('SELECT count(*)::int n FROM ledger_entries')).n,0)
  assert.equal((await decide(l1.id,'reopen_review')).status,409,'Not a repeated review refresh on a live ticket')
  // Checkout wins; overlap of incoming actions is tested with a paused synthetic provider.
  const two=await fixture('payment-wins')
  let entered,releaseProvider
  const enteredPromise=new Promise(r=>entered=r)
  const waitProvider=new Promise(r=>releaseProvider=r)
  providerBarrier=async()=>{entered();await waitProvider}
  const payPending=payCall(two)
  await enteredPromise
  const competingLoan=loanCall(two)
  // Reject loan and duplicate checkout while provider still paused; proves
  // reservation committed and no transaction/connection retained across network.
  let waitTimer
  const [loanDenied,duplicatePayment]=await Promise.race([
    Promise.all([competingLoan,payCall(two)]),
    new Promise((_,reject)=>{waitTimer=setTimeout(()=>reject(Error('Provider call holds database lock')),3000)})
  ]).finally(()=>{clearTimeout(waitTimer);releaseProvider()})
  const payment=await payPending
  assert.equal(duplicatePayment.status,409)
  providerBarrier=null
  assert.equal(payment.status,200);assert.equal(loanDenied.status,409)
  assert.equal(initializeCalls,1)
  assert.equal(await getLoan(two),undefined)
  assert.equal((await getTicket(two)).status,'VERIFYING')
  // Network loss after provider acceptance: exact original reference survives, no
  // new external checkout/loan/approval created, subsequent provider verification finds it.
  const lost=await fixture('provider-lost-response')
  providerResponseLost=true
  const ambiguous=await payCall(lost)
  providerResponseLost=false
  assert.equal(ambiguous.status,409)
  assert.match(ambiguous.body.error,/Keep your original ticket and reserved reference/)
  const acceptedRef=providerAcceptedReference
  const durable=await getTicket(lost)
  assert.equal(durable.status,'VERIFYING')
  assert.equal(durable.payment_reference,acceptedRef)
  assert.match(ambiguous.body.error,new RegExp(acceptedRef))
  assert.equal((await payCall(lost)).status,409)
  assert.equal((await loanCall(lost)).status,409)
  assert.equal(await getLoan(lost),undefined)
  assert.equal((await issue(lost)).status,409)
  assert.equal(initializeCalls,2)
  providerVerifyUnavailable=true
  assert.equal((await check(lost)).status,500)
  providerVerifyUnavailable=false
  assert.equal((await getTicket(lost)).payment_reference,acceptedRef)
  providerStatus='pending';providerEmail=lost.email
  assert.equal((await check(lost)).status,409)
  assert.equal((await getTicket(lost)).status,'VERIFYING')
  providerStatus='success'
  assert.equal((await check(lost)).status,200)
  assert.equal((await getTicket(lost)).payment_reference,acceptedRef)
  assert.equal((await getTicket(lost)).status,'PAYMENT_PENDING')
  assert.equal((await row('SELECT count(*)::int n FROM departmental_codes WHERE registration_request_id=$1',[lost.id])).n,0)
  // Existing legacy conflict reproduces the exact stranded request: loan created, old checkout later attached.
  const three=await fixture('legacy-conflict')
  assert.equal((await loanCall(three)).status,201)
  const l3=await getLoan(three)
  const ref='ENTRY-'+uuid()
  await query("UPDATE departmental_entry_tickets SET status='VERIFYING',payment_reference=$2,payment_submitted_at=NOW(),payer_email=$3 WHERE id=$1",[three.id,ref,three.email])
  providerEmail=three.email
  const queue=await adminLoans.GET(req(admin))
  assert(queue.body.requests.some(r=>r.id===l3.id&&r.ticket_status==='VERIFYING'&&r.has_payment_evidence===true))
  for(const status of ['abandoned','failed','ongoing','pending','reversed']){
   providerStatus=status; const result=await check(three)
   assert.equal(result.status,409);assert.match(result.body.error,new RegExp(status))
   // A non-successful provider check is not a loan decision. Only an
   // authorized Administrations reviewer supplying a reason can choose manual loan.
   assert.equal((await adminLoans.PATCH(req(admin,{id:l3.id,status:'approved',note:''}))).status,400)
   assert.equal((await decide(l3.id,'approved',worker)).status,403)
   assert.equal((await decide(l3.id,'reopen_review')).status,409)
   assert.equal((await getTicket(three)).payment_reference,ref)
   assert.equal((await getTicket(three)).status,'VERIFYING')
  }
  providerStatus='success';providerAmount=99999
  assert.notEqual((await check(three)).status,200)
  assert.equal((await getTicket(three)).status,'VERIFYING')
  providerAmount=100000;providerEmail='wrong@synthetic.test'
  assert.notEqual((await check(three)).status,200)
  providerEmail=three.email
  assert.equal((await check(three)).status,200)
  assert.equal((await getTicket(three)).status,'PAYMENT_PENDING')
  assert.equal((await decide(l3.id,'approved')).status,409)
  assert.equal((await issue(three)).status,200)
  assert.equal((await getTicket(three)).payment_reference,ref)
  assert.equal((await getLoan(three)).status,'declined')
  assert.equal((await issue(three)).status,409)
  const paidCode=await row('SELECT code FROM departmental_codes WHERE registration_request_id=$1',[three.id])
  const join=email=>register.POST(req(null,{email,username:'synthetic-'+email.split('@')[0],name:'Synthetic Applicant',gender:'male',password:'example-test-password',role:'bridger',department:'BRIDGER',termsAccepted:true,fullNameConfirmed:'Synthetic Applicant',departmentalCode:paidCode.code}))
  assert.equal((await join('different@synthetic.test')).status,409)
  const registered=await join(three.email)
  assert.equal(registered.status,200)
  assert.equal(JSON.stringify(registered.body.user.platform_wallet_balance),'0')
  assert.equal((await row('SELECT count(*)::int n FROM ledger_entries')).n,0)
  assert.equal((await row('SELECT balance_trx FROM wallets WHERE user_id=$1',[registered.body.user.id])).balance_trx,'0.00000000')
  const mismatched=await fixture('conflicting-payer')
  assert.equal((await loanCall(mismatched)).status,201)
  const mismatchedLoan=await getLoan(mismatched)
  const refMismatch='ENTRY-'+uuid()
  providerEmail='another-payer@synthetic.test'
  await query("UPDATE departmental_entry_tickets SET status='VERIFYING',payment_reference=$2,payment_submitted_at=NOW(),payer_email=$3 WHERE id=$1",[mismatched.id,refMismatch,providerEmail])
  assert.equal((await check(mismatched)).status,200,'The actual money received is still reviewed accurately')
  assert.equal((await issue(mismatched)).status,409,'Different loan applicant and verified payer cannot receive the same code')
  assert.equal((await decide(mismatchedLoan.id,'approved')).status,409)
  assert.equal((await getTicket(mismatched)).payment_reference,refMismatch)
  assert.equal((await row('SELECT count(*)::int n FROM departmental_codes WHERE registration_request_id=$1',[mismatched.id])).n,0)
  // Known expired attached reference never reopens, including late or undated receipts.
  const four=await fixture('expired-attached')
  assert.equal((await loanCall(four)).status,201)
  const l4=await getLoan(four),ref4='ENTRY-'+uuid()
  await query("UPDATE departmental_entry_tickets SET status='EXPIRED',payment_reference=$2,payment_submitted_at=NOW()-INTERVAL '2 days',payer_email=$3,expires_at=NOW()-INTERVAL '1 day' WHERE id=$1",[four.id,ref4,four.email])
  providerEmail=four.email
  assert.equal((await decide(l4.id,'reopen_review')).status,409)
  providerPaidAt=new Date().toISOString()
  const late=await check(four);assert.equal(late.status,409);assert.match(late.body.error,/expired_receipt_review/)
  providerPaidAt=null;assert.equal((await check(four)).status,409)
  assert.equal((await getTicket(four)).payment_reference,ref4)
  providerPaidAt=new Date(Date.now()-36*3600000).toISOString()
  const timely=await check(four);assert.equal(timely.status,200)
  assert.equal((await getTicket(four)).status,'PAYMENT_PENDING')
  assert.equal((await decide(l4.id,'approved')).status,409)
  assert.equal((await getTicket(four)).payment_reference,ref4)
  // Exact reported state: original returning-staff loan was recorded, an
  // unconfirmed checkout is attached, no code or confirmed receipt exists.
  // Administrations enters the reason and decides the unpaid manual loan.
  const confirmedLegacy=await fixture('confirmed-legacy')
  assert.equal((await loanCall(confirmedLegacy)).status,201)
  const confirmedLoan=await getLoan(confirmedLegacy)
  await query("UPDATE departmental_entry_tickets SET status='VERIFYING',payment_reference=$2,payment_submitted_at=NOW(),verified_at=NOW(),payer_email=$3 WHERE id=$1",[confirmedLegacy.id,'ENTRY-'+uuid(),confirmedLegacy.email])
  assert.equal((await decide(confirmedLoan.id,'approved')).status,409,'Confirmed payment cannot be manually relabelled a loan even with stale VERIFYING status')
  assert.equal((await row('SELECT count(*)::int n FROM departmental_codes WHERE registration_request_id=$1',[confirmedLegacy.id])).n,0)
  const manual=await fixture('manual-returning-staff')
  assert.equal((await loanCall(manual)).status,201)
  const pendingManual=await getLoan(manual),manualRef='ENTRY-'+uuid()
  await query("UPDATE departmental_entry_tickets SET status='VERIFYING',payment_reference=$2,payment_submitted_at=NOW(),payer_email=$3 WHERE id=$1",[manual.id,manualRef,manual.email])
  const manualQueue=await adminLoans.GET(req(admin))
  assert(manualQueue.body.requests.some(r=>r.id===pendingManual.id&&r.ticket_status==='VERIFYING'&&r.has_checkout_attempt===true&&r.has_confirmed_payment===false))
  assert.equal((await adminLoans.PATCH(req(admin,{id:pendingManual.id,status:'approved',note:'short'}))).status,400)
  assert.equal((await decide(pendingManual.id,'approved',worker)).status,403)
  assert.equal((await decide(pendingManual.id,'approved',admin,false)).status,403)
  providerVerifyUnavailable=true
  const manualApproved=await adminLoans.PATCH(req(admin,{id:pendingManual.id,status:'approved',note:'Returning staff confirmed; no payment was received for this entry.'}))
  assert.equal(manualApproved.status,200,'Manual loan approval works with unavailable provider')
  providerVerifyUnavailable=false
  const approvedManual=await getLoan(manual),manualTicket=await getTicket(manual)
  assert.equal(approvedManual.status,'approved')
  assert.equal(approvedManual.approved_principal,'10.000000')
  assert.match(approvedManual.admin_note,/no payment was received/)
  assert.equal(manualTicket.status,'CODE_ISSUED')
  assert.equal(manualTicket.payment_reference,manualRef)
  assert(manualTicket.payment_submitted_at)
  assert.equal(manualTicket.verified_at,null)
  assert.equal(manualTicket.verified_by,null)
  const manualCode=await row('SELECT id, code FROM departmental_codes WHERE registration_request_id=$1',[manual.id])
  const manualAudit=await row("SELECT metadata FROM departmental_audit_log WHERE code_id=$1 AND event='ISSUE_CODE'",[manualCode.id])
  assert.equal(manualAudit.metadata.manualUnpaidCheckoutReview,true)
  assert.equal(manualAudit.metadata.originalCheckoutReferenceRetained,true)
  assert.equal((await decide(pendingManual.id,'approved')).status,409)
  assert.equal((await issue(manual)).status,409)
  assert.equal((await payCall(manual)).status,409)
  assert.equal((await check(manual)).status,409,'Paid verification cannot silently convert an approved loan')
  assert.equal((await publicLoan.GET(req(null,{},manual.token))).body.registrationCode,manualCode.code)
  const manualJoin=email=>register.POST(req(null,{email,username:'manual-'+email.split('@')[0],name:'Synthetic Applicant',gender:'male',password:'example-test-password',role:'bridger',department:'BRIDGER',termsAccepted:true,fullNameConfirmed:'Synthetic Applicant',departmentalCode:manualCode.code}))
  assert.equal((await manualJoin('foreign@synthetic.test')).status,409)
  const manualRegistered=await manualJoin(manual.email)
  assert.equal(manualRegistered.status,200)
  assert.equal((await row('SELECT balance_trx FROM wallets WHERE user_id=$1',[manualRegistered.body.user.id])).balance_trx,'-10.00000000')
  assert.equal((await row('SELECT count(*)::int n FROM ledger_entries WHERE user_id=$1',[manualRegistered.body.user.id])).n,1)
  assert.equal((await getLoan(manual)).status,'registered')
  assert.equal((await row('SELECT count(*)::int n FROM departmental_codes WHERE registration_request_id=$1',[manual.id])).n,1)
  const duplicateManual=await manualJoin(manual.email)
  assert.equal(duplicateManual.status,409)
  assert.equal(duplicateManual.body.code,'ENTRY_CODE_UNAVAILABLE')
  assert.equal((await row('SELECT count(*)::int n FROM ledger_entries WHERE user_id=$1',[manualRegistered.body.user.id])).n,1)
  assert(queries.some(q=>q.includes('access_token_hash=$1')&&q.includes('FOR UPDATE')))
  assert(queries.some(q=>q.includes('WHERE id=$1::uuid FOR UPDATE')))
  const source=fs.readFileSync('components/admin/department-entry-tickets-panel.tsx','utf8')
  assert.match(source,/\['PAYMENT_PENDING', 'VERIFYING'\]/)
  assert.match(fs.readFileSync('components/admin/department-entry-loan-requests-panel.tsx','utf8'),/Find original payment ticket/)
  console.log('PASS: actual A Time and public synthetic routes; loan-first and checkout-first exclusivity; durable reservation and response loss recovery; confirmed payment safeguards, manual unpaid legacy checkout approval, expired unpaid recovery, genuine receipt-only paid registration and zero loan debt, identity and duplicate-code guards. Engine: '+(embedded?'PGlite with serialized connection':'PostgreSQL with concurrent sessions'))
 }finally{
  if(embedded)await raw.close()
  else{await raw.query('DROP SCHEMA '+schema+' CASCADE');await raw.end()}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
