const assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID,randomBytes}=require('node:crypto'),{stripTypeScriptTypes}=require('node:module'),{Pool}=require('pg')
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname))throw Error('Disposable loopback PostgreSQL required')
const suffix=randomBytes(6).toString('hex'),schema='weave_release_fixture_'+suffix,role='weave_release_role_'+suffix
const control=new Pool({connectionString:url,max:1})
let owner,app,createdSchema=false,createdRole=false
const tag=async(strings,...values)=>(await app.query(strings.map((x,i)=>x+(i<values.length?'$'+(i+1):'')).join(''),values)).rows
const bind=(file,names,deps={})=>{const source=stripTypeScriptTypes(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'});return new Function(...Object.keys(deps),source+'\nreturn {'+names.join(',')+'}')(...Object.values(deps))}
const mig=path=>fs.readFileSync(path,'utf8').replace(/\bpublic\b/g,schema).replace(/\bweave_app\b/g,role)
const bootstrap=async()=>{
 await control.query('CREATE ROLE '+role);createdRole=true
 await control.query('CREATE SCHEMA '+schema);createdSchema=true
 owner=new Pool({connectionString:url,max:4,options:'-c search_path='+schema+',pg_catalog'})
 await owner.query(`GRANT USAGE ON SCHEMA ${schema} TO ${role};
 CREATE TABLE users(id uuid PRIMARY KEY,email text,password_hash text,role text,is_active boolean,name text);
 CREATE TABLE wallets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,tron_address varchar(100),balance_trx numeric(20,6),balance_usdt numeric(20,6),is_primary boolean,created_at timestamp DEFAULT now(),updated_at timestamp DEFAULT now(),private_key text,is_eight_engine_controlled boolean,play_balance numeric DEFAULT 0);
 CREATE TABLE withdrawals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount_trx numeric,to_address varchar,tx_hash varchar,status varchar,created_at timestamp,updated_at timestamp);
 CREATE TABLE deposits(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount_usd numeric,amount_trx numeric,status varchar,flw_reference varchar,flw_transaction_id varchar,created_at timestamp DEFAULT now(),updated_at timestamp DEFAULT now(),verifier_id uuid,verified_at timestamptz);
 CREATE TABLE transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,wallet_id uuid,amount numeric,status varchar);
 CREATE TABLE departmental_codes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code varchar UNIQUE,department varchar,status varchar,issued_by uuid,issued_at timestamptz DEFAULT now(),expires_at timestamptz,used_by uuid,used_at timestamptz,registration_request_id uuid,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
 CREATE TABLE departmental_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event varchar,department varchar,administration_actor uuid,target_user uuid,code_id uuid,result varchar,metadata jsonb,timestamp timestamptz DEFAULT now());
 CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type varchar(80),title varchar(255),content text,from_user_id uuid,from_user_name varchar(255),link text,is_read boolean DEFAULT false);
 CREATE TABLE client_file_folders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,file_number text,status text);
 GRANT SELECT(id,role,is_active,name,email),UPDATE(id) ON users TO ${role};
 GRANT SELECT,INSERT(id,user_id,tron_address,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled,created_at,updated_at),UPDATE(balance_trx,balance_usdt,updated_at) ON wallets TO ${role};
 GRANT SELECT,INSERT,UPDATE ON departmental_codes TO ${role};
 GRANT SELECT,INSERT ON departmental_audit_log TO ${role};
 GRANT SELECT(user_id,type,link),INSERT(user_id,type,title,content,from_user_id,from_user_name,link,id) ON notifications TO ${role};
 GRANT SELECT(id,client_id,file_number,status) ON client_file_folders TO ${role};`)
 const admin=randomUUID(),borrower=randomUUID(),wallet=randomUUID(),unmatched=randomUUID(),unmatchedWallet=randomUUID(),code=randomUUID(),issue=randomUUID(),used=randomUUID(),loan=randomUUID(),ticket=randomUUID()
 await owner.query("INSERT INTO users(id,email,password_hash,role,is_active) VALUES($1,'admin@invalid.example','disabled','admin',true),($2,'borrower@invalid.example','disabled','bridger',true),($3,'other@invalid.example','disabled','agent',true)",[admin,borrower,unmatched])
 await owner.query("INSERT INTO wallets(id,user_id,balance_trx,balance_usdt,is_primary,private_key) VALUES($1,$2,-37.125,0,true,'SYNTHETIC-NEVER-READ'),($3,$4,9,0,true,'SYNTHETIC-NEVER-READ')",[wallet,borrower,unmatchedWallet,unmatched])
 await owner.query("INSERT INTO departmental_codes(id,code,department,status,issued_by,issued_at,used_by,used_at,registration_request_id) VALUES($1,'SYNTHETIC-CODE','BRIDGER','USED',$2,now()-interval '2 days',$3,now()-interval '1 day',$4)",[code,admin,borrower,ticket])
 await owner.query("INSERT INTO departmental_audit_log(id,event,department,code_id,result,metadata,timestamp) VALUES($1,'ISSUE_CODE','BRIDGER',$2,'SUCCESS',$3::jsonb,now()-interval '2 days')",[issue,code,JSON.stringify({source:'administrations_entry_loan',loanRequestId:loan,approverId:admin,principalSystemSwitch:37.125})])
 await owner.query("INSERT INTO departmental_audit_log(id,event,department,code_id,target_user,result,timestamp) VALUES($1,'USE_CODE','BRIDGER',$2,$3,'SUCCESS',now()-interval '1 day')",[used,code,borrower])
 const m=mig('migrations/20261222_financial_opening_owner_schema.sql')
 const connection=await owner.connect()
 try{
  await assert.rejects(connection.query(m),/Unmatched, positive, ambiguous/);await connection.query('ROLLBACK')
  assert.equal((await connection.query("SELECT to_regclass('ledger_entries') IS NULL AS absent")).rows[0].absent,true)
  assert.equal(Number((await connection.query('SELECT balance_trx FROM wallets WHERE id=$1',[wallet])).rows[0].balance_trx),-37.125)
  await connection.query('UPDATE wallets SET balance_trx=0 WHERE id=$1',[unmatchedWallet])
  const duplicate=randomUUID()
  await connection.query('INSERT INTO departmental_audit_log(id,event,department,code_id,result,metadata,timestamp) SELECT $1,event,department,code_id,result,metadata,timestamp FROM departmental_audit_log WHERE id=$2',[duplicate,issue])
  await assert.rejects(connection.query(m),/Unmatched, positive, ambiguous/);await connection.query('ROLLBACK')
  await connection.query('DELETE FROM departmental_audit_log WHERE id=$1',[duplicate])
  await connection.query(m);await connection.query(m)
  const entries=(await connection.query("SELECT * FROM ledger_entries WHERE metadata->>'source'='opening_entry_loan_reconciliation'")).rows
  assert.equal(entries.length,1);assert.equal(Number(entries[0].amount),37.125);assert.equal(entries[0].balance_before,null);assert.equal(Number(entries[0].balance_after),-37.125);assert.equal(entries[0].metadata.wallet_changed,false)
  assert.equal(Number((await connection.query('SELECT balance_trx FROM wallets WHERE id=$1',[wallet])).rows[0].balance_trx),-37.125)
  await connection.query(mig('migrations/20261222_receipt_owner_schema.sql'));await connection.query(mig('migrations/20261222_future_entry_owner_schema.sql'));await connection.query(mig('migrations/20261222_operational_owner_schema.sql'))
  assert.equal((await connection.query('SELECT COUNT(*)::int n FROM department_entry_loan_requests')).rows[0].n,0)
  assert.equal((await connection.query('SELECT COUNT(*)::int n FROM departmental_entry_tickets')).rows[0].n,0)
 }finally{connection.release()}
 app=new Pool({connectionString:url,max:5,options:'-c search_path='+schema+',pg_catalog -c role='+role})
 const identity=(await app.query("SELECT current_user,current_schema(),has_schema_privilege(current_user,current_schema(),'CREATE') ddl,has_column_privilege(current_user,'wallets','private_key','SELECT') secret")).rows[0]
 assert.equal(identity.current_user,role);assert.equal(identity.current_schema,schema);assert.equal(identity.ddl,false);assert.equal(identity.secret,false)
 await assert.rejects(app.query('SELECT private_key FROM wallets'),/permission denied/)
 console.log('Opening balance audit proof, tamper rejection, rerun and key access denial passed.')
}

async function withdrawal(){
 const client=randomUUID(),staff=randomUUID(),admin=randomUUID(),observer=randomUUID(),secondWallet=randomUUID()
 const people=new Map([[client,{id:client,role:'client',name:'Synthetic Client'}],[staff,{id:staff,role:'bridger',name:'Synthetic Staff'}],[admin,{id:admin,role:'admin',name:'Synthetic Admin'}],[observer,{id:observer,role:'client',name:'Synthetic Observer'}]])
 for(const [id,u] of people)await owner.query("INSERT INTO users(id,email,password_hash,role,is_active,name) VALUES($1,$2,'synthetic-disabled-placeholder',$3,true,$4)",[id,id+'@invalid.example',u.role,u.name])
 for(const id of [client,staff,observer])await owner.query("INSERT INTO wallets(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled) VALUES(gen_random_uuid(),$1,100,0,true,true)",[id])
 const getPool=()=>app,getAuthUser=async req=>people.get(req.headers.get('x-fixture-id'))||null
 const receipt=bind('lib/weave-receipts.ts',['ensureWeaveReceiptSchema'],{getSql:()=>tag})
 const helper=bind('lib/wallet-withdrawals.ts',['reserveWalletWithdrawal'],{getPool,...receipt,randomUUID})
 const notice=bind('lib/admin-order-notifications.ts',['notifyAdminOrder'],{getPool})
 const fc=bind('lib/flame-coin.ts',['flameCoinToNgn','isStaffCurrencyRole'])
 const common={NextResponse:Response,getAuthUser,...helper,...notice}
 const trx=bind('app/api/wallet/withdraw/route.ts',['POST'],common)
 const opay=bind('app/api/wallet/withdraw/opay/route.ts',['POST'],{...common,...fc,getTrxPaymentNgnRate:async()=>({source:'live',rateNgnPerTrx:500}),WORLD_RULES:{PLATFORM_FEE_PERCENT:5}})
 const approve=bind('app/api/admin/withdrawal/verify/route.ts',['POST'],{NextResponse:Response,getAuthUser,getPool})
 const call=async(route,id,body)=>{const r=await route.POST(new Request('https://fixture.invalid',{method:'POST',headers:{'x-fixture-id':id},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()}}
 const balance=async user=>Number((await app.query('SELECT balance_trx FROM wallets WHERE user_id=$1 AND is_primary=true',[user])).rows[0].balance_trx)
 const trReq=(id,amount)=>call(trx,id,{amount,address:'T'+'1'.repeat(33)})
 const opReq=(id,amount)=>call(opay,id,{amount,bankName:'Synthetic Bank',accountNumber:'0000000000',accountName:'Synthetic Owner'})
 assert.equal((await trReq(staff,10)).status,403);assert.equal((await opReq(client,10)).status,403)
 // Two concurrent withdrawals cannot over-reserve the single 100-unit wallet.
 const concurrent=await Promise.all([trReq(client,60),trReq(client,60)])
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409])
 const first=concurrent.find(x=>x.status===200);const id=first.body.receipt.source_id
 assert.equal(first.body.availableBalance,40);assert.equal(await balance(client),100)
 assert.equal(Number((await app.query('SELECT COUNT(*) n FROM withdrawal_requests WHERE user_id=$1',[client])).rows[0].n),1)
 assert.equal(Number((await app.query("SELECT COUNT(*) n FROM weave_receipts WHERE user_id=$1 AND source='wallet_tron_withdrawal'",[client])).rows[0].n),1)
 assert.equal((await call(approve,staff,{withdrawalId:id,status:'approved'})).status,403)
 const approved=await call(approve,admin,{withdrawalId:id,status:'approved'});assert.equal(approved.status,200);assert.match(approved.body.message,/not been verified/);assert.equal(await balance(client),40)
 assert.notEqual((await call(approve,admin,{withdrawalId:id,status:'approved'})).status,200);assert.equal(await balance(client),40)
 const ledger=(await app.query("SELECT amount,balance_before,balance_after,metadata FROM ledger_entries WHERE user_id=$1 AND metadata->>'withdrawal_id'=$2",[client,id])).rows
 assert.equal(ledger.length,1);assert.equal(Number(ledger[0].amount),60);assert.equal(Number(ledger[0].balance_before),100);assert.equal(Number(ledger[0].balance_after),40);assert.equal(ledger[0].metadata.payout_verified,false)
 const second=await trReq(client,40);assert.equal(second.status,200);assert.equal(second.body.availableBalance,0)
 const rej=await call(approve,admin,{withdrawalId:second.body.receipt.source_id,status:'rejected'});assert.equal(rej.status,200);assert.equal(await balance(client),40)
 // Force receipt failure scoped to the fictional observer and verify request rollback.
 const constraint='fixture_receipt_failure_'+randomUUID().replace(/-/g,'').slice(0,12)
 await owner.query("ALTER TABLE weave_receipts ADD CONSTRAINT "+constraint+" CHECK(user_id <> '"+observer+"'::uuid) NOT VALID")
 try{
   assert.equal((await trReq(observer,10)).status,500)
   assert.equal(Number((await app.query('SELECT COUNT(*) n FROM withdrawal_requests WHERE user_id=$1',[observer])).rows[0].n),0)
 }finally{await owner.query('ALTER TABLE weave_receipts DROP CONSTRAINT '+constraint)}
 assert.equal(await balance(observer),100)
 await owner.query("INSERT INTO wallets(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled) VALUES($1,$2,100,0,true,true)",[secondWallet,staff])
 assert.equal((await opReq(staff,10)).status,409)
 await owner.query("UPDATE wallets SET is_primary=false,balance_trx=0 WHERE id=$1",[secondWallet])
 const op=await opReq(staff,10);assert.equal(op.status,200);assert.equal(op.body.amountNgn,4750);assert.equal(await balance(staff),100)
 assert.equal((await owner.query("SELECT COUNT(*)::int n FROM notifications WHERE user_id=$1 AND type='withdrawal_approved'",[client])).rows[0].n,1)
 assert.equal((await owner.query("SELECT COUNT(*)::int n FROM notifications WHERE user_id=$1 AND type='order_placed' AND link LIKE '%order=%'",[admin])).rows[0].n,3)
 console.log('PASS: role-separated TRX/NGN requests, concurrent reservation, atomic receipt rollback, locked approval ledger, no replay debit, approved not paid, no double reservation, rejection unchanged, duplicate primary refused, real in-app Admin notifications.')

}
async function operations(){
 const neo=()=>tag, getPool=()=>app
 const ent=bind('lib/enterprise-dream.ts',['ensureEnterpriseDreamSchema','getEnterpriseDream'],{neon:neo})
 const store=bind('lib/client-business-store.ts',['ensureClientBusinessStoreSchema'],{neon:neo,normalizeCustomerDoorStory:()=>null})
 const commerce=bind('lib/legion-commerce.ts',['ensureLegionCommerceSchema','legionCarrierPath'])
 const legion=bind('lib/legion-employment.ts',['ensureLegionEmploymentSchema','getActiveLegionEmployment','activateLegionEmployment','releaseLegionEmployment'],{...ent,...store,...commerce,getPool})
 const receipts=bind('lib/weave-receipts.ts',['ensureWeaveReceiptSchema'],{getSql:()=>tag})
 const door=bind('lib/customer-door-settlement.ts',['settleCustomerDoorPayment','ensureCustomerDoorSettlementSchema'],{...receipts,getPool,randomUUID})
 const client=randomUUID(),worker=randomUUID(),payer=randomUUID(),other=randomUUID(),enterprise=randomUUID(),storeId=randomUUID(),item=randomUUID(),withdrawal=randomUUID(),secondWallet=randomUUID(),file='SYNTHETIC-'+randomUUID()
 for(const [id,role,name] of [[client,'client','Synthetic Client'],[worker,'agent','Synthetic Agent'],[payer,'bridger','Synthetic Payer'],[other,'bridger','Synthetic Observer']]){
  await owner.query("INSERT INTO users(id,email,password_hash,role,is_active,name) VALUES($1,$2,'synthetic-disabled-placeholder',$3,true,$4)",[id,id+'@invalid.example',role,name])
 }
 for(const [id,bal] of [[client,0],[payer,100],[other,40]])
  await owner.query("INSERT INTO wallets(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled) VALUES(gen_random_uuid(),$1,$2,0,true,true)",[id,bal])
 await owner.query("INSERT INTO enterprise_applications(id,client_id,file_number,requested_position,enterprise_name,public_slug,sector,business_plan,profit_model,participant_model,sustainability_plan,status) VALUES($1,$2,$3,'client','Synthetic enterprise',$4,'fixture','plan','model','participants','sustain','approved')",[enterprise,client,file,file.toLowerCase()])
 await owner.query("INSERT INTO client_business_stores(id,client_id,file_number,public_slug,name,enabled) VALUES($1,$2,$3,$4,'Synthetic Store',true)",[storeId,client,file,file.toLowerCase()])
 await owner.query("INSERT INTO client_store_items(id,store_id,name,price,currency,offer_type,enabled) VALUES($1,$2,'Synthetic product',10,'System Switch','product',true)",[item,storeId])
 await legion.ensureLegionEmploymentSchema(tag)
 const created=await legion.activateLegionEmployment(tag,{applicantUserId:worker,applicantRole:'agent',clientId:client,enterpriseApplicationId:enterprise,fileNumber:file,name:'Synthetic Worker',functionTitle:'Fictional worker'})
 assert.equal((await legion.getActiveLegionEmployment(tag,worker)).active,true)
 const order=(await app.query("INSERT INTO client_store_orders(store_id,item_id,customer_name,amount,currency,status,payment_status,legion_id,legion_sales_code,legion_attributed_at) VALUES($1,$2,'Synthetic Buyer',10,'System Switch','requested','awaiting_payment',$3,$4,now()) RETURNING id",[storeId,item,created.id,created.sales_code])).rows[0].id
 const blocked=await legion.releaseLegionEmployment(tag,{legionId:created.id,actorUserId:other,actorPosition:'worker',reason:'synthetic unauthorized'})
 assert.equal(blocked.status,403)
 const release=await legion.releaseLegionEmployment(tag,{legionId:created.id,actorUserId:worker,actorPosition:'worker',reason:'Synthetic voluntary ending'})
 assert.equal(release.success,true);assert.equal(release.pendingOrders,1);assert.equal(release.unpaidOrders,1)
 const replayRelease=await legion.releaseLegionEmployment(tag,{legionId:created.id,actorUserId:worker,actorPosition:'worker',reason:'Synthetic voluntary ending'})
 assert.equal(replayRelease.alreadyReleased,true);assert.equal((await legion.getActiveLegionEmployment(tag,worker)).active,false)
 const original=(await app.query('SELECT payment_status,status,legion_id FROM client_store_orders WHERE id=$1',[order])).rows[0];assert.equal(original.payment_status,'awaiting_payment');assert.equal(original.legion_id,created.id)
 assert.equal(Number((await app.query('SELECT COUNT(*) n FROM legion_employment_releases WHERE legion_id=$1',[created.id])).rows[0].n),1)
 await owner.query("INSERT INTO withdrawal_requests(id,user_id,amount_trx,wallet_address,status) VALUES($1,$2,95,'SYNTHETIC','pending')",[withdrawal,payer])
 const make=async fundingUserId=>door.settleCustomerDoorPayment({orderId:order,fundingUserId,source:'weave_wallet'})
 const reserved=await make(payer);assert.equal(reserved.status,409)
 await owner.query("UPDATE withdrawal_requests SET status='rejected' WHERE id=$1",[withdrawal])
 await owner.query("INSERT INTO wallets(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled) VALUES($1,$2,100,0,true,true)",[secondWallet,payer])
 const ambiguous=await make(payer);assert.equal(ambiguous.status,409)
 await owner.query("UPDATE wallets SET is_primary=false,balance_trx=0 WHERE id=$1",[secondWallet])
 const paid=await make(payer);assert.equal(paid.success,true);assert.equal(paid.amountFlameCoin,10);assert.equal(paid.clientBalanceAfter,10)
 const again=await make(payer);assert.equal(again.alreadyPaid,true);assert.equal(again.settlementId,paid.settlementId)
 const wrong=await make(other);assert.equal(wrong.status,409)
 const balance=async user=>Number((await app.query('SELECT balance_trx FROM wallets WHERE user_id=$1 AND is_primary=true',[user])).rows[0].balance_trx)
 assert.equal(await balance(payer),90);assert.equal(await balance(client),10);assert.equal(await balance(other),40)
 assert.equal(Number((await app.query("SELECT COUNT(*) n FROM ledger_entries WHERE metadata->>'orderId'=$1",[order])).rows[0].n),2)
 assert.equal(Number((await app.query("SELECT COUNT(*) n FROM weave_receipts WHERE source='customer_door_settlement' AND source_id=$1",[order])).rows[0].n),1)
 assert.equal(Number((await owner.query("SELECT COUNT(*) n FROM notifications WHERE user_id=$1 AND type='customer_door_payment'",[client])).rows[0].n),1)
 assert.equal((await app.query('SELECT payment_status FROM client_store_orders WHERE id=$1',[order])).rows[0].payment_status,'received')
 console.log('PASS: actual guarded Legion activation, unauthorized release denied, release replay and order handoff; actual Customer Door reserved-fund rejection, duplicate-primary rejection, synthetic conservation, same-owner replay, wrong-owner denial, two ledger entries, one receipt and one client notification. No real money or live account touched.')

}
;(async()=>{try{await bootstrap(); await withdrawal(); await operations()}finally{await app?.end();await owner?.end();try{if(createdSchema)await control.query('DROP SCHEMA '+schema+' CASCADE');if(createdRole)await control.query('DROP ROLE '+role)}finally{await control.end()}}})().catch(e=>{console.error(e);process.exitCode=1})
