const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto')
const root=path.join(__dirname,'..')
const ts=require(root+'/node_modules/typescript'),load=require(root+'/tests/helpers/load-ts-module.cjs')
const source=ts.transpileModule(fs.readFileSync(path.join(root,'lib/file-folder-equipment-purchase.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
;(async()=>{
 const pgModule=process.env.WEAVE_DOOR_PGLITE_MODULE
 let db,realPool,admin
 if(pgModule){const {PGlite}=require(pgModule);db=new PGlite()}
 else{
  const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!uri||new URL(uri).pathname!=='/weave_switch_test'||new URL(uri).hostname!=='127.0.0.1')throw Error('Disposable loopback PostgreSQL required')
  const {Pool}=require('pg')
  admin=new Pool({connectionString:uri,max:1})
  await admin.query('CREATE DATABASE weave_equipment_atomic_fixture')
  const url=new URL(uri);url.pathname='/weave_equipment_atomic_fixture'
  realPool=new Pool({connectionString:url.toString(),max:5})
  const client=await realPool.connect()
  db={exec:q=>client.query(q),query:(q,p)=>client.query(q,p),close:async()=>{client.release();await realPool.end();await admin.end()}}
 }
 try{
 await db.exec(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN CREATE ROLE weave_app; END IF; END $$; REVOKE CREATE ON SCHEMA public FROM PUBLIC;
 CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
 CREATE TABLE client_file_folders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,file_number text,status text);
 CREATE TABLE wallets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,is_primary boolean,balance_trx numeric(30,8),updated_at timestamptz);
 CREATE TABLE withdrawal_requests(user_id uuid,amount_trx numeric(30,8),status text);
 CREATE TABLE weave_pro_regional_manager_activations(user_id uuid PRIMARY KEY,file_number text,source_role text,status text,signed_at timestamptz,payment_verified_at timestamptz,verified_amount_usdt numeric);
 CREATE TABLE weave_pro_regional_manager_applications(user_id uuid PRIMARY KEY,source_role text,status text);
 CREATE TABLE weave_file_folder_items(item_key text PRIMARY KEY,name text,category text,build_effect text,price_flame_coin numeric(30,8),published boolean);
 CREATE TABLE client_file_folder_inventory(client_id uuid,file_number text,item_key text,quantity int,updated_at timestamptz,UNIQUE(client_id,item_key));
 CREATE TABLE client_file_folder_item_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,file_number text,item_key text,quantity int,unit_price_flame_coin numeric(30,8),total_price_flame_coin numeric(30,8),wallet_balance_after numeric(30,8),status text,created_at timestamptz DEFAULT NOW());
 CREATE TABLE weave_flame_usage_accounts(user_id uuid PRIMARY KEY,units bigint CHECK(units>=0),updated_at timestamptz);
 CREATE TABLE weave_flame_usage_movements(id uuid PRIMARY KEY,user_id uuid,kind text,units integer,status text,completed_at timestamptz);
 CREATE TABLE weave_receipts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),receipt_number text UNIQUE,user_id uuid,kind text,source text,source_id text,amount numeric(30,8),currency text,status text,description text,metadata jsonb);
 INSERT INTO users VALUES ('${id(1)}','client',true),('${id(2)}','client',true),('${id(20)}','agent',true);
 INSERT INTO client_file_folders(client_id,file_number,status) VALUES ('${id(1)}','FF-A','active'),('${id(2)}','FF-OTHER','active'),('${id(20)}','FF-PRO','active');
 INSERT INTO wallets(user_id,is_primary,balance_trx) VALUES ('${id(1)}',true,100),('${id(2)}',true,200),('${id(20)}',true,50);
 INSERT INTO weave_flame_usage_accounts VALUES ('${id(1)}',20,NOW()),('${id(2)}',20,NOW()),('${id(20)}',10,NOW());
 INSERT INTO weave_pro_regional_manager_applications VALUES ('${id(20)}','agent','approved_pending_verification');
 INSERT INTO weave_pro_regional_manager_activations VALUES ('${id(20)}','FF-PRO','agent','pending_forensics',NOW(),NULL,0);
 INSERT INTO withdrawal_requests VALUES ('${id(1)}',95,'pending');
 INSERT INTO weave_file_folder_items VALUES ('part','Fixture equipment','accessible_part','component',10,true),('door','Included','door_part','component',0,true);
 GRANT USAGE ON SCHEMA public TO weave_app;
 GRANT SELECT ON users,client_file_folders,withdrawal_requests,weave_file_folder_items,weave_pro_regional_manager_activations,weave_pro_regional_manager_applications TO weave_app;
 GRANT SELECT,UPDATE ON wallets,weave_flame_usage_accounts TO weave_app;
 GRANT SELECT,INSERT ON weave_flame_usage_movements TO weave_app;
 GRANT SELECT,INSERT,UPDATE ON client_file_folder_inventory TO weave_app;
 GRANT SELECT,INSERT ON client_file_folder_item_orders,weave_receipts TO weave_app;
 `)
 // Mirror the observed Windows topology, without copying any real records.
 await db.exec(`CREATE SCHEMA weave_runtime AUTHORIZATION weave_app;
 CREATE TABLE weave_runtime.client_file_folder_item_orders (LIKE public.client_file_folder_item_orders INCLUDING ALL);
 ALTER TABLE weave_runtime.client_file_folder_item_orders OWNER TO weave_app;
 SET search_path=weave_runtime,public;
 INSERT INTO public.client_file_folder_item_orders(id,client_id,file_number,item_key,quantity,unit_price_flame_coin,total_price_flame_coin,wallet_balance_after,status) VALUES ('${id(41)}','${id(1)}','FF-A','legacy-public-fixture',1,2,2,98,'completed')`)
 const migration=fs.readFileSync(path.join(root,'db/migrations/20261227_file_folder_atomic_equipment_purchase.sql'),'utf8')
 await assert.rejects(()=>db.exec(migration),/Legacy equipment orders require reconciliation/)
 await db.exec('ROLLBACK')
 await db.query('DELETE FROM public.client_file_folder_item_orders WHERE id=$1',[id(41)]) // synthetic fixture only
 await db.exec(`INSERT INTO client_file_folder_item_orders(id,client_id,file_number,item_key,quantity,unit_price_flame_coin,total_price_flame_coin,wallet_balance_after,status) VALUES ('${id(40)}','${id(1)}','FF-A','legacy',5,2,10,90,'completed')`)
 await db.exec(migration)
 assert.equal((await db.query("SELECT count(*)::int AS count FROM information_schema.columns WHERE table_schema='public' AND table_name='client_file_folder_item_orders' AND column_name IN ('purchase_request_id','flame_usage_movement_id')")).rows[0].count,0)
 const old=(await db.query("SELECT * FROM client_file_folder_item_orders WHERE id=$1",[id(40)])).rows[0]
 assert.equal(old.quantity,5);assert.equal(Number(old.total_price_flame_coin),10);assert.equal(old.purchase_request_id,null);assert.equal(old.flame_usage_movement_id,null)
 await db.query('DELETE FROM client_file_folder_item_orders WHERE id=$1',[id(40)]) // synthetic fixture only

 await db.exec('SET ROLE weave_app')
 const snapshot=async()=> (await db.query(`SELECT (SELECT balance_trx FROM wallets WHERE user_id='${id(1)}')::text balance,
     (SELECT count(*)::int FROM client_file_folder_item_orders) AS orders,(SELECT count(*)::int FROM weave_receipts) AS receipts,
     (SELECT COALESCE(sum(quantity),0)::int FROM client_file_folder_inventory) AS stock,
     (SELECT units::int FROM weave_flame_usage_accounts WHERE user_id='${id(1)}') AS units, (SELECT count(*)::int FROM weave_flame_usage_movements WHERE status='used') AS movements`)).rows[0]
 const check=async(balance,count)=>{const s=await snapshot();assert.equal(Number(s.balance),balance);assert.equal(s.orders,count);assert.equal(s.receipts,count);assert.equal(s.stock,count);assert.equal(s.units,20-count*2);assert.equal(s.movements,count)}
 const owner=async(q)=>{await db.exec('RESET ROLE');await db.exec(q);await db.exec('SET ROLE weave_app')}
 const query=(q,p)=>{assert.doesNotMatch(q,/^\s*(CREATE|ALTER|DROP|GRANT|REVOKE)/i);return db.query(q,p)}
 const pool={query,connect:async()=>{
  if(!realPool)return {query,release(){}}
  const client=await realPool.connect()
  await client.query('SET ROLE weave_app');await client.query('SET search_path=weave_runtime,public')
  return {query:(q,p)=>client.query(q,p),release(){client.release(true)}}
 }}
 const lib={};vm.runInNewContext(source,{exports:lib,require:n=>n==='@/lib/db'?{getPool:()=>pool}:n==='@/lib/file-folder-equipment'?load('lib/file-folder-equipment.ts'):n==='@/lib/flame-usage-policy'?load('lib/flame-usage-policy.ts'):n==='node:crypto'?crypto:assert.fail(n)})
 const base={clientId:id(1),fileNumber:'FF-A',itemKey:'part',quantity:1,quotedPrice:'10.00000000',requestId:id(6)}
 let r=await lib.purchaseFileFolderEquipment(base);assert.equal(r.ok,false);assert.match(r.error,/unreserved/);await check(100,0)
 await owner(`UPDATE withdrawal_requests SET status='rejected' WHERE user_id='${id(1)}'`)
 await owner("UPDATE weave_flame_usage_accounts SET units=0 WHERE user_id='"+id(1)+"'")
 r=await lib.purchaseFileFolderEquipment(base);assert.equal(r.status,402)
 assert.equal(Number((await snapshot()).balance),100);assert.equal((await snapshot()).orders,0);assert.equal((await snapshot()).movements,0)
 await owner("UPDATE weave_flame_usage_accounts SET units=20 WHERE user_id='"+id(1)+"'")
 await owner("ALTER TABLE weave_receipts ADD CONSTRAINT synthetic_receipt_failure CHECK (false)")
 r=await lib.purchaseFileFolderEquipment(base);assert.equal(r.ok,false);assert.equal(r.status,503);await check(100,0)
 await owner("ALTER TABLE weave_receipts DROP CONSTRAINT synthetic_receipt_failure")
 r=await lib.purchaseFileFolderEquipment(base);assert.equal(r.ok,true);assert.equal(r.replayed,false);await check(90,1)
 const previous=r
 const receiptCurrency=async receiptNumber=>(await db.query('SELECT currency FROM weave_receipts WHERE receipt_number=$1',[receiptNumber])).rows[0].currency
 assert.equal(await receiptCurrency(previous.receiptNumber),'TRX','New equipment receipts must match the TRX wallet denomination')
 // Recreate a historical label on the first synthetic fixture only. Both
 // verification and exact same-ID retries must work without changing it.
 await owner("UPDATE weave_receipts SET currency='Flame Coin' WHERE receipt_number='"+previous.receiptNumber+"'")
 const found=await lib.readFileFolderPurchase({clientId:id(1),fileNumber:'FF-A',requestId:id(6)});assert.equal(found.state,'committed');assert.equal(found.receiptNumber,previous.receiptNumber)
 assert.equal((await lib.readFileFolderPurchase({clientId:id(2),fileNumber:'FF-OTHER',requestId:id(6)})).state,'not_confirmed')
 // Simulate response lost: same original ID must recover committed record.
 r=await lib.purchaseFileFolderEquipment({...base,quotedPrice:'10'});assert.equal(r.ok,true);assert.equal(r.replayed,true);assert.equal(r.orderId,previous.orderId);assert.equal(r.receiptNumber,previous.receiptNumber);await check(90,1)
 assert.equal(await receiptCurrency(previous.receiptNumber),'Flame Coin','Replay must not rewrite the historical receipt label')
 for(const change of [{quantity:2},{quotedPrice:'11'},{itemKey:'door'},{fileNumber:'FF-OTHER'},{quantity:1.2},{quantity:0},{quantity:26},{quotedPrice:'1e1'},{clientId:id(2)}]){
  assert.equal((await lib.purchaseFileFolderEquipment({...base,...change})).ok,false,JSON.stringify(change));await check(90,1)
 }
 await owner("UPDATE weave_file_folder_items SET price_flame_coin=12 WHERE item_key='part'")
 assert.equal((await lib.purchaseFileFolderEquipment(base)).replayed,true)
 assert.equal((await lib.purchaseFileFolderEquipment({...base,requestId:id(7)})).ok,false);await check(90,1)
 const second=await lib.purchaseFileFolderEquipment({...base,requestId:id(7),quotedPrice:'12'});assert.equal(second.ok,true);await check(78,2)
 assert.equal(await receiptCurrency(second.receiptNumber),'TRX')
 assert.equal(await receiptCurrency(previous.receiptNumber),'Flame Coin')
 const ui=fs.readFileSync(path.join(root,'components/system-switch/file-folder-open-world.tsx'),'utf8')
 assert.ok(ui.includes('publicDoorThresholdFlameCoin || 0).toLocaleString()} TRX'))
 assert.ok(!ui.includes('publicDoorThresholdFlameCoin || 0).toLocaleString()} FC'))
 assert.equal((await lib.purchaseFileFolderEquipment({...base,requestId:id(8),itemKey:'door',quotedPrice:'0'})).ok,false);await check(78,2)
 if(realPool){
  const same={...base,requestId:id(30),quotedPrice:'12'}
  const concurrent=await Promise.all([lib.purchaseFileFolderEquipment(same),lib.purchaseFileFolderEquipment(same)])
  assert.ok(concurrent.every(x=>x.ok));assert.equal(concurrent.filter(x=>!x.replayed).length,1);assert.equal(concurrent[0].receiptNumber,concurrent[1].receiptNumber)
  await check(66,3);console.log('Concurrent PostgreSQL sessions: exactly one debit and used movement for duplicate request.')
 }
 await owner(`INSERT INTO wallets(user_id,is_primary,balance_trx) VALUES ('${id(1)}',true,100)`)
 assert.equal((await lib.purchaseFileFolderEquipment({...base,requestId:id(9),quotedPrice:'12'})).ok,false)
 const pro={clientId:id(20),fileNumber:'FF-PRO',itemKey:'part',quantity:1,quotedPrice:'12',requestId:id(31),ownerRole:'agent'}
 assert.equal((await lib.purchaseFileFolderEquipment(pro)).status,403)
 await owner(`UPDATE weave_pro_regional_manager_activations SET status='active',payment_verified_at=NOW(),verified_amount_usdt=680 WHERE user_id='${id(20)}'`)
 const approved=await lib.purchaseFileFolderEquipment(pro);assert.equal(approved.ok,true)
 const proReplay=await lib.purchaseFileFolderEquipment(pro);assert.equal(proReplay.replayed,true);assert.equal(proReplay.receiptNumber,approved.receiptNumber)
 assert.equal(Number((await db.query('SELECT balance_trx FROM wallets WHERE user_id=$1',[id(20)])).rows[0].balance_trx),38)
 assert.equal(Number((await db.query('SELECT units FROM weave_flame_usage_accounts WHERE user_id=$1',[id(20)])).rows[0].units),8)
 console.log('Legacy purchase preserved; pending Pro denied, activated Pro purchase/replay scoped to its own account.')
 console.log('PASS: 95 reserved prevents 10 spend; database receipt failure rolls back all; lost-response replay exactly once; 9 altered/foreign requests denied; repriced item requires new review; included and duplicate-primary rejected. Same atomic transaction consumes exactly 2 existing Flame units once; insufficient allowance and failed receipt fully roll back wallet and quota. No runtime DDL, no real funds.')
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
