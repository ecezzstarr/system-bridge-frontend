/** A bounded projection of an already authorized File Folder snapshot.
 * Never fetches, grants access, initiates transactions or infers income. */
type Row=Record<string,unknown>
const record=(value:unknown):Row|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Row:null
const rows=(value:unknown):Row[]|null=>Array.isArray(value)?value.map(record).filter((r):r is Row=>r!==null):null
const count=(value:unknown):number|null=>{
 if(typeof value!=='number'&&typeof value!=='string')return null
 if(typeof value==='string'&&!/^\d+$/.test(value))return null
 const n=Number(value)
 return Number.isSafeInteger(n)&&n>=0?n:null
}
export function deriveProductiveInfrastructure(snapshot:unknown){
 const world=record(snapshot)
 if(!world)return null
 const systems=rows(world.systems),builds=rows(world.builds)
 if(!systems||!builds)return null
 const connections=rows(world.moduleConnections),events=rows(world.moduleRuntimeEvents)
 const door=record(world.customerDoor)
 const doorState=world.customerDoor===null?'not recorded':!door?'not retrieved':door.formation_status==='selling'&&door.enabled===true?'selling enabled':door.formation_status==='funding_gate'?'funding gate':door.enabled===false?'disabled':'not confirmed open'
 return {
  activeSystems:systems.filter(s=>s.status==='active').length,
  productiveSystems:systems.filter(s=>s.status==='active'&&s.system_type!=='customer_door').length,
  formingBuilds:builds.filter(b=>b.status==='building').length,
  fundingGatedBuilds:builds.filter(b=>b.status==='funding_gate').length,
  activeConnections:connections?.filter(c=>c.status==='active').length??null,
  pendingConnections:connections?.filter(c=>c.status==='configured_pending_runtime_adapter').length??null,
  recentRuntimeEvents:events?.length??null,
  doorState,
  activeOffers:door?count(door.active_offer_count):null,
  recordedOrders:door?count(door.order_count):null,
 }
}
export type ProductiveInfrastructure=NonNullable<ReturnType<typeof deriveProductiveInfrastructure>>
export function describeProductiveInfrastructure(r:ProductiveInfrastructure){
 const show=(n:number|null)=>n===null?'not retrieved':String(n)
 return 'File Folder inspected: '+r.activeSystems+' active systems ('+r.productiveSystems+' excluding Customer Door), '+r.formingBuilds+' builds in formation and '+r.fundingGatedBuilds+' funding-gated builds in the returned snapshot. Module connections: '+show(r.activeConnections)+' recorded active, '+show(r.pendingConnections)+' awaiting runtime adapter. Recent runtime inbox events: '+show(r.recentRuntimeEvents)+'. Customer Door: '+r.doorState+'; active offers: '+show(r.activeOffers)+'; recorded orders: '+show(r.recordedOrders)+'. Active records and orders are not proof of service health, payment, fulfillment or profit. Open the original File Folder to continue.'
}
