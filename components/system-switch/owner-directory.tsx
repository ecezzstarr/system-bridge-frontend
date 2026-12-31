'use client'

import { useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { equipmentClass, type EquipmentRecord } from '@/lib/file-folder-equipment'
import { SYSTEM_CAPABILITIES } from '@/lib/file-folder-capability-graph'
import { quoteFileFolderBlueprint } from '@/lib/file-folder-build-quote'
import { isBuildPartCompatible } from '@/lib/file-folder-build-compatibility'
import { EquipmentRender } from './file-folder-equipment-render'
import type { MachineStation } from './client-machine-console'
import './owner-directory.css'

type Station = {key:MachineStation; label:string; description:string; metric?:string}
type LinkTarget = {id:string; label:string; item:EquipmentRecord}
type Connections = {item:EquipmentRecord; attached:LinkTarget[]; fits:LinkTarget[]; kit:boolean}
type Entry = {id:string; label:string; category:string; group:string; level:string; note:string
  station?:MachineStation; record?:string; connections?:Connections; parts?:string[]}
export type DirectorySelection = {id?:string; query?:string}
type Props = {
  identity:React.ReactNode; stations:Station[]; world:any; selection:DirectorySelection; select:(next:DirectorySelection)=>void
  enter:(key:MachineStation,record?:string)=>void; hosting:React.ReactNode
  building:number; systems:number; power:number; door:string
}

// Navigation describes the stage of work. Visibility still belongs to the owner environment.
const paths: Record<MachineStation,[string,string,string]> = {
  command:['Overview','Business','Private records'],
  blueprints:['Build','Blueprints','Planning'], materials:['Build','Materials','Supply'],
  parts:['Build','Parts','Assembly'], formation:['Build','Construction','In progress'],
  boost:['Build','Boosts','Acceleration'], systems:['Systems','Commissioned','Active'],
  connections:['Systems','Network','Connections'], commerce:['Operations','Commerce','Settlement'],
  flame:['Operations','Assistance','Owner workspace'], enterprise:['Operations','Enterprise','Management'],
  sound:['Operations','Sound','Atmosphere'], library:['Records','Library','Learning'],
}
const rows = (value:unknown):any[] => Array.isArray(value)?value:[]
const pretty = (value:string) => String(value||'').replaceAll('_',' ')
const partsOf = (record:any) => rows(record.configuration?.appliedParts??record.applied_parts)

function directory(stations:Station[],world:any){
  const has=(key:MachineStation)=>stations.some(s=>s.key===key)
  const entries:Entry[]=stations.map(s=>{
    const [category,group,level]=paths[s.key]
    return {category,group,level,id:s.key,label:s.label,note:[s.description,s.metric].filter(Boolean).join(' · '),station:s.key}
  })
  entries.push({category:'Store',group:'Web & hosting',level:'Publishing',label:'Website Studio',note:'Private drafts and publishing controls',id:'website'})
  const inventory=new Map(rows(world?.inventory).map(r=>[r.item_key,Number(r.quantity)||0]))
  const builds=has('formation')?rows(world?.builds).filter(b=>b.status==='building'):[]
  const systems=has('systems')?rows(world?.systems).filter(s=>s.status==='active'):[]
  const plans=has('blueprints')?rows(world?.blueprints):[]
  const locked=world?.buildFunding&&!world.buildFunding.publicDoorUnlocked&&world.customerDoor?.formation_status==='funding_gate'
  for(const plan of plans){
    const q=quoteFileFolderBlueprint(plan,inventory.get(plan.required_item_key))
    entries.push({category:'Build',group:'Blueprints',level:locked?'Funding gate':q.materialMissing?'Materials needed':'Materials ready',
      station:'blueprints',record:plan.blueprint_key,id:'plan:'+plan.blueprint_key,label:plan.name||pretty(plan.blueprint_key),
      note:pretty(plan.district)+' · '+q.materialName+(q.materialRequired?' · '+q.materialOwned+' held / '+q.materialRequired+' required':'')})
  }
  const attachments=new Map<string,LinkTarget[]>()
  for(const r of [...systems,...builds]){
    const station=r.status==='active'?'systems':'formation'
    const [category,group,level]=paths[station]
    const id=station+':'+r.id
    const label=r.title||pretty(r.system_type)
    for(const key of new Set(partsOf(r).map(part=>part.item_key))){
      if(key)attachments.set(key,[...attachments.get(key)||[],{id,label,item:r}])
    }
    entries.push({category,group,level,id,label,record:r.id,station,
      note:[r.system_type,...SYSTEM_CAPABILITIES[r.system_type]||[]].map(pretty).join(' · '),
      parts:partsOf(r).map(part=>part.name||pretty(part.item_key))})
  }
  for(const item of rows(world?.items)){
    const kind=equipmentClass(item)
    const station=kind==='kit'?'materials':kind==='boost'?'boost':'parts'
    if(!has(station))continue
    const held=inventory.get(item.item_key)||0
    const attached=attachments.get(item.item_key)||[]
    const fits=plans.filter(plan=>kind==='kit'?plan.required_item_key===item.item_key:
      kind==='included'?plan.system_type==='customer_door':isBuildPartCompatible(item.build_effect||'component',plan.system_type))
      .map(plan=>({id:'plan:'+plan.blueprint_key,label:plan.name||pretty(plan.blueprint_key),item:plan}))
    entries.push({category:'Build',group:kind==='included'?'Door components':paths[station][1],
      level:attached.length?'Attached':held?'In inventory':kind==='included'?'Included with Door':'Catalog',
      station,id:'item:'+item.item_key,record:item.item_key,label:item.name||pretty(item.item_key),
      note:pretty(item.category)+' · '+held+' in inventory',connections:{item,attached,fits,kit:kind==='kit'}})
  }
  return entries
}

function Assembly({links,label,choose}:{links:Connections;label:string;choose:(id:string)=>void}){
  const {item,attached,fits,kit}=links
  const [target,setTarget]=useState('')
  const end=attached.find(link=>link.id===target)||attached[0]||fits[0]
  const connected=attached.length>0
  return <section className="assemblyView" aria-label="Equipment connections">
    {end&&<div className="assemblyPair" data-connected={connected}>
      <div><EquipmentRender item={item} compact/><b>{label}</b></div>
      <div className="coupling"><span>{connected?'Attached':kit?'Required':'Fits'}</span><i aria-hidden="true"/></div>
      <button type="button" onClick={()=>choose(end.id)} aria-label={'Inspect '+end.label}>
        <EquipmentRender item={end.item} compact/><b>{end.label}</b>
      </button>
    </div>}
    {attached.length>1&&<label>Recorded attachments<select value={end.id} onChange={e=>setTarget(e.target.value)}>
      {attached.map(link=><option key={link.id} value={link.id}>{link.label}</option>)}
    </select></label>}
    {!connected&&<p>No attachment recorded in active work.</p>}
    {fits.length>0&&<details>
      <summary>{kit?'Required by':'Compatible blueprints'} · {fits.length}</summary>
      <div>{fits.map(link=><button key={link.id} type="button" onClick={()=>choose(link.id)}>{link.label}<ArrowRight size={15}/></button>)}</div>
    </details>}
  </section>
}

export function OwnerDirectory(p:Props){
  const entries=directory(p.stations,p.world)
  const {id,query=''}=p.selection
  const term=query.trim().toLowerCase()
  const hits=entries.filter(e=>[e.category,e.group,e.level,e.label,e.note,e.record,...e.parts||[],
    ...e.connections?.attached.map(a=>a.label)||[],...e.connections?.fits.map(a=>a.label)||[]]
    .join(' ').toLowerCase().includes(term))
  if(term)hits.sort((a,b)=>Number(b.label.toLowerCase().includes(term))-Number(a.label.toLowerCase().includes(term)))
  const current=hits.find(e=>e.id===id)||hits[0]
  const categories=Array.from(new Set(entries.map(e=>e.category)))
  const active=current?.category||categories[0]
  const inCategory=entries.filter(e=>e.category===active)
  const inGroup=inCategory.filter(e=>e.group===current?.group)
  const inLevel=inGroup.filter(e=>e.level===current?.level)
  const choose=(id:string)=>p.select({id})
  const navigate=(category:string)=>choose(entries.find(e=>e.category===category)!.id)
  function picker(field:'group'|'level',list:Entry[]){
    const name=field==='group'?'Class':'Level'
    return <label>{name}<select aria-label={name} value={current[field]} onChange={event=>choose(list.find(e=>e[field]===event.target.value)!.id)}>
      {Array.from(new Set(list.map(e=>e[field]))).map(value=><option key={value}>{value}</option>)}
    </select></label>
  }
  return <>
    <div className="ownerMast">{p.identity}
    <div className="mobileCategory">
      <select aria-label="Category" value={active} onChange={e=>navigate(e.target.value)}>
        {categories.map(name=><option key={name}>{name}</option>)}
      </select>
      <span>{current?current.group+' / '+current.level:'Search'}</span>
    </div>
    </div>
    <div className="ownerGrid">
      <nav aria-label="Categories">{categories.map(c=><button key={c} type="button" aria-pressed={active===c}
        aria-current={active===c?'true':undefined} onClick={()=>navigate(c)}>{c}</button>)}</nav>
      <div className="ownerPane">
        <div className="ownerStatus"><span>{p.building} building</span> · {p.systems} active · ×{p.power.toFixed(2)} power<br/>Public Customer Door · {p.door}</div>
        <div className="ownerSearch"><Search size={18}/><input type="search" aria-label="Search all instruments, parts and systems"
          placeholder="Search parts and systems" value={query} onChange={event=>p.select({query:event.target.value})}/></div>
        {current?<><p className="ownerPath">{current.category} / {current.group} / {current.level}</p>
          <div className="ownerFilters">{picker('group',inCategory)}{picker('level',inGroup)}</div>
          {(term?hits:inLevel).length>1&&<label>{term?'Search results':'Instrument'} · {(term?hits:inLevel).length}
            <select aria-label="Instrument" value={current.id} onChange={event=>p.select({id:event.target.value,query})}>
              {(term?hits:inLevel).map(e=><option value={e.id} key={e.id}>{e.label}</option>)}
            </select></label>}
          <article aria-live="polite">
            <div><h2>{current.label}</h2><p>{current.note}</p></div>
            {current.station&&<button type="button" data-directory-open={current.station} aria-label={'Open '+current.label}
              onClick={()=>p.enter(current.station!,current.record)}>Open <ArrowRight size={16}/></button>}
          </article>
          {current.connections&&<Assembly key={current.id} links={current.connections} label={current.label} choose={choose}/>}
          {!!current.parts?.length&&<p>Attached parts · {current.parts.join(', ')}</p>}
          {current.id==='website'&&p.hosting}
        </>:<p role="status">No matches. <button type="button" onClick={()=>p.select({})}>Clear search</button></p>}
      </div>
    </div>
  </>
}
