'use client'

import { Riverfront } from './riverfront'
import { BurningRiverLiveWorld } from './burning-river-live-world'
import { CountryFormationEntrance } from './country-formation-entrance'
import {activeFlameEventName,useActiveFlameEvent} from './use-active-flame-event'

import Link from 'next/link'
import {ArrowLeft,ArrowRight,Flame} from 'lucide-react'
import {BurningRiverOfficialGateway} from '@/components/events/burning-river-official-gateway'
import {FlameEventFoodStore} from '@/components/events/flame-event-food-store'

/** Active loops are held in the shared world. The original Burning River event keeps its historical gateway. */
export function PublicFlameEventMobile({carrierCode=null}:{carrierCode?:string|null}){
 const event=useActiveFlameEvent()
 const carrierHref=carrierCode?`/carrier/food/${encodeURIComponent(carrierCode)}?checkout=1`:null
 if(event==='country-formation'||event==='self-upliftment')return <main data-public-flame-preview-world data-company-event={event}>
   <BurningRiverLiveWorld carrierCode={carrierCode} eventGround={event}/>
 </main>
 if(event==='pending')return <main data-public-flame-preview-world data-company-event={event}>
   <CountryFormationEntrance carrierCode={carrierCode} pending={event==='pending'} />
 </main>
 return <main className="min-h-dvh bg-[#05182a] text-white" data-public-flame-preview-world
   data-company-loop-one-event={event==='burning-river'?'burning-river':undefined} data-company-event={event}>
   <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/15 px-3 py-3">
     <Link href="/" className="inline-flex items-center gap-2 text-[10px] font-bold text-sky-100"><ArrowLeft className="h-4 w-4"/> Weave Homepage</Link>
     <Link href="/lifestyle" data-public-lifestyle-entry className="inline-flex min-h-10 items-center px-2 text-xs font-black text-amber-100">Lifestyle</Link>
     <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
       <Flame className="h-4 w-4"/> Flame Event · {activeFlameEventName[event]}
     </span>
   </div>
   {carrierHref&&<div className="flex flex-col gap-3 border-b border-amber-200/20 bg-[#0a2635] px-4 py-3 text-xs text-sky-100 sm:flex-row sm:items-center sm:justify-between" data-flame-event-carrier-arrival>
     <p>Weave Open World, reached through System Switch, contains the Client File Folder land. Food orders remain attributed to the Agent who brought you here.</p>
     <Link href={carrierHref} className="inline-flex min-h-10 shrink-0 items-center gap-2 font-black text-amber-200" data-flame-event-return-carrier><ArrowLeft className="h-4 w-4"/> Order through your Agent</Link>
   </div>}
   <Riverfront><Link href="/company-grounds">Explore Company Grounds <ArrowRight aria-hidden="true" size={16}/></Link></Riverfront>
   <BurningRiverOfficialGateway carrierCode={carrierCode}/>
   <FlameEventFoodStore carrierCode={carrierCode}/>
   <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-slate-200">
     <p>The image entrances lead to System Switch and the same real Client File Folder land. Public Customer Doors reveal only Client-published systems and offers.</p>
     <Link href="/system-switch/world#domains" className="inline-flex items-center gap-1.5 font-semibold text-amber-200">Enter Weave Open World <ArrowRight className="h-4 w-4"/></Link>
   </div>
 </main>
}
