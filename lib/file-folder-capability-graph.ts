export type Capability = 'work_queue' | 'record_search' | 'customer_door' | 'system_routes'
export type BuiltRuntimeSystem = { id: string; system_type: string; status?: string; entries?: any[] }

// Pure projection of the existing authenticated snapshot; never grants server authority.
export const SYSTEM_CAPABILITIES: Record<string, readonly Capability[]> = {
  operations_board: ['work_queue'], service_workflow: ['work_queue'], operations_suite: ['work_queue'],
  operations_command: ['work_queue'], enterprise_operating_system: ['work_queue','system_routes'],
  research_room: ['record_search'], data_room: ['record_search'], intelligence_lab: ['record_search'],
  ai_service_desk: ['work_queue','record_search'], learning_lab: ['work_queue','record_search'],
  customer_door: ['customer_door'], commerce_storefront: ['customer_door'], marketplace_network: ['customer_door'],
  enterprise_door: ['customer_door'], integration_network: ['system_routes'], route_station: ['system_routes'],
  distribution_network: ['system_routes'], media_network: ['system_routes','work_queue'],
  creator_booth: ['work_queue'], broadcast_studio: ['work_queue'], animation_studio: ['work_queue'], music_studio: ['work_queue'], streaming_gate: ['work_queue'],
  campaign_system: ['work_queue'], mobile_service_app: ['work_queue'], enterprise_shell: ['work_queue'],
  enterprise_hall: ['work_queue'], legion_quarters: ['work_queue'], enterprise_treasury: ['record_search'],
  payments_gateway: ['record_search'], crypto_exchange_workshop: ['record_search'],
  // Institutional capabilities are record/queue projections only. They do not
  // enable medical treatment, official government authority or live dispatch.
  clinic_operations: ['work_queue','record_search'],
  hospital_operations_hub: ['work_queue','record_search'],
  public_health_coordination: ['work_queue','record_search'],
  medicine_supply_planning: ['work_queue','record_search'],
  public_services_portal: ['work_queue','record_search'],
  municipal_operations: ['work_queue','record_search'],
  national_systems_architecture: ['work_queue','record_search'],
  public_audit_office: ['work_queue','record_search'],
  municipal_market_hall: ['work_queue','record_search'],
  agriculture_supply_network: ['work_queue','record_search'],
  transport_coordination: ['work_queue','record_search'],
  education_campus_system: ['work_queue','record_search'],
  utility_service_operations: ['work_queue','record_search'],
  emergency_preparedness_centre: ['work_queue','record_search'],
  civic_identity_architecture: ['work_queue','record_search'],
}

export function capabilityGraph(systems: BuiltRuntimeSystem[], routes: any[] = []) {
  const nodes = systems.filter(s => s.status === 'active').map(s => ({
    systemId: s.id, capabilities: Object.hasOwn(SYSTEM_CAPABILITIES,s.system_type) ? SYSTEM_CAPABILITIES[s.system_type] : [],
  }))
  const ids = new Set(nodes.map(n => n.systemId))
  return { nodes, edges: routes.filter(r => ids.has(r.source_system_id) && ids.has(r.target_system_id) && r.authority_state === 'client_authorized') }
}

export function searchRuntimeEntries(entries: any[], query: string) {
  const needle = query.trim().toLocaleLowerCase()
  return entries.filter(e => `${e.title || ''} ${e.body || ''}`.toLocaleLowerCase().includes(needle))
}

export function workQueue(entries: any[]) {
  return { open: entries.filter(e => e.status !== 'done'), done: entries.filter(e => e.status === 'done') }
}

export const CAPABILITY_LABELS:Record<Capability,string>={
 work_queue:'Work queue',record_search:'Record search',customer_door:'Customer Door workspace',system_routes:'System connections',
}

/** Read-only operational view of one active system. No fabricated throughput or
 * inferred processing: an event in the inbox is not an executed operation. */
export function systemOperationalEvidence(system:BuiltRuntimeSystem,connections:unknown,events:unknown){
 if(system.status!=='active')return null
 const capabilities=capabilityGraph([system]).nodes[0]?.capabilities||[]
 const matching=(value:unknown,predicate:(r:any)=>boolean)=>Array.isArray(value)?value.filter(r=>r&&typeof r==='object'&&predicate(r)):null
 const incoming=matching(connections,r=>r.target_system_id===system.id)
 const outgoing=matching(connections,r=>r.source_system_id===system.id)
 const inbox=matching(events,r=>r.target_system_id===system.id)
 const entries=Array.isArray(system.entries)?system.entries.filter(r=>r&&typeof r==='object'):null
 const queue=entries&&capabilities.includes('work_queue')?workQueue(entries):null
 return {
  capabilities,
  records:entries?.length??null,
  pendingWork:queue?.open.length??null,
  completedWork:queue?.done.length??null,
  incomingActive:incoming?.filter(r=>r.status==='active').length??null,
  outgoingActive:outgoing?.filter(r=>r.status==='active').length??null,
  pendingAdapters:incoming&&outgoing?[...incoming,...outgoing].filter(r=>r.status==='configured_pending_runtime_adapter').length:null,
  recentInbox:inbox?.length??null,
  receivedInbox:inbox?.filter(r=>r.status==='received').length??null,
 }
}
export function describeSystemCapabilities(systems:BuiltRuntimeSystem[],connections:unknown,events:unknown){
 const active=systems.filter(s=>s&&s.status==='active')
 const show=(n:number|null)=>n===null?'not retrieved':String(n)
 const descriptions=active.slice(0,8).map(s=>{
  const e=systemOperationalEvidence(s,connections,events)!
  const type=String(s.system_type||'system').replaceAll('_',' ').slice(0,80)
  return type+': '+(e.capabilities.map(c=>CAPABILITY_LABELS[c]).join(', ')||'compatible records workspace')+
   '; records '+show(e.records)+', pending work '+show(e.pendingWork)+', recent received inbox '+show(e.receivedInbox)
 })
 return 'Registered system functions (up to eight active systems): '+(descriptions.join(' | ')||'none recorded')+
  '. '+(active.length>8?'Additional active systems can be inspected in the File Folder. ':'')+
  'These are workspace functions and recorded events, not proof of external service delivery or automated execution.'
}
