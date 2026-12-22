'use client'
import { useUsdValue } from '@/components/usd-value'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import {useKingdomIdentity} from '@/components/world/kingdom-theme-frame'
const ClientKingdomDashboardScene=dynamic(()=>import('@/components/world/client-kingdom-dashboard-scene'),{ssr:false})
import {
  Building2,
  CircleUserRound,
  Clapperboard,
  Landmark,
  Network,
  Route,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { WeaveLogo } from '@/components/weave-logo'
import { getRoleDistricts, type WeaveDistrictKey } from '@/lib/weave-role-districts'
import { useEnvironmentOrganizer } from '@/components/world/environment-organizer-provider'

export type WorldRole='client'|'bridger'|'agent'|'admin'

const COPY:Record<WorldRole,{
  eyebrow:string
  title:string
  subtitle:string
  centerHref:string
}> = {
  client:{
    eyebrow:'Dream Lovely · Client Department',
    title:'Your business. Your world.',
    subtitle:'Return to your File Folder, welcome customers and guide the next part of your business. Your districts connect you to the systems and support you need.',
    centerHref:'/client/presence',
  },
  bridger:{
    eyebrow:'Hope · Bridger Department',
    title:'Hope carries what WEAVE builds into human use.',
    subtitle:'WEAVE builds systems across the world. Hope works through unverified Prospect possibilities until a real response can become a Client relationship, Client ownership and practical use of those systems.',
    centerHref:'/bridger/presence',
  },
  agent:{
    eyebrow:'Stability · Agentic Department',
    title:'A small position inside one open world.',
    subtitle:'Presence gives orientation. Agent Work contains Agility, Electrolyte, Commission and Daisy Pastries.',
    centerHref:'/agent/presence',
  },
  admin:{
    eyebrow:'A Time · Administrations Department',
    title:'The institution in one organized world.',
    subtitle:'People, Finance, Operations, Workshops and Communication remain separate districts inside one Administrations world.',
    centerHref:'/admin/control-center',
  },
}

const ICON:Record<WeaveDistrictKey,typeof Route>={
  presence:CircleUserRound,
  position:Building2,
  bridge:Network,
  enterprise:Landmark,
  participation:Sparkles,
  administration:ShieldCheck,
}

const POSITIONS=[
  'left-[9%] top-[34%] sm:left-[15%]',
  'right-[7%] top-[34%] sm:right-[13%]',
  'left-[16%] top-[66%] sm:left-[22%]',
  'right-[13%] top-[66%] sm:right-[20%]',
  'left-[50%] top-[79%] -translate-x-1/2',
]

export function WeaveDashboardWorld({
  role,
  userName,
}:{
  role:WorldRole
  userName?:string|null
}){
  const usd = useUsdValue()
  const copy=COPY[role]
  const {identity:kingdom}=useKingdomIdentity()
  const {isVisible,orderFor}=useEnvironmentOrganizer()
  const hasRolePresence=role==='agent'||role==='bridger'||role==='client'
  const hasVideoStudio=role!=='admin'&&isVisible('/video-ad-studio')
  const hasImageStudio=role!=='admin'&&isVisible('/agent/creative')

  const districts=getRoleDistricts(role)
    .map(district=>({
      ...district,
      places:district.places
        .filter(place=>isVisible(place.href))
        .sort((a,b)=>orderFor(a.href)-orderFor(b.href)),
    }))
    .filter(district=>district.places.length>0)

  const centerDistrictKey=hasRolePresence?'presence':role==='admin'?'position':null
  const movementDistricts=centerDistrictKey
    ? districts.filter(district=>district.key!==centerDistrictKey)
    : districts

  return <section
    className="weave-dashboard-world relative min-h-[calc(100svh-3.5rem)] w-full overflow-x-clip bg-transparent sm:h-[calc(100dvh-3.8rem)] sm:min-h-[640px] sm:overflow-hidden"
    data-role-world={role}
    data-client-world={role==='client'?'open-territory':undefined}
    data-world-organization="presence-district-place"
    data-world-theme-source="shared-live-flame"
    data-client-kingdom-theme={role==='client'?kingdom?.theme:undefined}
  >
    {role==='client'&&kingdom&&<ClientKingdomDashboardScene tier={kingdom.tier}/>}
    <header className="pointer-events-none relative z-20 flex items-start justify-between gap-3 px-4 pb-2 pt-16 sm:absolute sm:inset-x-0 sm:top-10 sm:p-6">
      <div>
        <WeaveLogo size="sm"/>
        <p className="mt-2 text-[8px] font-black uppercase tracking-[.22em] text-sky-300">{role==='client'&&kingdom?kingdom.tier.toUpperCase()+' File Folder · Client Kingdom':copy.eyebrow+' · Open WEAVE World'}</p>
        <h1 className="mt-1 text-lg font-black text-white sm:text-2xl">{userName||copy.title}</h1>
        <p className="mt-1 hidden max-w-xl text-[9px] leading-4 text-slate-500 sm:block">{copy.subtitle}</p>
      </div>
      <div className="hidden border-r-2 border-emerald-300/40 pr-3 text-right sm:block">
        <p className="text-[7px] font-black uppercase tracking-[.16em] text-emerald-300">World order</p>
        <p className="mt-1 text-[10px] font-black text-white">PRESENCE → DISTRICT → PLACE</p>
      </div>
    </header>

    {role==='client'&&kingdom?.tier==='premium'&&<aside data-premium-client-account="verified-premium" className="relative z-30 mx-3 mt-3 rounded-3xl border border-[#d9ae69]/60 bg-[linear-gradient(130deg,rgba(8,8,11,.97),rgba(41,31,29,.95),rgba(10,10,14,.97))] p-5 text-[#f8ebd4] shadow-[0_25px_90px_rgba(0,0,0,.7)] sm:absolute sm:left-6 sm:top-32 sm:mx-0 sm:max-w-[26rem]">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-[#edc985]">Verified Premium · Private Client Estate</p>
      <h2 className="mt-2 text-2xl font-black leading-tight">Your business citadel</h2>
      <p className="mt-3 text-sm leading-6 text-[#e5d7c3]">A private estate for the enterprise you are building. Direct construction, acquire materials, operate commissioned systems and welcome customers through your Customer Door.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        {['Private 3D Citadel','Blueprint & Materials','Systems & Operations','Customer Door'].map(label=><div key={label} className="rounded-xl border border-[#b9955c]/35 bg-[#d4a75e]/[.06] p-3 text-[#f2dfbd]">{label}</div>)}
      </div>
      <Link href="/client/system-switch" className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-[#e6bf7d] px-4 text-sm font-black text-[#1b1414]">Enter Premium Private File Folder</Link>
      <p className="mt-3 text-xs leading-5 text-[#cbb99f]">Only recorded purchases, builds, systems and orders are shown as active.</p>
    </aside>}
    {role==='client'&&kingdom&&<div className="relative z-30 mx-3 mt-2 sm:absolute sm:bottom-[16%] sm:left-1/2 sm:mx-0 sm:-translate-x-1/2">
      <Link href="/client/system-switch" className="kingdom-identity-link inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 py-3 text-center text-xs font-black uppercase tracking-wider sm:w-auto" data-enter-client-kingdom="verified-file-folder">
        Enter {kingdom.tier.toUpperCase()} File Folder Kingdom
      </Link>
    </div>}
    <div
      className="relative z-20 mx-3 mt-4 flex min-h-[calc(100svh-13rem)] flex-col pb-[max(.75rem,env(safe-area-inset-bottom))] sm:hidden"
      data-mobile-role-world="full-height-travel-field"
      data-mobile-world-order="presence-district-place-service"
    >
      <Link
        href={copy.centerHref}
        data-role-presence-gate={role}
        className="weave-dashboard-position group mb-2 flex min-h-20 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,.16),inset_0_1px_0_rgba(255,255,255,.05)] backdrop-blur-xl"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.035]">
          <CircleUserRound className="h-5 w-5 text-white/80"/>
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block text-[10px] font-black uppercase tracking-[.12em] text-white">{hasRolePresence?'Presence':'Operating Center'}</span>
          <span className="mt-1 block text-[9px] leading-4 text-slate-400">{hasRolePresence?'Understand your position before movement':'Enter institutional control'}</span>
        </span>
      </Link>

      {hasImageStudio&&<Link href="/agent/creative" data-agent-creative-first-step={role==='agent'?'true':undefined} data-shared-image-studio={role} className="mb-3 flex min-h-20 w-full items-center gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/[.07] px-4 py-3">
        <Clapperboard className="h-6 w-6 shrink-0 text-amber-200"/>
        <span><span className="block text-xs font-black uppercase text-white">Image Studio · Shared WEAVE</span><span className="mt-1 block text-[10px] leading-4 text-slate-300">Create image advertisements free. Continue to the Video Studio for narrated productions and your position's displayed price.</span></span>
      </Link>}

      {hasRolePresence&&<Link href="/image-workshop" data-shared-advanced-image-workshop={role}
        className="mb-3 flex min-h-20 w-full items-center gap-3 rounded-2xl border border-cyan-300/25 bg-cyan-300/[.06] px-4 py-3">
        <Clapperboard className="h-6 w-6 shrink-0 text-cyan-200"/>
        <span><span className="block text-xs font-black uppercase text-white">WEAVE Image House · Original commercial artwork</span>
        <span className="mt-1 block text-[10px] leading-4 text-slate-300">Choose from 36 original samples, personalize and license finished customer artwork.</span></span>
      </Link>}

      <div className="my-2 border-y border-white/[.07] py-2">
        <p className="px-1 text-[8px] font-black uppercase tracking-[.14em] text-sky-300">Presence → District → Place</p>
      </div>

      {movementDistricts.map((district,index)=>{
        const DistrictIcon=ICON[district.key]
        const href=role==='client'?`/client/district/${district.key}`:`/district/${district.key}`
        return <Link
          key={'mobile-'+district.key}
          href={href}
          data-role-world-beacon={district.name}
          data-client-world-beacon={role==='client'?district.name:undefined}
          data-world-district={district.key}
          className="group flex min-h-20 w-full flex-1 items-center gap-3 border-b border-white/[.06] px-2 py-3"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.035] backdrop-blur-xl">
            <DistrictIcon className="h-4 w-4 text-white/75"/>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-black uppercase tracking-[.08em] text-white">{district.name}</span>
            <span className="mt-0.5 block text-[9px] leading-4 text-slate-400">{district.places.length} place{district.places.length===1?'':'s'} · {district.subtitle}</span>
            <span className="mt-1 block max-w-[30rem] text-[8px] leading-4 text-slate-500">{district.purpose}</span>
          </span>
          <span className="shrink-0 text-[10px] font-black text-cyan-200/70">{String(index+1).padStart(2,'0')}</span>
        </Link>
      })}

      {hasVideoStudio&&<div className="mt-3" data-mobile-world-service="after-movement">
        <div className="mb-2 border-y border-white/[.07] py-2">
          <p className="px-1 text-[8px] font-black uppercase tracking-[.14em] text-slate-500">Available after your position movement</p>
        </div>
        <Link
          href="/video-ad-studio"
          data-shared-video-ad-studio={role}
          className="group flex min-h-16 w-full items-center gap-3 rounded-2xl border border-fuchsia-300/15 bg-fuchsia-300/[0.04] px-4 py-3 backdrop-blur-xl"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-fuchsia-300/20 bg-fuchsia-300/[0.05]">
            <Clapperboard className="h-4 w-4 text-fuchsia-200"/>
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-[10px] font-black uppercase tracking-[.1em] text-white">Video Ad Studio</span>
            <span className="mt-1 block text-[9px] leading-4 text-slate-400">Commission quality video content for your business with System Switch.</span>
          </span>
        </Link>
      </div>}
    </div>

    <svg className="pointer-events-none absolute inset-0 hidden h-full w-full opacity-35 sm:block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M50 52 L17 37 M50 52 L83 37 M50 52 L24 69 M50 52 L78 69 M50 52 L50 81" fill="none" stroke="rgba(103,232,249,.38)" strokeWidth=".18" strokeDasharray="1.2 1.4"/>
      <circle cx="50" cy="52" r="1.3" fill="rgba(103,232,249,.75)"/>
    </svg>

    <Link
      href={copy.centerHref}
      data-role-presence-gate={role}
      className="group absolute left-1/2 top-[52%] z-20 hidden -translate-x-1/2 -translate-y-1/2 text-center sm:block"
    >
      <span className="weave-dashboard-position mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/12 bg-white/[0.045] shadow-[0_16px_46px_rgba(0,0,0,.18),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-xl transition group-hover:scale-105 group-hover:border-white/25">
        <CircleUserRound className="h-6 w-6 text-white/80"/>
      </span>
      <span className="mt-2 block text-[10px] font-black uppercase tracking-[.12em] text-white">{hasRolePresence?'Presence':'Operating Center'}</span>
      <span className="mt-1 block text-[8px] text-slate-500">{hasRolePresence?'Understand your position':'Enter institutional control'}</span>
    </Link>

    {hasImageStudio&&<Link href="/agent/creative" data-shared-image-studio={role}
      className="group absolute bottom-[14%] left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 border border-amber-300/25 bg-black/40 px-4 py-2.5 backdrop-blur-xl sm:flex">
      <Clapperboard className="h-4 w-4 text-amber-200"/>
      <span><span className="block text-[9px] font-black uppercase tracking-[.12em] text-white">Image Studio · Shared WEAVE</span><span className="mt-0.5 block text-[8px] text-slate-400">Create and download real artwork · Free</span></span>
    </Link>}
    {hasRolePresence&&<Link href="/image-workshop" data-shared-advanced-image-workshop={role}
      className="group absolute bottom-[20%] left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 border border-cyan-300/25 bg-black/40 px-4 py-2.5 backdrop-blur-xl sm:flex">
      <Clapperboard className="h-4 w-4 text-cyan-200"/>
      <span><span className="block text-[9px] font-black uppercase tracking-[.12em] text-white">WEAVE Image House · Commercial designs</span>
      <span className="mt-0.5 block text-[8px] text-slate-400">36 original samples · Sell finished customer artwork</span></span>
    </Link>}
    {hasVideoStudio&&<Link
      href="/video-ad-studio"
      data-shared-video-ad-studio={role}
      className="group absolute bottom-[7%] left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 border border-fuchsia-300/15 bg-black/30 px-4 py-2.5 backdrop-blur-xl sm:flex"
    >
      <Clapperboard className="h-4 w-4 text-fuchsia-200"/>
      <span><span className="block text-[9px] font-black uppercase tracking-[.12em] text-white">{role==='agent'?'Image + Video Studio':'Video Ad Studio'}</span><span className="mt-0.5 block text-[8px] text-slate-500">{role==='agent'?`Image free · Video max ${usd(1.5)}`:'Business video production · System Switch'}</span></span>
    </Link>}

    <div className="absolute inset-0 z-10 hidden sm:block">
      {movementDistricts.map((district,index)=>{
        const DistrictIcon=ICON[district.key]
        const href=role==='client'?`/client/district/${district.key}`:`/district/${district.key}`
        return <Link
          key={district.key}
          href={href}
          data-role-world-beacon={district.name}
          data-client-world-beacon={role==='client'?district.name:undefined}
          data-world-district={district.key}
          className={'group absolute '+POSITIONS[index%POSITIONS.length]+' flex max-w-[180px] items-center gap-2'}
        >
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.035] shadow-[0_12px_32px_rgba(0,0,0,.16),inset_0_1px_0_rgba(255,255,255,.05)] backdrop-blur-xl transition group-hover:scale-110 group-hover:border-white/25">
            <span className="absolute inset-[-5px] rounded-full border border-white/[0.055]"/>
            <DistrictIcon className="h-4 w-4 text-cyan-100"/>
          </span>
          <span className="min-w-0">
            <span className="block text-[9px] font-black uppercase tracking-[.08em] text-white sm:text-[11px]">{district.name}</span>
            <span className="mt-0.5 block text-[8px] leading-3 text-slate-500">{district.places.length} place{district.places.length===1?'':'s'} · {district.subtitle}</span>
          </span>
        </Link>
      })}
    </div>

    <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden border-l-2 border-sky-300/30 pl-3 sm:block">
      <p className="text-[7px] font-black uppercase tracking-[.18em] text-sky-300">Presence camera</p>
      <p className="mt-1 text-[9px] text-slate-500">Enter a district, then choose the place that performs the work.</p>
    </div>

  </section>
}
