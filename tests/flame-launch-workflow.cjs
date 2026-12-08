const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const vm=require('node:vm')
const {randomUUID}=require('node:crypto')
function compile(file,modules={}){
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 const module={exports:{}}
 vm.runInNewContext(result.outputText,{module,exports:module.exports,require:id=>{
  if(!(id in modules))throw Error('Unexpected import '+id)
  return modules[id]
 }})
 return module.exports
}
async function run(){
 const helper=compile('lib/flame-launch.ts')
 assert(helper.launchIntent('Prepare a TikTok post for this Customer Door.'))
 assert(helper.launchIntent('Resume my launch case'))
 assert(!helper.launchIntent('Post this to TikTok'))
 const portable=process.env.WEAVE_PGLITE_MODULE
 assert(portable||process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,'Use a dedicated disposable test database.')
 const db=portable?new (require(portable).PGlite)():new (require('pg').Client)({connectionString:process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL})
 const ns='weave_launch_'+randomUUID().replaceAll('-','')
 if(!portable)await db.connect()
 try{
  await db.query('CREATE SCHEMA '+ns)
  await db.query('SET search_path TO '+ns+',pg_catalog')
  for(const statement of [
   'CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL DEFAULT true,referred_by uuid,referred_by_bridger_id uuid,assigned_agent_id uuid)',
   'CREATE TABLE client_business_stores(id uuid PRIMARY KEY,client_id uuid,file_number text,enabled boolean,world_host_customer_market boolean,formation_status text,public_slug text,name text)',
   'CREATE TABLE client_store_items(id uuid PRIMARY KEY,store_id uuid,name text,enabled boolean,offer_type text,updated_at timestamptz DEFAULT now())',
   'CREATE TABLE client_built_systems(id uuid PRIMARY KEY,client_id uuid,file_number text,system_type text,status text)',
  ])await db.query(statement)
  const actors=['bridger','bridger','client','agent','agent','admin','admin'].map(role=>({id:randomUUID(),role}))
  const [bridger,other,client,agent,otherAgent,admin,otherAdmin]=actors
  for(const a of actors)await db.query('INSERT INTO users(id,role) VALUES($1,$2)',[a.id,a.role])
  await db.query('UPDATE users SET referred_by=$1,assigned_agent_id=$2 WHERE id=$3',[bridger.id,agent.id,client.id])
  const [store,item,door,id]=Array.from({length:4},randomUUID)
  await db.query("INSERT INTO client_business_stores VALUES($1,$2,'file',true,true,'selling','pilot-door','Pilot Door')",[store,client.id])
  await db.query("INSERT INTO client_store_items(id,store_id,name,enabled,offer_type) VALUES($1,$2,'Pilot offer',true,'product')",[item,store])
  await db.query("INSERT INTO client_built_systems VALUES($1,$2,'file','customer_door','active')",[door,client.id])
  const route=compile('app/api/flame/launch/route.ts',{
   'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},
   '@/lib/auth-api':{getAuthUser:async r=>r.user},
   '@/lib/client-business-store':{ensureClientBusinessStoreSchema:async()=>{}},
   '@/lib/db':{getPool:()=>db,sql:async(parts,...values)=>db.query(parts.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),values)},
   '@/lib/flame-launch':helper,
  })
  const list=async user=>{const result=await route.GET({user});assert.equal(result.status,200,JSON.stringify(result.body));return result.body}
  const act=(user,action,revision,extra={})=>route.POST({user,json:async()=>({id,action,revision,...extra})})
  const draft={itemId:item,draft:'A short pilot launch caption for the approved product.'}
  assert.equal((await list(bridger)).offers.length,1)
  assert.equal((await list(other)).offers.length,0)
  assert.equal((await act(other,'create',0,draft)).status,409)
  assert.equal((await act(bridger,'create',0,draft)).status,201)
  assert.equal((await act(bridger,'create',0,draft)).status,200)
  const [created]=(await list(bridger)).cases
  assert.equal(created.door_state,'live')
  assert.equal(created.availability,'unknown')
  assert.equal((await list(other)).cases.length,0)
  assert.equal((await list(agent)).cases.length,0)
  assert.equal((await list(admin)).cases.length,0)
  assert.equal((await act(bridger,'submit',0,{confirm:true})).status,409)
  assert.equal((await act(client,'share',0)).status,422)
  assert.equal((await act(client,'share',0,{confirm:true})).status,200)
  assert.equal((await list(agent)).cases[0].draft,null)
  assert.equal((await list(otherAgent)).cases.length,0)
  assert.equal((await act(otherAgent,'stock',1,{confirm:true,availability:'confirmed'})).status,409)
  assert.equal((await act(bridger,'submit',1,{confirm:true})).status,200)
  assert.equal((await act(bridger,'submit',1,{confirm:true})).status,409)
  assert.equal((await act(admin,'claim',2)).status,200)
  const approve={confirm:true,decision:'approved',note:'Verified the requested offer and its launch readiness.'}
  assert.equal((await act(admin,'decide',3,approve)).status,409)
  assert.equal((await act(otherAdmin,'decide',3,{...approve,decision:'changes_requested'})).status,409)
  assert.equal((await act(agent,'stock',3,{confirm:true,availability:'confirmed'})).status,200)
  // A stale stock assertion from a revoked assignment must not grant approval.
  await db.query('UPDATE users SET assigned_agent_id=$1 WHERE id=$2',[otherAgent.id,client.id])
  assert.equal((await list(bridger)).cases[0].availability,'unknown')
  assert.equal((await act(admin,'decide',4,approve)).status,409)
  await db.query('UPDATE users SET assigned_agent_id=$1 WHERE id=$2',[agent.id,client.id])
  assert.equal((await act(admin,'decide',4,approve)).status,200)
  const [resumed]=(await list(bridger)).cases
  assert.equal(resumed.id,id)
  assert.equal(resumed.state,'approved')
  assert.equal(resumed.availability,'confirmed')
  assert.match(resumed.decision_note,/readiness/)
  await db.query("UPDATE client_store_items SET updated_at=now()+interval '1 second' WHERE id=$1",[item])
  assert.equal((await list(bridger)).cases[0].door_state,'not_verified')
  assert.equal((await list(bridger)).cases[0].availability,'unknown')
  assert.equal((await act(client,'close',5)).status,200)
  assert.equal((await list(agent)).cases.length,0)
  assert.equal((await list(admin)).cases.length,0)
  assert.equal((await list(client)).cases[0].state,'closed')
  assert.equal((await list(bridger)).cases.length,1)
  console.log('PASS: launch intent, real offer, consent, assignment, stock uncertainty, reviewer isolation, durable reload, and close.')
 }finally{
   await db.query('DROP SCHEMA '+ns+' CASCADE')
   if(portable)await db.close();else await db.end()
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
