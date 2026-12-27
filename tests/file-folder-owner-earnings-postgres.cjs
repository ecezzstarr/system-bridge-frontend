const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const root=path.join(__dirname,'..')
const ts=require(root+'/node_modules/typescript')
const source=ts.transpileModule(fs.readFileSync(path.join(root,'lib/client-owner-earnings.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
;(async()=>{
 const pgModule=process.env.WEAVE_DOOR_PGLITE_MODULE
 let db
 if(pgModule){const {PGlite}=require(pgModule);db=new PGlite()}
 else{
  const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!uri||new URL(uri).pathname!=='/weave_switch_test'||new URL(uri).hostname!=='127.0.0.1')throw Error('Disposable loopback PostgreSQL required')
  const {Pool}=require('pg'),admin=new Pool({connectionString:uri,max:1})
  await admin.query('CREATE DATABASE weave_owner_earnings_fixture')
  const url=new URL(uri);url.pathname='/weave_owner_earnings_fixture'
  const pool=new Pool({connectionString:url.toString(),max:1}),connection=await pool.connect()
  db={exec:q=>connection.query(q),query:(q,p)=>connection.query(q,p),close:async()=>{connection.release();await pool.end();await admin.end()}}
 }
 try{
  await db.exec(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='fixture_app') THEN CREATE ROLE fixture_app; END IF; END $$;
   REVOKE CREATE ON SCHEMA public FROM PUBLIC;
   CREATE TABLE users(id uuid PRIMARY KEY);
   CREATE TABLE client_business_stores(id uuid PRIMARY KEY,client_id uuid,file_number text);
   CREATE TABLE client_store_orders(id uuid PRIMARY KEY,store_id uuid,status text,payment_status text,currency text,amount numeric,item_id uuid,legion_id uuid,legion_sales_code text);
   CREATE TABLE client_built_systems(id uuid PRIMARY KEY,client_id uuid,file_number text,title text);
   CREATE TABLE client_store_items(id uuid PRIMARY KEY,name text,offer_type text);
   CREATE TABLE enterprise_legions(id uuid PRIMARY KEY,name text);
   CREATE TABLE client_customer_door_settlements(id uuid PRIMARY KEY,order_id uuid,store_id uuid,client_id uuid,credited_flame_coin numeric,payment_source text,receipt_number text,created_at timestamptz);
   INSERT INTO users VALUES ('${id(1)}'),('${id(10)}');
   INSERT INTO client_business_stores VALUES ('${id(2)}','${id(1)}','FF-A'),('${id(8)}','${id(1)}','FF-B'),('${id(12)}','${id(10)}','FF-OTHER');
   INSERT INTO client_store_orders(id,store_id,status,payment_status,currency,amount) VALUES
     ('${id(3)}','${id(2)}','fulfilled','received','USD',50),
     ('${id(4)}','${id(2)}','pending','pending','USD',500),
     ('${id(11)}','${id(12)}','fulfilled','received','USD',1000);
   INSERT INTO client_built_systems VALUES ('${id(5)}','${id(1)}','FF-A','Fixture'),('${id(7)}','${id(1)}','FF-A','Fixture 2'),('${id(13)}','${id(10)}','FF-OTHER','Other');
   INSERT INTO client_customer_door_settlements VALUES ('${id(21)}','${id(3)}','${id(2)}','${id(1)}',100,'wallet','fixture',now()),('${id(22)}','${id(11)}','${id(12)}','${id(10)}',700,'wallet','other',now());
  `)
  await db.exec(fs.readFileSync(root+'/db/migrations/20261107_client_file_folder_owner_earnings.sql','utf8'))
  await db.exec(`GRANT SELECT ON users,client_business_stores,client_store_orders,client_store_items,enterprise_legions,client_customer_door_settlements,client_built_systems TO fixture_app;
     GRANT SELECT,INSERT ON client_file_folder_operating_costs TO fixture_app;
     GRANT USAGE ON SCHEMA public TO fixture_app; SET ROLE fixture_app;`)
  assert.equal((await db.query("SELECT has_schema_privilege(current_user,'public','CREATE') AS allowed")).rows[0].allowed,false)
  const query=(q,p)=>{assert.doesNotMatch(q,/^\s*(CREATE|ALTER|DROP|GRANT|REVOKE)/i);return db.query(q,p)}
  const pool={query,connect:async()=>({query,release(){}})}
  const lib={};vm.runInNewContext(source,{exports:lib,require:n=>{assert.equal(n,'@/lib/db');return {getPool:()=>pool}}})
  await lib.ensureOwnerEarningsSchema()
  const base={clientId:id(1),fileNumber:'FF-A',storeId:id(2),category:'production',amount:12,currency:'USD',description:'Material supplies',requestId:id(6),orderId:id(3),systemId:id(5),evidenceReference:'first-receipt'}
  const first=await lib.recordOwnerCost(base),replay=await lib.recordOwnerCost({...base,description:' Material supplies ',evidenceReference:' first-receipt '})
  assert.equal(first.ok,true);assert.equal(replay.ok,true);assert.equal(first.cost.id,replay.cost.id)
  for(const changed of [{orderId:id(4)},{systemId:id(7)},{evidenceReference:'changed'},{orderId:undefined},{systemId:undefined},{evidenceReference:undefined},{amount:13},{currency:'NGN'},{description:'other material'},{fileNumber:'FF-B',storeId:id(8),orderId:undefined,systemId:undefined},{storeId:id(12),fileNumber:'FF-OTHER',orderId:id(11),systemId:id(13)}]){
    assert.equal((await lib.recordOwnerCost({...base,...changed})).ok,false,JSON.stringify(changed))
  }
  assert.equal((await db.query('SELECT count(*)::int AS count FROM client_file_folder_operating_costs')).rows[0].count,1)
  const summary=await lib.getOwnerEarnings(id(1),'FF-A',id(2))
  assert.equal(summary.summary.verifiedReceiptsFlameCoin,100);assert.equal(summary.summary.verifiedSalesCount,1);assert.equal(summary.summary.totalOrders,2);assert.equal(summary.summary.awaitingPayment,1);assert.equal(summary.summary.fulfilledOrders,1)
  assert.equal(summary.summary.provisionalRemainderFlameCoin,100);assert.equal(summary.costTotals.length,1);assert.equal(summary.costTotals[0].currency,'USD');assert.equal(Number(summary.costTotals[0].amount),12)
  assert.equal(summary.revenue.length,1);assert.equal(summary.costs.length,1)
  await assert.rejects(()=>lib.getOwnerEarnings(id(1),'FF-A',id(12)),/Not your File Folder/)
  const other=await lib.getOwnerEarnings(id(10),'FF-OTHER',id(12));assert.equal(other.summary.verifiedReceiptsFlameCoin,700);assert.equal(other.costs.length,0)
  assert.equal(lib.validOwnerCost({...base,currency:'TRX'}),true)
  const native={...base,requestId:id(31),currency:'TRX',amount:5}
  const newNative=await lib.recordOwnerCost(native)
  assert.equal(newNative.ok,true);assert.equal(newNative.cost.currency,'FLAME COIN')
  const legacyRetry=await lib.recordOwnerCost({...native,currency:'FLAME COIN'})
  assert.equal(legacyRetry.ok,true);assert.equal(legacyRetry.cost.id,newNative.cost.id)
  const nativeReport=await lib.getOwnerEarnings(id(1),'FF-A',id(2))
  assert.equal(nativeReport.summary.reportedCostFlameCoin,5)
  assert.equal(nativeReport.summary.provisionalRemainderFlameCoin,95)
  assert.equal(nativeReport.costTotals.find(c=>c.currency==='FLAME COIN').entries,1)
  const alpha='abcdefab-1111-4111-8111-abcdefabcdef'
  const upper=await lib.recordOwnerCost({...base,requestId:alpha.toUpperCase()})
  const lower=await lib.recordOwnerCost({...base,requestId:alpha})
  assert.equal(upper.ok,true);assert.equal(lower.ok,true);assert.equal(upper.cost.id,lower.cost.id)
  // Preserve legacy uppercase request keys, do not migrate existing rows.
  const historical='abcdefab-2222-4222-8222-abcdefabcdef'
  await db.query("INSERT INTO client_file_folder_operating_costs(client_id,file_number,store_id,category,amount,currency,description,order_id,system_id,client_request_id,evidence_reference,recorded_by) VALUES($1::uuid,'FF-A',$2::uuid,'production',12,'USD','Material supplies',$3::uuid,$4::uuid,$5,'first-receipt',$1::uuid)",[id(1),id(2),id(3),id(5),historical.toUpperCase()])
  const old=await lib.recordOwnerCost({...base,requestId:historical});assert.equal(old.ok,true);assert.equal(old.cost.client_request_id,historical.toUpperCase())
  assert.equal((await db.query('SELECT count(*)::int AS count FROM client_file_folder_operating_costs WHERE lower(client_request_id)=$1',[historical])).rows[0].count,1)
  // Actual route, mocked auth adapter + production ledger and real SQL.
  await db.exec('RESET ROLE')
  await db.exec(`ALTER TABLE users ADD COLUMN role text DEFAULT 'client'; ALTER TABLE users ADD COLUMN is_active boolean DEFAULT true; ALTER TABLE users ADD COLUMN file_number text; UPDATE users SET file_number='FF-A' WHERE id='${id(1)}'; UPDATE users SET file_number='FF-OTHER' WHERE id='${id(10)}'; CREATE TABLE client_file_folders(id uuid DEFAULT gen_random_uuid(),client_id uuid,file_number text,status text); INSERT INTO client_file_folders(client_id,file_number,status) VALUES ('${id(1)}','FF-A','active'),('${id(10)}','FF-OTHER','active'); GRANT SELECT ON client_file_folders TO fixture_app; SET ROLE fixture_app;`)
  const sql=async(strings,...values)=>(await query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),values)).rows
  const no=async()=>{}
  const deps={
    'next/server':{NextResponse:{json:(body,op={})=>({body,status:op.status||200,headers:op.headers})}},
    '@/lib/client-file-folder':{getFileFolderDb:()=>sql,ensureClientFileFolderSchema:no},
    '@/lib/client-vault':{resolveClientToken:async token=>token==='owner'?id(1):token==='other'?id(10):null},
    '@/lib/pro-regional-manager-activation':{getActiveProRegionalManager:async()=>null},
    '@/lib/client-business-store':{ensureClientBusinessStoreSchema:no},
    '@/lib/enterprise-dream':{ensureEnterpriseDreamSchema:no},
    '@/lib/legion-commerce':{ensureLegionCommerceSchema:no},
    '@/lib/client-file-folder-world':{ensureFileFolderWorldSchema:no},
    '@/lib/customer-door-settlement':{ensureCustomerDoorSettlementSchema:no},
    '@/lib/client-owner-earnings':lib
  }
  const src=ts.transpileModule(fs.readFileSync(path.join(root,'app/api/client/business-store/earnings/route.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText
  const route={};vm.runInNewContext(src,{exports:route,require:n=>{assert.ok(deps[n],n);return deps[n]},console})
  const req=(token,body,pro=false)=>({nextUrl:{pathname:pro?'/api/pro-regional-manager/business-store/earnings':'/api/client/business-store/earnings'},headers:{get:()=>token?'Bearer '+token:null},json:async()=>body})
  assert.equal((await route.GET(req(null))).status,401)
  assert.equal((await route.GET(req('owner',null,true))).status,403)
  const result=await route.GET(req('owner'))
  assert.equal(result.status,200);assert.equal(result.headers['Cache-Control'],'private, no-store')
  assert.equal(result.body.summary.verifiedReceiptsFlameCoin,100)
  assert.equal((await route.GET(req('other'))).body.summary.verifiedReceiptsFlameCoin,700)
  const payload={category:'equipment',currency:'TRX',amount:7,description:'Synthetic equipment obligation',requestId:id(33),orderId:id(3)}
  assert.equal((await route.POST(req('other',payload))).status,403)
  const posted=await route.POST(req('owner',payload));assert.equal(posted.status,200)
  assert.equal((await route.POST(req('owner',payload))).body.cost.id,posted.body.cost.id)
  assert.equal((await route.POST(req('owner',{...payload,orderId:id(4)}))).status,403)
  console.log('PASS actual owner earnings route: authenticated read, denied anonymous/Pro/foreign order, exact replay and native TRX alias; no runtime owner DDL.')
  console.log('PASS: restricted owner-managed schema, no runtime DDL; exact normalized retry retained one record; 11 altered/foreign replays refused; real settled receipt distinct from pending order, USD cost separate, owner-only evidence; native TRX label accepted without changing the legacy accounting code.')
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
