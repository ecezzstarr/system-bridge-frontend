// Fixed-clock actual SQL and route test. Authentication and notification are synthetic; only disposable local temporary tables are used.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const path=require('node:path')
const root=path.resolve(__dirname,'..')+'/'
const embedded=process.env.WEAVE_LOOP_HANDOFF_PGLITE_MODULE
const dbUrl=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!dbUrl||new URL(dbUrl).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1','[::1]'].includes(new URL(dbUrl).hostname)))throw Error('Disposable local /weave_switch_test PostgreSQL is required')
let instant='2027-02-28T22:59:59.999Z',legacy='closed',actor,legacyReads=0
class Clock extends Date{constructor(...args){super(...(args.length?args:[instant]))}static now(){return Date.parse(instant)}}
function load(file,deps={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,{exports,Date:Clock,Intl,console:{...console,error:()=>{}},require:id=>{if(!(id in deps))throw Error(id);return deps[id]}},{filename:file});return exports}
const dates=load('lib/company-loop-two.ts'),periods=load('lib/weave-world-collaboration-period.ts',{'./company-loop-two':dates})
const id=n=>'91000000-0000-4000-8000-'+String(n).padStart(12,'0')
const u=[1,2,3,4].map(id),d=[11,12,13,14].map(id),invit=id(21),link=id(22),project=id(31),proposal=id(32),systemA=id(41),systemC=id(43),notices=[]
const db=embedded?new (require(embedded).PGlite)():new (require('pg').Client)({connectionString:dbUrl})
if(!embedded)db.exec=db.query.bind(db)
const sql=async(parts,...args)=>(await db.query(parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args.map(v=>Array.isArray(v)?Array.from(v):v))).rows
const getFlameEvent=async()=>{legacyReads++;if(legacy==='unavailable')throw Error('synthetic offline');return {effectiveStatus:legacy}}
const route=load('app/api/client/company-loop-connections/route.ts',{
 'next/server':{NextRequest:Request,NextResponse:Response},
 '@/lib/auth-api':{getAuthUser:async()=>({id:actor,role:'client'})},
 '@/lib/client-business-store':{getBusinessDb:()=>sql},
 '@/lib/client-vault':{resolveClientToken:async()=>null},
 '@/lib/weave-open-world-store':{ensureWeaveOpenWorldSchema:async()=>{}},
 '@/lib/weave-event':{resolveEventStatus:e=>e.effectiveStatus},
 '@/lib/weave-event-store':{getFlameEvent},
 '@/lib/weave-world-collaboration-period':periods,
 '@/lib/deposit-notifications':{notifyUser:async(...args)=>notices.push(args)}
})
const world=load('app/api/events/flame/open-world/route.ts',{
 'next/server':{NextRequest:Request,NextResponse:Response},
 '@/lib/client-business-store':{getBusinessDb:()=>sql,ensureClientBusinessStoreSchema:async()=>{}},
 '@/lib/client-file-folder':{ensureClientFileFolderSchema:async()=>{}},
 '@/lib/client-file-folder-world':{ensureFileFolderWorldSchema:async()=>{}},
 '@/lib/customer-door-maturity':{matureElapsedCustomerDoors:async()=>{}},
 '@/lib/weave-open-world-store':{getPublicBurningRiverWorld:async()=>({domains:[],links:[]}),reconcileExistingWorldDomains:async()=>{}},
 '@/lib/weave-event':{FLAME_EVENT:{key:'flame-event-01'},resolveEventStatus:e=>e.effectiveStatus},
 '@/lib/weave-world-collaboration-period':periods,'@/lib/weave-event-store':{getFlameEvent}
})
const url='https://weave.example/api/client/company-loop-connections'
async function post(who,body){actor=who;const r=await route.POST(new Request(url,{method:'POST',body:JSON.stringify(body)}));return {status:r.status,body:await r.json()}}
async function view(who){actor=who;const r=await route.GET(new Request(url));assert.equal(r.status,200);return r.json()}
async function main(){
 if(!embedded)await db.connect()
 await db.exec(`CREATE TEMP TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
 CREATE TEMP TABLE client_file_folders(client_id uuid,file_number text,status text,client_name text);
 CREATE TEMP TABLE client_built_systems(id uuid PRIMARY KEY,client_id uuid,file_number text,status text,system_type text,title text,activated_at timestamptz DEFAULT now());`)
 await db.exec(fs.readFileSync(root+'migrations/20261023_burning_river_open_world_domains.sql','utf8').replaceAll('CREATE TABLE IF NOT EXISTS','CREATE TEMP TABLE IF NOT EXISTS'))
 for(let i=0;i<4;i++){
  await sql`INSERT INTO users VALUES(${u[i]}::uuid,'client',true)`
  await sql`INSERT INTO client_file_folders VALUES(${u[i]}::uuid,${'QA-'+i},'active',${'QA '+i})`
  await sql`INSERT INTO weave_open_world_domains(id,client_id,file_number,collaboration_open,tier) VALUES(${d[i]}::uuid,${u[i]}::uuid,${'QA-'+i},true,'standard')`
 }
 await sql`INSERT INTO weave_open_world_connections(id,loop_key,domain_a,domain_b,requested_by,status) VALUES(${invit}::uuid,'flame-event-02',${d[0]}::uuid,${d[1]}::uuid,${d[0]}::uuid,'pending'),(${link}::uuid,'flame-event-02',${d[0]}::uuid,${d[2]}::uuid,${d[0]}::uuid,'accepted')`
 await sql`INSERT INTO weave_open_world_projects(id,connection_id,kind,title,status,created_by_domain) VALUES(${project}::uuid,${link}::uuid,'system_integration','QA Joint Project','active',${d[0]}::uuid),(${proposal}::uuid,${link}::uuid,'shared_service','QA Pending Proposal','proposed',${d[0]}::uuid)`
 await sql`INSERT INTO client_built_systems(id,client_id,file_number,status,system_type,title) VALUES(${systemA}::uuid,${u[0]}::uuid,'QA-0','active','customer_door','QA A'),(${systemC}::uuid,${u[2]}::uuid,'QA-2','active','media_studio','QA C')`
 const respond={action:'respond_connection',connectionId:invit,response:'accept'},contribute={action:'contribute_system',projectId:project,systemId:systemA},create={action:'request_connection',targetDomainId:d[3]}
 const metadata=async()=>{let r=await world.GET({nextUrl:new URL('https://weave.example/api/events/flame/open-world')});assert.equal(r.status,200);return (await r.json()).event}
 assert.equal((await metadata()).key,'flame-event-02')
 await db.exec('BEGIN')
 assert.equal((await post(u[1],respond)).status,200)
 assert.equal((await post(u[0],contribute)).status,200)
 assert.equal((await post(u[3],contribute)).status,403)
 await db.exec('ROLLBACK')
 notices.length=0
 for(const time of ['2027-02-28T23:00:00.000Z','2027-03-01T10:00:00.000Z']){
  instant=time
  for(const state of ['closed','unavailable','active']){
   legacy=state
   const data=await view(u[0]);assert.equal(data.connections.length,2);assert.equal(data.projects.length,2)
   assert.equal(data.connections.every(x=>x.loop==='flame-event-02'),true)
   const unrelated=await view(u[3]);assert.equal(unrelated.connections.length,0);assert.equal(unrelated.projects.length,0)
   const meta=await metadata()
   await db.exec('BEGIN')
   const results=[await post(u[1],respond),await post(u[0],contribute),await post(u[0],create),await post(u[3],contribute)]
   assert.equal((await post(u[0],respond)).status,409)
   assert.equal((await post(u[1],respond)).status,409)
   assert.equal((await post(u[0],{action:'contribute_system',projectId:project,systemId:systemC})).status,403)
   assert.equal((await post(u[0],{action:'propose_project',connectionId:link,kind:'shared_service',title:'QA New Formation'})).status,409)
   assert.equal((await post(u[0],{action:'accept_project',projectId:proposal})).status,409)
   assert.equal((await post(u[2],{action:'accept_project',projectId:proposal})).status,200)
   assert.equal((await post(u[2],{action:'accept_project',projectId:proposal})).status,409)
   assert.equal((await post(u[2],{action:'contribute_system',projectId:project,systemId:systemC})).status,200)
   const ownerAfter=await view(u[0])
   assert.equal(ownerAfter.projects.find(p=>p.id===project).ownContribution,true)
   assert.equal(ownerAfter.projects.find(p=>p.id===project).partnerContribution,true)
   assert.equal(ownerAfter.connections.find(c=>c.id===invit).loop,'flame-event-02')
   assert.equal(notices.length,2,'Only recorded invite/project approvals notify synthetic participants')
   assert.equal(notices.every(([,notice])=>notice.link==='/system-switch/world#connections'),true,'Notifications return to the real Client connections panel')
   await db.exec('ROLLBACK')
   console.log(JSON.stringify({time,legacy:state,actualMetadata:meta.key,actualStatus:meta.status,ownerMetadata:data.loop,reply:results[0].status,contribution:results[1].status,newInvitation:results[2].status,unrelatedContribution:results[3].status}))
   const expected=[200,200,409,403]
   assert.deepEqual(results.map(x=>x.status),expected)
   assert.equal(meta.key,'flame-event-03');assert.equal(meta.status,'active');assert.equal(data.loop,'flame-event-03');assert.equal(data.newFormationOpen,false);assert.equal(legacyReads,0,'Loop 3 does not rely on legacy event state')
   notices.length=0
  }
 }
 console.log('PASS candidate: Loop 3 accurate metadata, existing consent and contributions, blocked new formation and unrelated access, original Loop 2 keys. All writes rolled back.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>embedded?db.close():db.end())
