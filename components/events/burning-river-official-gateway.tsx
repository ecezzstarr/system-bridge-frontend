'use client'
import { resources, resourceUrl } from '@/lib/environment-downloads'
import {useState} from 'react'
import Link from 'next/link'
import {WEAVE_WRITING} from '@/lib/weave-writing'
import {useActiveFlameEvent} from './use-active-flame-event'

/**
 * The official image already contains its four entrance buttons.
 * Place real, focusable controls over the button artwork instead of
 * repeating the image's content as a second text panel.
 * Coordinates are proportional to each approved image.
 */
const hotspotBase='absolute z-10 block rounded-lg bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-amber-100 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080e1c]'
const burningRiverHotspots={
 river:{left:'11%',top:'74.5%',width:'78%',height:'6.2%'},
 staff:{left:'6.2%',top:'81%',width:'28.2%',height:'6.7%'},
 visitor:{left:'36.4%',top:'81%',width:'27.7%',height:'6.7%'},
 customer:{left:'65.8%',top:'81%',width:'27.8%',height:'6.7%'},
}

const countryFormationHotspots={
 river:{left:'7%',top:'78.9%',width:'86%',height:'7.1%'},
 staff:{left:'6%',top:'87%',width:'27.5%',height:'11%'},
 visitor:{left:'36.5%',top:'87%',width:'27.1%',height:'11%'},
 customer:{left:'66%',top:'87%',width:'27.7%',height:'11%'},
}

const posters={
 'burning-river':{
   id:'bridge_of_radiance_flame_event_gateway.png',
   src:'/weave/flame-event/burning-river-crossing-official.webp',
   width:941,height:1672,hotspots:burningRiverHotspots,
   alt:'The Company of Time. Interaction in Motion presents The Weave of Presence: System Switch — Bridge of Radiance. The Scroll of Time and Continuity, Company Loop 1, Flame Event: Burning River. Gateway with four illustrated entrances.',
 },
 'country-formation':{
   id:'country-formation-crossing-official.webp',
   src:resourceUrl(resources.country),
   width:1024,height:1536,hotspots:countryFormationHotspots,
   alt:'The Weave of Presence Ltd. System Switch — Bridge of Radiance. The Scroll of Time and Continuity, Book Two, Company Loop 2: Country Formation, hosted by Rain and Dance. December 1, 2026 through February 28, 2027. Flame continues from Burning River. Gateway with four illustrated entrances.',
 },
}

export function BurningRiverOfficialGateway({
 staff=false,carrierCode=null,staffHref='/system-switch',staffLabel,artworkOnly=false,
}:{staff?:boolean;carrierCode?:string|null;staffHref?:string;staffLabel?:string;artworkOnly?:boolean}){
 const worldHref=carrierCode?'/system-switch/world?carrier='+encodeURIComponent(carrierCode):'/system-switch/world'
 const customerHref=worldHref+'#domains'
 const staffEntrance=staff?staffHref:'/login'
 const staffEntranceLabel=staffLabel??(staff?'Staff entrance: cross System Switch Gate':'Staff entrance: sign in')
 const event=useActiveFlameEvent()
 const poster=event==='burning-river'||event==='country-formation'?posters[event]:null
 const label=event==='country-formation'?'Enter Country Formation':event==='burning-river'?'Enter Burning River':'Enter Weave Open World'
 const [missingPoster,setMissingPoster]=useState<string|null>(null)
 const countryEntry=event==='country-formation'?true:undefined
 const imageOnly=artworkOnly&&(event==='country-formation'||event==='pending')
 return <section className="relative isolate overflow-hidden bg-[#080e1c] text-white"
   data-flame-official-gateway={poster?.id??"text-entrances"} data-company-event-gateway={event} data-country-artwork-only={imageOnly?'true':undefined}>
   <div className={imageOnly?'mx-auto grid min-h-[80svh] w-full place-items-center':'mx-auto max-w-[900px]'}>
     {!imageOnly&&<div className="mx-3 mt-3 rounded-xl border border-amber-100/25 bg-[#07182b]/90 px-4 py-3 text-left shadow-lg sm:mx-5" data-system-switch-public-before-crossing="true">
       <p className="text-sm font-bold text-amber-200">Before you cross · System Switch</p>
       <p className="mt-1 text-sm leading-6 text-sky-50">{WEAVE_WRITING.systemSwitch.introduction}</p>
       <p className="mt-1 text-xs leading-5 text-amber-100">{WEAVE_WRITING.systemSwitch.privacy}</p>
     </div>}
     {poster&&missingPoster!==poster.id?<div className="relative w-full" style={imageOnly?{maxWidth:`${100*poster.width/poster.height}svh`}:undefined} data-gateway-image-hotspots="approved-artwork">
       <img key={poster.id} src={poster.src} alt={poster.alt}
         width={poster.width} height={poster.height} loading="eager" decoding="async"
         onError={()=>setMissingPoster(poster.id)}
         className="block h-auto w-full" data-flame-approved-image="true"/>
       <Link href={worldHref} className={hotspotBase} style={poster.hotspots.river}
         aria-label={label} title={label}
         data-enter-burning-river="true" data-enter-country-formation={countryEntry} data-gateway-image-entrance="river"/>
       <Link href={staffEntrance} className={hotspotBase} style={poster.hotspots.staff}
         aria-label={staffEntranceLabel}
         title={staffLabel??"Staff Entrance"} data-gateway-image-entrance="staff"/>
       <Link href={worldHref} className={hotspotBase} style={poster.hotspots.visitor}
         aria-label="Visitor Entrance" title="Visitor Entrance"
         data-gateway-image-entrance="visitor"/>
       <Link href={customerHref} className={hotspotBase} style={poster.hotspots.customer}
           aria-label="Customer Door: browse commissioned Client Customer Doors in WEAVE Open World"
           title="Customer Door" data-gateway-image-entrance="customer"/>
     </div>:imageOnly&&event==='pending'?<div role="status" aria-label="Loading event artwork"/>:
     <nav aria-label="Event gateway entrances" className="grid gap-3 bg-[#0d1726] p-5 text-center text-sm font-semibold"
       data-gateway-fallback="true">
       <Link href={worldHref} data-enter-burning-river="true" data-enter-country-formation={countryEntry} className="rounded-lg border border-amber-200 p-4">{label}</Link>
       <Link href={staffEntrance} className="rounded-lg border border-amber-200/40 p-4">{staffLabel??'Staff Entrance'}</Link>
       <Link href={worldHref} className="rounded-lg border border-sky-200/40 p-4">Visitor Entrance</Link>
       <Link href={customerHref} className="rounded-lg border border-emerald-200/40 p-4">Customer Door</Link>
     </nav>}
   </div>
 </section>
}
