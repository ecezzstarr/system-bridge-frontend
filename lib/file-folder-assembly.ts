import { quoteFileFolderBlueprint, type BlueprintCostFields } from './file-folder-build-quote'
import { buildFormationProgress } from './file-folder-world-runtime'
import type { SourceBlueprintStage } from './file-folder-source-engine'

type Blueprint = BlueprintCostFields & {
  blueprint_key:string
  name?:string
  published?:boolean
  build_hours?:number|string
  description?:string
}
type Build = Parameters<typeof buildFormationProgress>[0] & {
  id:string
  status:string
  blueprint_key:string
  title?:string
  applied_parts?:{name:string}[]
}
type System = {
  id:string
  status:string
  system_type:string
  title?:string
  configuration?:{blueprintKey?:string; appliedParts?:{name:string}[]} | null
}
export type AssemblyWorld = {
  blueprints:Blueprint[]
  builds:Build[]
  inventory:{item_key:string; quantity:string|number}[]
  systems:System[]
  customerDoor?:{formation_status?:string}|null
  buildFunding?:{publicDoorUnlocked:boolean}
}

export type StationState = 'draft'|'unknown'|'unavailable'|'planned'|'funding_gate'|'building'|'awaiting_activation'|'active'
export type Station = {
  blueprintKey:string
  label:string
  state:StationState
  progress:number | null
  catalog?:Blueprint
  quote?:ReturnType<typeof quoteFileFolderBlueprint>
  build?:Build
  system?:System
  fundingLocked:boolean
}

// A plan describes capabilities shared within a File Folder. Neither a stage
// nor the design it belongs to is proof that a physical product exists.
export function assemblyStations(stages:Pick<SourceBlueprintStage,'blueprintKey'>[],world:AssemblyWorld|null,now:number,draft=false):Station[] {
  const complete=world && [world.blueprints,world.inventory,world.builds,world.systems].every(Array.isArray)
  const fundingLocked=Boolean(complete && world.buildFunding?.publicDoorUnlocked===false &&
    (world.customerDoor?.formation_status==='funding_gate'||world.builds.some(b=>b.blueprint_key==='customer_door'&&b.status==='funding_gate')))
  return stages.map(({blueprintKey}):Station=>{
    const label=blueprintKey.replaceAll('_',' ').replace(/\b\w/g,l=>l.toUpperCase())
    const base={blueprintKey,label,progress:null,fundingLocked}
    if(draft||!complete)return {...base,state:draft?'draft':'unknown'}
    const catalog=world.blueprints.find(b=>b.blueprint_key===blueprintKey&&b.published!==false)
    const system=world.systems.find(s=>s.id&&s.status==='active'&&(s.configuration?.blueprintKey||s.system_type)===blueprintKey)
    const matches=world.builds.filter(b=>b.blueprint_key===blueprintKey)
    const build=matches.find(b=>b.status==='building'||b.status==='funding_gate')||matches.find(b=>b.status==='complete')
    const owned=world.inventory.find(item=>item.item_key===catalog?.required_item_key)?.quantity
    const quote=catalog?quoteFileFolderBlueprint(catalog,Number(owned||0)):undefined
    const properties={...base,label:catalog?.name||label,catalog,quote}
    if(system)return {...properties,system,state:'active',progress:100}
    if(build?.status==='funding_gate')return {...properties,build,state:'funding_gate'}
    if(build?.status==='complete')return {...properties,build,state:'awaiting_activation'}
    if(build){
      const start=build.started_at||build.created_at
      const valid=start&&build.completes_at&&new Date(build.completes_at).getTime()>new Date(start).getTime()
      return {...properties,build,state:'building',progress:valid?buildFormationProgress(build,now):null}
    }
    return {...properties,state:catalog?'planned':'unavailable'}
  })
}

export function canStartStation(station:Station) {
  return station.state==='planned' && !station.fundingLocked && !!station.catalog && station.quote?.materialMissing===0
}

export function stationStatus(station:Station) {
  switch(station.state) {
    case 'draft': return 'Design preview'
    case 'unknown': return 'Waiting for records'
    case 'funding_gate': return 'Funding required'
    case 'awaiting_activation': return 'Awaiting activation'
    case 'unavailable': return 'Unpublished'
    case 'building': return station.progress===null?'Building':station.progress>=100?'Awaiting confirmation':Math.min(99,Math.round(station.progress))+'% built'
    case 'active': return 'Active in File Folder'
    case 'planned': return station.fundingLocked?'Funding required':station.quote?.materialMissing?'Needs materials':'Planned'
  }
}
