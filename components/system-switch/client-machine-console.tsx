'use client'

import Link from 'next/link'
import {ArrowRight, Globe2, LockKeyhole, Workflow} from 'lucide-react'
import WebsiteOperatingInstrument from './website-operating-instrument'
import {OperatingBay} from '@/components/world/operating-bay'
import {equipmentForm} from '@/lib/file-folder-equipment'
import type {MachineForm} from '@/lib/operating-machine'
import type {EquipmentRecord} from '@/lib/file-folder-equipment'

export type MachineStation='command'|'blueprints'|'materials'|'parts'|'formation'|'boost'|'systems'|'connections'|'flame'|'commerce'|'enterprise'|'library'|'sound'
type Station={key:MachineStation;label:string;equipment:EquipmentRecord;description:string;metric?:string}
type Props={name:string;fileNumber:string;tier:string;blueprints:number;inventory:number;building:number;systems:number;connections:number;doorState:string;buildPower:number;visible:(key:MachineStation)=>boolean;onEnter:(key:MachineStation)=>void;onTerritory:()=>void}

export default function ClientMachineConsole(p:Props){
 const stations:Station[]=[
  {key:'command',label:'Control room',equipment:{system_type:'operations_board'},description:'Business identity and private records'},
  {key:'blueprints',label:'Blueprint Foundry',equipment:{system_type:'planning_kit'},description:'Plan and inspect new systems',metric:p.blueprints+' blueprints'},
  {key:'materials',label:'Materials Depot',equipment:{item_key:'material_kit'},description:'Acquire required materials'},
  {key:'parts',label:'Build Parts',equipment:{item_key:'interface_module'},description:'Select compatible parts',metric:p.inventory+' pieces in inventory'},
  {key:'formation',label:'Formation Yard',equipment:{system_type:'enterprise_shell'},description:'Inspect builds and attach components',metric:p.building+' building'},
  {key:'boost',label:'Acceleration Bay',equipment:{item_key:'build_speed_boost'},description:'Optional compatible boosts'},
  {key:'systems',label:'Part Systems',equipment:{system_type:'integration_network'},description:'Open commissioned technologies',metric:p.systems+' active systems'},
  {key:'connections',label:'System connections',equipment:{system_type:'route_station'},description:'Review and connect real systems',metric:p.connections+' recorded connections'},
  {key:'flame',label:'Flame workspace',equipment:{system_type:'ai_service_desk'},description:'Owner-authorized assistance'},
  {key:'commerce',label:'Orders and earnings',equipment:{system_type:'payments_gateway'},description:'Real offers, settlement and fulfilment'},
  {key:'enterprise',label:'Enterprise and Legion',equipment:{system_type:'enterprise_hall'},description:'Manage the next level of work'},
  {key:'library',label:'Formation intelligence',equipment:{system_type:'learning_lab'},description:'Learning and reusable capabilities'},
  {key:'sound',label:'Sound Room',equipment:{system_type:'music_studio'},description:'Private premium atmosphere'},
 ]
 const visibleStations=stations.filter(s=>p.visible(s.key))
 const forms:Record<ReturnType<typeof equipmentForm>,MachineForm>={gateway:'gateway',interface:'console',data:'records',network:'network',power:'cycle',precision:'console',media:'media',automation:'flame',facility:'assembly',material:'logistics'}
 return <section className="ff-machine-console" aria-label="Your private mechanized File Folder" data-mechanized-owner-console>
  <div className="ff-machine-top"><img src="/weave-app-icons/presence-20261222-192.png" alt="Weave" width={54} height={54}/><div className="min-w-0"><p>WEAVE OF PRESENCE LTD · {p.tier.toUpperCase()}</p><h1>{p.name}</h1><p className="ff-machine-id">File Number: {p.fileNumber}</p></div><span className="ff-machine-lock"><LockKeyhole className="size-4"/>Private</span></div>
  <div className="ff-machine-metrics" aria-label="Recorded status"><div><b>{p.building}</b><span>Building</span></div><div><b>{p.systems}</b><span>Active systems</span></div><div><b>×{p.buildPower.toFixed(2)}</b><span>Build power</span></div><div><b>{p.doorState}</b><span>Customer Door</span></div></div>
  <div className="ff-machine-bed"><div className="ff-machine-section-title"><Workflow className="size-5"/><div><h2>Mechanized operating platform</h2><p>Blueprint → materials → assembly → systems → operations</p></div></div>
   <OperatingBay scope="file-folder" label="File Folder operating chamber" stations={visibleStations.map(s=>({id:s.key,name:s.label,form:forms[equipmentForm(s.equipment)],description:s.description,note:s.metric}))} onOpen={id=>p.onEnter(id as MachineStation)}/>
   <nav className="ff-machine-direct-rail" aria-label="Direct File Folder instruments">{visibleStations.map(s=><button key={s.key} type="button" data-machine-station={s.key} onClick={()=>p.onEnter(s.key)}><span>{s.label}{s.metric&&<small>{s.metric}</small>}</span><ArrowRight className="size-4 shrink-0"/></button>)}</nav>
  </div>
  <div className="ff-machine-host"><div className="ff-machine-section-title"><Globe2 className="size-5"/><div><h2>Publish and host</h2><p>Make authorized systems public without exposing your operating records.</p></div></div><WebsiteOperatingInstrument fileNumber={p.fileNumber}/><div className="ff-machine-links mt-3">
   <Link href="/client/system-store">System Store release <ArrowRight className="size-4"/></Link><Link href="/market">Public Customer Market <ArrowRight className="size-4"/></Link>
  </div></div>
  <button type="button" className="ff-machine-secondary" onClick={p.onTerritory}>Explore original territory view</button>
 </section>
}
