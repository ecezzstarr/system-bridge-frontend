/** Catalog interpretation shared by the real construction desk and API.
 * Kits fund construction; the included Customer Door pieces are provisioned once
 * with the Door; optional modules and boosters can be installed on live builds.
 * A recorded part is not by itself a verified runtime integration.
 */
export type EquipmentRecord={item_key?:string;category?:string|null;build_effect?:string|null;effect_type?:string|null;system_type?:string|null;blueprint_key?:string|null;district?:string|null}
export type EquipmentClass='kit'|'part'|'boost'|'included'
export function equipmentClass(item:EquipmentRecord):EquipmentClass {
  const category=String(item.category||'')
  const effect=String(item.build_effect||item.effect_type||'component')
  if(category==='door_part')return 'included'
  if(effect==='speed_boost')return 'boost'
  if(['accessible_part','build_part','institution_part','health_part','civic_part'].includes(category)||category.endsWith('_upgrade')||(!String(item.item_key||'').endsWith('_kit')&&['route_capacity','legion_capacity','stream_capacity','audience_capacity','ai_node','automation','verification','clinical_safety_review','civic_oversight','supply_planning','mapping'].includes(effect)))return 'part'
  return 'kit'
}
export function isInstallableEquipment(item:EquipmentRecord){const type=equipmentClass(item);return type==='part'||type==='boost'}
export type EquipmentForm='gateway'|'interface'|'data'|'network'|'power'|'precision'|'media'|'automation'|'facility'|'material'
export function equipmentForm(item:EquipmentRecord):EquipmentForm {
  const key=[item.item_key,item.system_type,item.blueprint_key,item.district,item.category,item.build_effect,item.effect_type].filter(Boolean).join(' ').toLowerCase()
  if(/speed_boost|build_speed|acceleration/.test(key))return 'power'
  if(/door_|customer_door|enterprise_door|streaming_gate|storefront|marketplace|portal|launch/.test(key))return 'gateway'
  if(/verification|review|audit|oversight|permission|privacy|consent|safety|approval|security/.test(key))return 'precision'
  if(/interface|intake|service_queue|mobile|identity|accessibility|scheduling/.test(key))return 'interface'
  if(/route|integration|network|interop|transport|mapping|distribution/.test(key))return 'network'
  if(/data|ledger|record|treasury|payment|report|exchange|supply|inventory|research/.test(key))return 'data'
  if(/ai_|flame|automation|service_workflow|intelligence|operations/.test(key))return 'automation'
  if(/stream|media|broadcast|creator|animation|music|audience/.test(key))return 'media'
  if(/health|civic|education|agriculture|utility|enterprise|institution|department|learning|planning|architecture|campus|market_hall|emergency|clinic|hospital/.test(key))return 'facility'
  return 'material'
}
export function equipmentPrice(value:unknown):number|null{
 if(value===null||value===undefined||String(value).trim()==='')return null
 const price=Number(value)
 return Number.isFinite(price)&&price>=0?price:null
}
