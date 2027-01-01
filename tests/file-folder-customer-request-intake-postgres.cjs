const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const memoryModule=process.env.WEAVE_DOOR_PGLITE_MODULE
const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const uid=n=>'71000000-0000-4000-8000-'+String(n).padStart(12,'0')
function load(path,deps={}){
 const mod={exports:{}}
 const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9}}).outputText
 new Function('module','exports','require',compiled)(mod,mod.exports,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
 return mod.exports
}
async function run(){
 let db,owner,connect
 if(memoryModule){
  const {PGlite}=require(memoryModule),memory=new PGlite()
  db={exec:s=>memory.exec(s),query:(...a)=>memory.query(...a),end:()=>memory.close()}
  connect=async()=>({query:db.query,release(){}})
 }else{
  if(!uri||new URL(uri).pathname!=='/weave_switch_test'||new URL(uri).hostname!=='127.0.0.1')throw Error('Disposable loopback PostgreSQL required')
  const {Pool}=require('pg')
  owner=new Pool({connectionString:uri,max:1})
  await owner.query('CREATE DATABASE weave_request_intake_fixture').catch(e=>{if(e.code!=='42P04')throw e})
  const target=new URL(uri);target.pathname='/weave_request_intake_fixture'
  db=new Pool({connectionString:target.toString(),max:4});connect=()=>db.connect()
 }
 try{
  const exec=(s)=>db.exec?db.exec(s):db.query(s)
  await exec(`
    DROP TABLE IF EXISTS client_built_system_entries,client_file_folder_module_inbox,client_file_folder_system_connections,client_store_orders,client_business_stores,client_built_systems,client_file_folders,users CASCADE;
    CREATE TABLE users(id uuid PRIMARY KEY, role text, is_active boolean);
    CREATE TABLE client_file_folders(client_id uuid,file_number text,status text);
    CREATE TABLE client_built_systems(id uuid PRIMARY KEY,client_id uuid,file_number text,system_type text,status text);
    CREATE TABLE client_built_system_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),system_id uuid,client_id uuid,entry_type text,title text,body text,status text,evidence_type text,metadata jsonb);
    CREATE TABLE client_business_stores(id uuid PRIMARY KEY,client_id uuid,file_number text);
    CREATE TABLE client_store_orders(id uuid PRIMARY KEY,store_id uuid,status text,payment_status text,amount numeric,currency text,customer_contact text);
  `)
  const client=uid(1),other=uid(2),file='PRO-LAB',foreign='OTHER-LAB',source=uid(11),target=uid(12),otherTarget=uid(13),store=uid(14),otherStore=uid(15),connection=uid(16)
  await db.query("INSERT INTO users VALUES($1,'client',true),($2,'client',true)",[client,other])
  await db.query("INSERT INTO client_file_folders VALUES($1,$2,'active'),($3,$4,'active')",[client,file,other,foreign])
  await db.query("INSERT INTO client_built_systems VALUES($1,$2,$3,'customer_door','active'),($4,$2,$3,'operations_board','active'),($5,$6,$7,'operations_board','active')",[source,client,file,target,otherTarget,other,foreign])
  await db.query('INSERT INTO client_business_stores VALUES($1,$2,$3),($4,$5,$6)',[store,client,file,otherStore,other,foreign])
  const sql=async(strings,...values)=>(await db.query(strings.reduce((a,s,i)=>a+(i?'$'+i:'')+s,''),values)).rows
  const runtime=load('lib/file-folder-module-runtime.ts')
  await runtime.ensureFileFolderModuleRuntimeSchema(sql)
  await db.query("INSERT INTO client_file_folder_system_connections(id,client_id,file_number,source_system_id,target_system_id,contract_key,status) VALUES($1,$2,$3,$4,$5,'customer_request','active')",[connection,client,file,source,target])
  const {acceptFileFolderCustomerRequest:accept}=load('lib/file-folder-customer-request-intake.ts',{'@/lib/db':{getPool:()=>({connect})}})
  async function order(n,status='requested',ownedStore=store){
   const orderId=uid(n)
   await db.query("INSERT INTO client_store_orders VALUES($1,$2,$3,'awaiting_payment',25.50,'TRX','sensitive@example.invalid')",[orderId,ownedStore,status])
   const sent=await runtime.dispatchFileFolderOrderEvent(sql,{orderId,clientId:client,fileNumber:file,itemId:uid(20),amount:'25.50',currency:'TRX',orderStatus:status,paymentStatus:'awaiting_payment'})
   assert.deepEqual(sent,{matchedConnections:1,delivered:1})
   const {rows:[event]}=await db.query('SELECT id FROM client_file_folder_module_inbox WHERE source_event_key=$1',['customer-store-order:'+orderId])
   return {clientId:client,fileNumber:file,systemId:target,eventId:event.id,orderId}
  }
  const first=await order(30)
  const before=(await db.query('SELECT * FROM client_store_orders ORDER BY id')).rows
  assert.equal((await accept({...first,clientId:other})).status,404)
  assert.equal((await accept({...first,fileNumber:foreign})).status,404)
  assert.equal((await accept({...first,systemId:otherTarget})).status,404)
  await db.query("UPDATE client_file_folders SET status='revoked' WHERE client_id=$1",[client])
  assert.equal((await accept(first)).status,404)
  await db.query("UPDATE client_file_folders SET status='active' WHERE client_id=$1",[client])
  await db.query("UPDATE client_file_folder_system_connections SET status='configured_pending_runtime_adapter' WHERE id=$1",[connection])
  assert.equal((await accept(first)).status,404)
  await db.query("UPDATE client_file_folder_system_connections SET status='active' WHERE id=$1",[connection])
  await db.query("UPDATE client_built_systems SET status='inactive' WHERE id=$1",[target])
  assert.equal((await accept(first)).status,404)
  await db.query("UPDATE client_built_systems SET status='active' WHERE id=$1",[target])
  let firstResult,replay
  if(memoryModule){
   firstResult=await accept(first);replay=await accept(first)
  }else{
   // Real Postgres checks simultaneous workers locking the same event.
   const results=await Promise.all([accept(first),accept(first)])
   firstResult=results.find(r=>r.success&&!r.alreadyRecorded)
   replay=results.find(r=>r.success&&r.alreadyRecorded)
  }
  assert.ok(firstResult?.success);assert.ok(replay?.success)
  assert.equal(firstResult.entryId,replay.entryId);assert.equal(firstResult.alreadyRecorded,false);assert.equal(replay.alreadyRecorded,true)
  assert.deepEqual((await db.query('SELECT * FROM client_store_orders ORDER BY id')).rows,before)
  const {rows:[entry]}=await db.query('SELECT * FROM client_built_system_entries')
  assert.equal(entry.id,firstResult.entryId);assert.equal(entry.status,'open');assert.equal(entry.entry_type,'Intake');assert.equal(entry.evidence_type,'internal')
  assert.equal(entry.metadata.sourceOrderId,first.orderId);assert.equal(entry.metadata.sourceEventId,first.eventId)
  assert.ok(!JSON.stringify(entry).includes('sensitive@example.invalid'))
  const {rows:[event]}=await db.query('SELECT status,processed_at FROM client_file_folder_module_inbox WHERE id=$1',[first.eventId])
  assert.equal(event.status,'processed');assert.ok(event.processed_at)
  const cancelled=await order(31,'cancelled');assert.equal((await accept(cancelled)).status,409)
  const wrongOrder=await order(32,'requested',otherStore);assert.equal((await accept(wrongOrder)).status,409)
  const rollback=await order(33)
  // Force the final processed marker to fail. The preceding INSERT must roll back;
  // removing the constraint and repeating confirms exact original recovery.
  await exec("ALTER TABLE client_file_folder_module_inbox ADD CONSTRAINT fixture_failure CHECK (NOT (id='"+rollback.eventId+"' AND status='processed'))")
  assert.equal((await accept(rollback)).status,500)
  assert.equal((await db.query('SELECT count(*)::int AS count FROM client_built_system_entries')).rows[0].count,1)
  assert.equal((await db.query('SELECT status FROM client_file_folder_module_inbox WHERE id=$1',[rollback.eventId])).rows[0].status,'received')
  await exec('ALTER TABLE client_file_folder_module_inbox DROP CONSTRAINT fixture_failure')
  const recovered=await accept(rollback);assert.equal(recovered.success,true)
  assert.equal((await db.query('SELECT count(*)::int AS count FROM client_built_system_entries')).rows[0].count,2)
  assert.equal((await db.query("SELECT count(*)::int AS count FROM client_store_orders WHERE payment_status='awaiting_payment'")).rows[0].count,4)
  // Legacy/duplicate reviewed routes carrying the same order must not clone
  // its work item in the same target board, even with a distinct event ID.
  await db.query("INSERT INTO client_built_systems VALUES($1,$2,$3,'customer_door','active')",[uid(40),client,file])
  await db.query("INSERT INTO client_file_folder_system_connections(id,client_id,file_number,source_system_id,target_system_id,contract_key,status) VALUES($1,$2,$3,$4,$5,'customer_request','active')",[uid(41),client,file,uid(40),target])
  const again=await runtime.dispatchFileFolderOrderEvent(sql,{orderId:first.orderId,clientId:client,fileNumber:file,itemId:uid(20),amount:'25.50',currency:'TRX',orderStatus:'requested',paymentStatus:'awaiting_payment'})
  assert.deepEqual(again,{matchedConnections:2,delivered:1})
  const {rows:[duplicate]}=await db.query('SELECT id FROM client_file_folder_module_inbox WHERE source_event_key=$1 AND connection_id=$2',['customer-store-order:'+first.orderId,uid(41)])
  const same=await accept({...first,eventId:duplicate.id});assert.equal(same.success,true);assert.equal(same.alreadyRecorded,true);assert.equal(same.entryId,firstResult.entryId)
  assert.equal((await db.query('SELECT status FROM client_file_folder_module_inbox WHERE id=$1',[duplicate.id])).rows[0].status,'processed')
  assert.equal((await db.query('SELECT count(*)::int AS count FROM client_built_system_entries')).rows[0].count,2)

  const route=fs.readFileSync('app/api/client/file-folder-world/route.ts','utf8')
  assert.ok(route.indexOf("if(clean(body.action,80)==='accept_customer_request')")>route.indexOf('const ctx = await resolveClientWorld(request)',route.indexOf('export async function POST')))
  assert.ok(route.indexOf("if(clean(body.action,80)==='accept_customer_request')")<route.indexOf('return await withFlameUsage'))
  assert.ok(route.includes('clientId:String(ctx.client.id),fileNumber:String(ctx.client.file_number),systemId,eventId'))
  assert.ok(route.includes('if(ctx.proRole)return NextResponse.json'))
  const ui=fs.readFileSync('components/system-switch/module-inbox-intake.tsx','utf8')
  assert.ok(ui.includes("action:'accept_customer_request'"));assert.ok(ui.includes('Add to work queue'));assert.ok(ui.includes('onWorldChange(snapshot.world)'))
  console.log('PASS '+(memoryModule?'PGlite serial':'PostgreSQL concurrent')+' actual request dispatch and owner intake: active scope, one open work record, exact idempotent replay, stale/cross-owner/foreign-order rejection, transactional rollback/recovery; all four orders remain unpaid')
 }finally{await db.end();if(owner)await owner.end()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
