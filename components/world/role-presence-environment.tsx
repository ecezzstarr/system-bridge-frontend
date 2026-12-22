'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CircleUserRound, Globe2, Share2 } from 'lucide-react'
import { useAuth } from '@/lib/auth-provider'
import { FLAME_EVENT_INTRO } from '@/lib/weave-event'
import { placeThroughSystemSwitch } from '@/lib/system-switch-role-place'
import { useEnvironmentOrganizer } from '@/components/world/environment-organizer-provider'

type PresenceRole='agent'|'bridger'|'client'

const COPY:Record<PresenceRole,{
  eyebrow:string
  title:string
  detail:string
  loop:string
  worldHref:string
}> = {
  agent:{
    eyebrow:'Agent Presence',
    title:'Know the position before movement.',
    detail:'Stability is WEAVE’s practical work with people and their physical environment. Agents sell and distribute company products available to their operation, deliver approved services, take released physical jobs and participate in other authorized company work. Food products such as Agility, Electrolyte, Ember and Daisy Pastries are examples. Client work belongs to a separate accepted Legion position; qualifying attached Bridger prospect and File Folder commissions are separately verified.',
    loop:'Agent Work → approved product, service or physical job → actual work and verified record; attached Bridger activity → qualifying commission',
    worldHref:'/agent/dashboard',
  },
  bridger:{
    eyebrow:'Hope · Bridger Presence',
    title:'You are Hope working in the field.',
    detail:'Hope introduces WEAVE digital File Folders and cloud-based operating systems to interested people worldwide, including Europe. Use Prospect Market, Email Outreach, Number Bay and Bridge AI to attempt real human contact. Prospect candidates are unverified until a response; guide interested people to informed, verified Client ownership and continue supporting them.',
    loop:'Prospect candidate → respectful digital contact → real response → File Folder explanation → verified Client crossing',
    worldHref:'/bridger/dashboard',
  },
  client:{
    eyebrow:'Client Presence',
    title:'Your File Folder is the center of your Client world.',
    detail:'The Client position owns its operating environment. System Switch opens the File Folder; funds and records support the work; human support helps the Client continue without taking ownership of the Client world.',
    loop:'Presence → System Switch → File Folder → build → activate → operate',
    worldHref:'/client/dashboard',
  },
}

function homeFor(role?:string|null){
  if(role==='agent')return '/agent/dashboard'
  if(role==='bridger')return '/bridger/dashboard'
  if(role==='client')return '/client/dashboard'
  if(role==='admin')return '/admin/dashboard'
  return '/dashboard'
}

export function RolePresenceEnvironment({role}:{role:PresenceRole}){
  const {user,isInitialized,isLoading}=useAuth()
  const router=useRouter()
  const {isVisible}=useEnvironmentOrganizer()
  const copy=COPY[role]
  const hasReferralMovement=role==='agent'||role==='bridger'

  useEffect(()=>{
    if(!isInitialized||isLoading||!user)return
    if(user.role!==role)router.replace(homeFor(user.role))
  },[isInitialized,isLoading,user,role,router])

  if(!isInitialized||isLoading||!user||user.role!==role){
    return <div className="flex min-h-[520px] items-center justify-center" data-environment-pending="true">
      <div className="text-center">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border border-sky-200/15 border-t-sky-200 motion-reduce:animate-none"/>
        <p className="mt-3 text-[9px] font-black uppercase tracking-[.18em] text-sky-200">{role==='bridger'?'Hope · Restoring Bridger Presence':'Restoring Presence'}</p>
      </div>
    </div>
  }

  const eventHref=role==='client'?'/client/event':'/event'
  return <main className="relative min-h-[calc(100svh-7rem)] overflow-x-clip sm:min-h-[calc(100dvh-7rem)]" data-role-presence={role}>
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(56,189,248,.09),transparent_24%),radial-gradient(circle_at_50%_72%,rgba(16,185,129,.05),transparent_34%)]"/>
    <div className="pointer-events-none absolute left-1/2 top-[18%] h-[68%] w-px -translate-x-1/2 bg-gradient-to-b from-sky-300/0 via-sky-300/20 to-emerald-300/0"/>

    <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 md:px-7 md:pt-14">
      <header className="mx-auto max-w-3xl text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-sky-200/20 bg-sky-300/[.05] shadow-[0_0_42px_rgba(56,189,248,.12)]">
          <CircleUserRound className="h-6 w-6 text-sky-100"/>
        </div>
        <p className="mt-4 text-[9px] font-black uppercase tracking-[.22em] text-sky-300">{copy.eyebrow}</p>
        <h1 className="mt-2 text-2xl font-black text-white md:text-4xl">{user.name||copy.title}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-400">{copy.detail}</p>
        <p className="mt-4 text-[10px] font-black uppercase tracking-[.12em] text-emerald-200">{copy.loop}</p>
      </header>

      <section className="mx-auto mt-8 max-w-3xl border-y border-amber-300/20 bg-amber-300/[.035] px-4 py-4 text-center" data-company-loop-training="true">
        <p className="text-[9px] font-black uppercase tracking-[.2em] text-amber-200">{FLAME_EVENT_INTRO.name} · {FLAME_EVENT_INTRO.period}</p>
        <p className="mt-2 text-xs leading-6 text-slate-300">{FLAME_EVENT_INTRO.summary}</p>
        <p className="mt-2 text-xs leading-6 text-slate-400">{FLAME_EVENT_INTRO.next}</p>
      </section>

      <div className="mx-auto mt-10 flex max-w-3xl flex-wrap items-center justify-center gap-3">
        <Link href={copy.worldHref} data-presence-output={'Open '+role+' WEAVE world'} className="inline-flex items-center gap-2 border-y border-sky-200/15 px-4 py-3 text-[10px] font-black uppercase tracking-[.12em] text-sky-100 transition hover:border-sky-200/35">
          <Globe2 className="h-4 w-4"/>{role==='bridger'?'Open Hope work desk':role==='agent'?'Open Stability work desk':'Open Dream Lovely work desk'}<ArrowRight className="h-3.5 w-3.5"/>
        </Link>
        {role!=='bridger'&&isVisible(eventHref)&&<Link href={eventHref} className="inline-flex min-h-11 items-center px-3 text-sm underline">Company event</Link>}
        {hasReferralMovement&&isVisible('/referrals')&&<Link href="/referrals" data-presence-output="Open Referral Movement" className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/[.06] px-4 py-3 text-[10px] font-black uppercase tracking-[.12em] text-emerald-100 transition hover:bg-emerald-400/[.1]">
          <Share2 className="h-4 w-4"/>Referral Movement · ₦500<ArrowRight className="h-3.5 w-3.5"/>
        </Link>}
      </div>

      {hasReferralMovement&&<section className="mx-auto mt-7 max-w-3xl border-y border-emerald-300/15 bg-emerald-400/[.025] px-4 py-4" data-core-function="referral-movement">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-[8px] font-black uppercase tracking-[.18em] text-emerald-300">Core function</p><p className="mt-1 text-sm font-black text-white">Carry people into WEAVE through your referral identity.</p></div>
          <p className="text-xs font-black text-emerald-200">₦500 / verified Agent or Bridger</p>
        </div>
      </section>}


    </section>
  </main>
}