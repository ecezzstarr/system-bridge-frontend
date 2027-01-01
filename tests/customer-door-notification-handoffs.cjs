const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const engine=process.env.WEAVE_DOOR_PGLITE_MODULE
const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
async function run(walletCurrency){
 let db,owner
 if(engine){const {PGlite}=require(engine);const memory=new PGlite();db={exec:s=>memory.exec(s),query:(...a)=>memory.query(...a),end:()=>memory.close()}}
 else {
   if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable WEAVE PostgreSQL required')
   const {Pool}=require('pg');owner=new Pool({connectionString:uri,max:1})
   await owner.query('CREATE DATABASE weave_door_notice_fixture').catch(e=>{if(e.code!=='42P04')throw e})
   const target=new URL(uri);target.pathname='/weave_door_notice_fixture'
   db=new Pool({connectionString:target.toString(),max:1})
 }
 try{
  await (db.exec?db.exec.bind(db):db.query.bind(db))(`
   DROP TABLE IF EXISTS withdrawal_requests,client_customer_door_settlements,notifications,weave_receipts,ledger_entries,wallets,client_store_orders,client_store_items,client_business_stores,users CASCADE;
   CREATE TABLE users(id uuid PRIMARY KEY, role text,is_active boolean);
   CREATE TABLE wallets(id uuid DEFAULT gen_random_uuid(),user_id uuid,is_primary boolean,balance_trx numeric,updated_at timestamptz);
   CREATE TABLE withdrawal_requests(id uuid DEFAULT gen_random_uuid(),user_id uuid,status text,amount_trx numeric);
   CREATE TABLE client_business_stores(id uuid PRIMARY KEY,client_id uuid,file_number text,customer_wallet_required boolean,public_slug text,enabled boolean,formation_status text,name text);
   CREATE TABLE client_store_items(id uuid PRIMARY KEY,store_id uuid,enabled boolean,price numeric,currency text,offer_type text);
   CREATE TABLE client_store_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),store_id uuid,item_id uuid,customer_name text,customer_contact text,customer_wallet text,payment_reference text,customer_note text,amount numeric,currency text,status text,payment_status text,legion_id uuid,legion_sales_code text,legion_attributed_at timestamptz,updated_at timestamptz);
   CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,link text);
   CREATE TABLE weave_receipts(receipt_number text,user_id uuid,kind text,source text,source_id uuid,amount numeric,currency text,status text,description text,metadata jsonb);
   CREATE TABLE ledger_entries(id uuid,user_id uuid,entry_type text,amount numeric,currency text,description text,balance_before numeric,balance_after numeric,metadata jsonb,created_at timestamptz);
  `)
  const uid=n=>'60000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const [seller,buyer,other,admin,store,item]=[1,2,3,4,5,6].map(uid)
  await db.query("INSERT INTO users VALUES($1,'client',true),($2,'agent',true),($3,'bridger',true),($4,'admin',true)",[seller,buyer,other,admin])
  await db.query('INSERT INTO wallets(user_id,is_primary,balance_trx) VALUES($1,true,10),($2,true,100),($3,true,2),($4,true,40)',[seller,buyer,other,admin])
  await db.query("INSERT INTO client_business_stores VALUES($1,$2,'TEST-DOOR',false,'test-door',true,'selling','Fixture Door')",[store,seller])
  await db.query("INSERT INTO client_store_items VALUES($1,$2,true,20,$3,'product')",[item,store,walletCurrency])
  const sql=async(strings,...values)=>(await db.query(strings.reduce((a,s,i)=>a+(i?'$'+i:'')+s,''),values)).rows
  const load=(path,deps)=>{
    const mod={exports:{}}
    const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9}}).outputText
    new Function('module','exports','require',compiled)(mod,mod.exports,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
    return mod.exports
  }
  const settlement=load('lib/customer-door-settlement.ts',{'@/lib/db':{getPool:()=>({query:(...a)=>db.query(...a),connect:async()=>db.connect?db.connect():({query:(...a)=>db.query(...a),release(){}})})},'@/lib/weave-receipts':{ensureWeaveReceiptSchema:async()=>{}}})
  const adminAlerts=[]
  const deps={'next/server':{NextResponse:{json:(body,opt)=>Response.json(body,opt),redirect:(url,status)=>Response.redirect(url,status)}},'@/lib/admin-order-notifications':{notifyAdminOrder:async e=>adminAlerts.push(e.event)},'@/lib/client-business-store':{ensureClientBusinessStoreSchema:async()=>{},getBusinessDb:()=>sql},'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/client-vault':{resolveClientToken:async t=>t==='owner'?seller:t==='other'?other:null},'@/lib/pro-regional-manager-activation':{getActiveProRegionalManager:async()=>null},'@/lib/enterprise-dream':{ensureEnterpriseDreamSchema:async()=>{}},'@/lib/legion-commerce':{ensureLegionCommerceSchema:async()=>{}},'@/lib/file-folder-module-runtime':{dispatchFileFolderOrderEvent:async()=>{}},'@/lib/customer-door-settlement':settlement,'@/lib/customer-door-service-preference':load('lib/customer-door-service-preference.ts',{}),'@/lib/auth-api':{getAuthUser:async request=>{const who=request.headers.get('authorization');return who?{id:who,role:'agent'}:null}}}
  const place=load('app/api/public/store/[slug]/orders/route.ts',deps).POST
  const pay=load('app/api/public/store/orders/[id]/pay/route.ts',deps).POST
  const status=load('app/api/client/business-store/orders/[id]/status/route.ts',deps).POST
  const makeOrder=async proof=>{
    const form=new FormData()
    Object.entries({item_id:item,customer_name:'PRIVATE CUSTOMER',customer_contact:'private_contact@invalid.example',payment_reference:proof||''}).forEach(([k,v])=>form.set(k,v))
    const r=await place(new Request('https://example.test/api/public/store/test-door/orders',{method:'POST',body:form}),{params:Promise.resolve({slug:'test-door'})})
    assert.equal(r.status,303);return new URL(r.headers.get('location')).searchParams.get('order')
  }
  const payOrder=(id,who)=>pay(new Request('https://example.test',{method:'POST',headers:who?{authorization:who}:{}}),{params:Promise.resolve({id})})
  const change=(id,token,action)=>{
    const request=new Request('https://example.test/api/client/business-store/orders/'+id,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:JSON.stringify({action})})
    request.nextUrl=new URL(request.url);return status(request,{params:Promise.resolve({id})})
  }
  const id=await makeOrder()
  assert.equal((await payOrder(id,null)).status,401)
  assert.equal((await change(id,null,'fulfilled')).status,403)
  assert.equal((await change(id,'other','fulfilled')).status,404)
  assert.equal((await change(id,'owner','fulfilled')).status,409)
  assert.equal((await payOrder(id,other)).status,409,'Unfunded buyer cannot settle')
  assert.equal((await payOrder(id,seller)).status,403,'Store owner cannot create earnings from own purchase')
  const paid=await payOrder(id,buyer);assert.equal(paid.status,200);const receipt=(await paid.json()).receiptNumber;assert(receipt)
  assert.equal((await (await payOrder(id,buyer)).json()).receiptNumber,receipt)
  const alien=await payOrder(id,other);assert.equal(alien.status,409);assert(!JSON.stringify(await alien.json()).includes(receipt))
  assert.equal((await change(id,'owner','cancelled')).status,409,'Settled orders cannot be cancelled')
  assert.equal((await change(id,'owner','fulfilled')).status,200)
  assert.equal((await (await change(id,'owner','fulfilled')).json()).alreadyRecorded,true)
  const external=await makeOrder('fixture-payment-proof')
  assert.equal((await change(external,'owner','payment_received')).status,200)
  assert.equal((await change(external,'owner','fulfilled')).status,409,'Proof is not settlement')
  assert.equal((await settlement.settleCustomerDoorPayment({orderId:external,fundingUserId:admin,source:'admin_verified_external',adminId:admin,verifiedReference:'fixture-payment-proof',creditedFlameCoin:15,confirmation:'funds_received_by_weave'})).success,true)
  assert.equal((await change(external,'owner','fulfilled')).status,200)
  const counts=(await db.query('SELECT user_id,type,count(*)::int AS n FROM notifications GROUP BY user_id,type ORDER BY user_id,type')).rows
  assert.deepEqual(counts,[{user_id:seller,type:'customer_door_order',n:2},{user_id:seller,type:'customer_door_payment',n:2},{user_id:buyer,type:'customer_door_fulfilled',n:1}])
  const {rows:money}=await db.query('SELECT user_id,balance_trx::int AS amount FROM wallets ORDER BY user_id')
  assert.deepEqual(money.map(r=>r.amount),[45,80,2,25],'Transfers conserve funded balances across both payment rails')
  assert.deepEqual(adminAlerts,['placed','paid','fulfilled','placed','payment_submitted','fulfilled'],'Existing Admin route alerts remain')
  const newPayload=JSON.stringify((await db.query("SELECT * FROM notifications WHERE type IN ('customer_door_order','customer_door_fulfilled')")).rows)
  assert(!/PRIVATE CUSTOMER|private_contact|fixture-payment-proof/.test(newPayload))
  // A real service request records the customer's preferences only; no payment, available slot or booking is confirmed.
  const service=uid(7)
  await db.query("INSERT INTO client_store_items VALUES($1,$2,true,30,'FC','service')",[service,store])
  const serviceForm=new FormData()
  Object.entries({item_id:service,customer_name:'Synthetic booking',customer_contact:'booking@example.test',service_preferred_date:'2027-01-15',service_preferred_time:'14:00',service_time_zone:'WAT',customer_note:'Studio request'}).forEach(([k,v])=>serviceForm.set(k,v))
  const serviceResponse=await place(new Request('https://example.test/api/public/store/test-door/orders',{method:'POST',body:serviceForm}),{params:Promise.resolve({slug:'test-door'})})
  assert.equal(serviceResponse.status,303)
  const serviceId=new URL(serviceResponse.headers.get('location')).searchParams.get('order')
  const [booking]=(await db.query('SELECT status,payment_status,customer_note FROM client_store_orders WHERE id=$1',[serviceId])).rows
  assert.equal(booking.status,'requested');assert.equal(booking.payment_status,'awaiting_payment')
  assert.match(booking.customer_note,/requested, not confirmed.*2027-01-15 14:00 \(WAT\)/)
  serviceForm.set('service_preferred_date','2027-02-30')
  assert.equal((await place(new Request('https://example.test/api/public/store/test-door/orders',{method:'POST',body:serviceForm}),{params:Promise.resolve({slug:'test-door'})})).status,400)
  assert.equal((await db.query("SELECT COUNT(*)::int n FROM client_store_orders WHERE item_id=$1",[service])).rows[0].n,1)
  // Both UI and server must accept the same exact internal TRX denominations.
  // External currency offers and crypto enquiries remain outside the wallet rail.
  const gateUI=fs.readFileSync('components/public/customer-door-checkout.tsx','utf8')
  const gateLedger=fs.readFileSync('lib/customer-door-settlement.ts','utf8')
  const allowed=["TRX","FLAME COIN","SYSTEM SWITCH","FLAME_COIN","FC"]
  assert.ok(gateUI.includes("['TRX','FLAME COIN','SYSTEM SWITCH','FLAME_COIN','FC'].includes(currency.toUpperCase())"))
  assert.ok(gateLedger.includes("!['TRX','FLAME COIN','SYSTEM SWITCH','FLAME_COIN','FC'].includes(currency)"))
  for(const currency of ['USD','USDT','NGN']){
    assert.ok(!allowed.includes(currency))
    await db.query('UPDATE client_store_items SET currency=$1 WHERE id=$2',[currency,item])
    assert.equal((await payOrder(await makeOrder(),buyer)).status,409)
  }
  await db.query("UPDATE client_store_items SET currency='TRX',offer_type='crypto' WHERE id=$1",[item])
  assert.equal((await payOrder(await makeOrder(),buyer)).status,409,'TRX crypto enquiry is not an internal trade')
  await db.query("UPDATE client_store_items SET currency='TRX',offer_type='product' WHERE id=$1",[item])
  await db.query("INSERT INTO withdrawal_requests(user_id,status,amount_trx) VALUES($1,'pending',79)",[buyer])
  assert.equal((await payOrder(await makeOrder(),buyer)).status,409,'Reserved wallet funds remain protected')
  assert.deepEqual((await db.query('SELECT balance_trx::int AS amount FROM wallets ORDER BY user_id')).rows.map(r=>r.amount),[45,80,2,25])
  console.log(walletCurrency+' Customer Door routes: actual balanced transfer, legacy/replay privacy, external currency and crypto denial, reserved funds, and unchanged Admin handoffs passed')
 }finally{await db.end();if(owner)await owner.end()}
}
run('TRX').then(()=>run('FC')).catch(error=>{console.error(error);process.exitCode=1})
