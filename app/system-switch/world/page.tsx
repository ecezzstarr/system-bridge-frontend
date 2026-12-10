'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {useActiveFlameEvent} from '@/components/events/use-active-flame-event'
import {BurningRiverLiveWorld} from '@/components/events/burning-river-live-world'

/**
 * SYSTEM SWITCH is the container and gate of the permanent WEAVE Open World.
 * Burning River is Company Loop 1's EVENT taking place inside the world;
 * its identity does not replace or rename the Weave Open World itself.
 */
export default function WeaveOpenWorldPage(){
 const {user}=useAuth()
 const event=useActiveFlameEvent()
 const eventGround=event==='country-formation'||event==='self-upliftment'?event:undefined
 const role=user?.role||'visitor'
 const [carrierCode,setCarrierCode]=useState<string|null>(null)
 const [door,setDoor]=useState<string|null>(null)
 const [legionCode,setLegionCode]=useState<string|null>(null)
 const [fromSwitch,setFromSwitch]=useState(false)
 useEffect(()=>{
   const query=new URLSearchParams(window.location.search)
   const code=query.get('carrier')
   const doorSlug=query.get('door')
   const legion=query.get('legion')
   if(code&&/^[a-zA-Z0-9-]{1,40}$/.test(code))setCarrierCode(code)
   if(doorSlug&&/^[a-z0-9-]{1,160}$/i.test(doorSlug))setDoor(doorSlug)
   if(legion&&/^[a-zA-Z0-9_-]{1,80}$/.test(legion))setLegionCode(legion)
   setFromSwitch(query.get('via')==='system-switch')
 },[])
 return <main className="min-h-dvh bg-[#071324] text-white"
    data-weave-open-world="system-switch"
    data-system-switch-container="file-folder-world"
    data-company-loop-event={event}
    data-file-folder-open-world-entry={fromSwitch?'system-switch':'public'}
    data-system-switch-crossed={fromSwitch?'true':'false'}>
   <BurningRiverLiveWorld role={role} carrierCode={carrierCode} requestedDoor={door} legionCode={legionCode} returnHref={fromSwitch?'/system-switch':'/flame-event'} eventGround={eventGround}/>
   <nav aria-label="Company grounds" className="px-5 py-4 text-center">
    <Link href="/system-switch/world/company-domain" className="inline-block rounded-full border border-amber-200/40 px-5 py-3 text-amber-100">Explore the company domain</Link>
   </nav>
 </main>
}
