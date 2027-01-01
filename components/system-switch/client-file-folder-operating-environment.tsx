'use client'
import { UsdValue } from '@/components/usd-value'
import { displayCurrencyName } from '@/lib/flame-coin'
import { buildFormationProgress } from '@/lib/file-folder-world-runtime'
import { quoteFileFolderBlueprint } from '@/lib/file-folder-build-quote'
import { institutionalArchetype } from '@/lib/file-folder-institutional-visual'
import { BuiltSystemRuntime } from './built-system-runtime'
import ModuleInboxIntake from './module-inbox-intake'
import { systemOperationalEvidence } from '@/lib/file-folder-capability-graph'
import { FlameInfrastructureCore } from '@/components/flame-infrastructure-core'
import { visiblePoll } from '@/lib/visible-poll'
import {refreshOwnerSnapshot,refreshFolderInstruments} from '@/lib/file-folder-owner-refresh'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  Eye,
  Hammer,
  Headphones,
  Home,
  Layers3,
  Plus,
  Store,
  Wallet,
} from 'lucide-react'
import Link from 'next/link'
import FileFolderOpenWorld from '@/components/system-switch/file-folder-open-world'
import {resolveFileFolderAppearance} from '@/lib/file-folder-world-presets'
import ClientWorkshopWorld from '@/components/system-switch/client-workshop-world'
import EnterpriseDreamPanel from '@/components/system-switch/enterprise-dream-panel'
import ClientGrowthWorld from '@/components/system-switch/client-growth-world'
import { ClientPremiumDJ } from '@/components/system-switch/client-premium-dj'
import { ClientBridgeAiSupport } from '@/components/system-switch/client-bridge-ai-support'
import FileFolderPresenceContinuity from '@/components/system-switch/file-folder-presence-continuity'
import type {DirectorySelection} from './owner-directory'
import ClientMachineConsole,{type MachineStation} from './client-machine-console'
import { getClientToken } from '@/lib/client-auth'
import { useEnvironmentOrganizer } from '@/components/world/environment-organizer-provider'
import { WEAVE_AI_FILE_FOLDERS, type AiFileFolderIdentity } from '@/lib/file-folder-multiplayer-world'

type Surface = 'command' | 'builds' | 'business' | 'enterprise' | 'sound'

type Props = {
  data: any
}

const previewModules: Record<string, string[]> = {
  operations_board: ['Intake', 'Priorities', 'Assignments', 'Decision record'],
  research_room: ['Question intake', 'Sources', 'Findings', 'Decision output'],
  service_workflow: ['Request intake', 'Process stages', 'Responsibility', 'Completion record'],
  customer_door: ['Public offer', 'Customer request', 'Order record', 'Fulfilment movement'],
  data_room: ['Data intake', 'Structured records', 'Search', 'Reusable output'],
  enterprise_shell: ['People', 'Operations', 'Records', 'Enterprise modules'],
  integration_network: ['Connected systems', 'Transfer rules', 'Event record', 'Shared output'],
  crypto_exchange_workshop: ['Market view', 'Buy / sell movement', 'Holdings', 'Order record'],
  ai_service_desk: ['Question intake', 'AI assistance', 'Human handoff', 'Support record'],
  commerce_storefront: ['Offers', 'Customers', 'Orders', 'Fulfilment'],
  payments_gateway: ['Payment request', 'Instructions', 'Settlement record', 'Reconciliation'],
  campaign_system: ['Audience', 'Message', 'Response', 'Follow-up'],
  learning_lab: ['Lessons', 'Exercises', 'Progress', 'Completion record'],
  operations_suite: ['Teams', 'Tasks', 'Approvals', 'Recurring operations'],
  mobile_service_app: ['Account', 'Request', 'Notification', 'Continuing service'],
  intelligence_lab: ['Research intake', 'Analysis', 'Knowledge record', 'Reusable intelligence'],
  marketplace_network: ['Sellers', 'Offers', 'Buyers', 'Orders'],
  route_station: ['Connected systems', 'Routes', 'Movement records', 'Throughput'],
  creator_booth: ['Program ideas', 'Production notes', 'Publishing queue', 'Media records'],
  broadcast_studio: ['Programs', 'Schedule', 'Production control', 'Broadcast preparation'],
  animation_studio: ['3D scene stage', 'Textured materials', 'Movement keyframes', 'Film recording'],
  music_studio: ['Word arrangement', 'Self & Environment tracks', 'Loop pattern', 'Recording & master WAV'],
  streaming_gate: ['Public channel', 'Live source', 'Audience entry', 'Replay movement'],
  media_network: ['Programming', 'Distribution', 'Audience', 'Media routes'],
  enterprise_door: ['Public enterprise entrance', 'Identity', 'Systems', 'Customer paths'],
  enterprise_hall: ['Headquarters', 'Public hall', 'Participants', 'Enterprise records'],
  legion_quarters: ['Legions', 'Functions', 'Capacity', 'Participation'],
  operations_command: ['Operations', 'Approvals', 'Coordination', 'Recurring movement'],
  enterprise_treasury: ['Budgets', 'Allocations', 'Revenue records', 'Controls'],
  distribution_network: ['Routes', 'Distribution', 'Destinations', 'Movement records'],
  enterprise_operating_system: ['Functions', 'Participants', 'Approvals', 'Institutional records'],

  clinic_operations: ['Non-clinical request intake','Administrative schedule plans','Room and staff coordination','Action records'],
  hospital_operations_hub: ['Administrations departments','Maintenance work orders','Operational review','Institutional records'],
  public_health_coordination: ['Program planning','Service demand summaries','Human approvals','Reporting drafts'],
  medicine_supply_planning: ['Supply inventory plans','Replenishment tasks','Supplier review','Approval records'],
  public_services_portal: ['Public service request plans','Casework queues','Review and response','Publication approval'],
  municipal_operations: ['Departments','Local service queues','Resource coordination','Decision log'],
  national_systems_architecture: ['Agency architecture plans','Responsibilities','Access boundary reviews','Integration contracts'],
  public_audit_office: ['Accountability checklists','Evidence reviews','Public report drafts','Human sign-off'],
  municipal_market_hall: ['Vendor space plans','Market operations','Service complaints','Stall inventory'],
  agriculture_supply_network: ['Farm activity plans','Supply inventory','Distribution schedules','Work reports'],
  transport_coordination: ['Route plans','Fleet checklists','Work orders','Safety review records'],
  education_campus_system: ['Campus administration','Timetable plans','Staff work queues','Learning program records'],
  utility_service_operations: ['Asset inventory plans','Maintenance queues','Inspections','Outage drill plans'],
  emergency_preparedness_centre: ['Exercise planning','Resource checklists','Human escalation','After-action reviews'],
  civic_identity_architecture: ['Identity design','Access policy planning','Consent reviews','Security assessment'],

}

function systemModules(systemType?: string) {
  return previewModules[String(systemType || '')] || ['Input', 'Working function', 'Persistent record', 'Output']
}

function formatDate(value?: string | null) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not recorded'
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function buildProgress(build: any, now: number) {
  return buildFormationProgress(build,now)
}

function buildDepth(progress: number) {
  if (progress < 12) return { label: 'Blueprint', layer: 1, detail: 'System purpose is fixed; formation has begun.' }
  if (progress < 38) return { label: 'Foundation', layer: 2, detail: 'The structural core is taking authority over the blueprint.' }
  if (progress < 68) return { label: 'Structure', layer: 3, detail: 'Working functions are becoming a usable technology.' }
  if (progress < 90) return { label: 'Integration', layer: 4, detail: 'Parts, functions and routes are being woven into one capability.' }
  return { label: 'Commissioning', layer: 5, detail: 'The technology is being verified for real movement and connection.' }
}

const BUILD_LADDER = [
  { label:'Blueprint', detail:'Name the capability and choose the system that can carry it.' },
  { label:'Foundation', detail:'Commit the required material and establish the structural core.' },
  { label:'Structure', detail:'Functions become technology as formation progresses through time.' },
  { label:'Integration', detail:'Install parts, verification, AI capability and system connections.' },
  { label:'Commissioning', detail:'Commission the finished technology for real people, movement and connected systems.' },
  { label:'Live operation', detail:'Operate it, connect it, record its movement and weave it into larger capability.' },
]

function PreviewFrame({ blueprint, label = 'Design preview', onBuild }: { blueprint: any; label?: string; onBuild?: () => void }) {
  const modules = systemModules(blueprint?.system_type)
  const priceQuote=blueprint?quoteFileFolderBlueprint(blueprint):null
  if (!blueprint) {
    return (
      <div className="rounded-3xl border border-dashed border-white/10 bg-black/20 p-8 text-sm text-slate-500">
        Select a blueprint to inspect the system before construction.
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-violet-300/15 bg-[#050817]">
      <div className="border-b border-white/10 bg-violet-400/[0.05] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.24em] text-violet-300">{label}</p>
            <h3 className="mt-2 text-xl font-black text-white">{blueprint.name || blueprint.title}</h3>
            <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-400">
              {blueprint.description || blueprint.purpose || 'A WEAVE system formed from this Client File Folder.'}
            </p>
          </div>
          <span className="rounded-full border border-amber-300/15 bg-amber-400/5 px-3 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-amber-200">
            Not live yet
          </span>
        </div>
      </div>
      {priceQuote&&<div data-client-blueprint-preview-price className="border-b border-amber-200/20 bg-amber-300/[.04] px-5 py-4 text-xs leading-6 text-amber-100">
        <p className="font-black">Acquire &amp; Build Price</p>
        {priceQuote.priceAvailable
          ? <p>Required materials: {priceQuote.materialRequired} × {priceQuote.materialName} · Total kit cost <UsdValue trx={priceQuote.requiredMaterialCost} /></p>
          : <p role="alert">Required kit price unavailable. Administrations must publish the missing material.</p>}
        <p>Starting the build has no separate fee after the required kit is acquired. Check your owned kit balance in Blueprint Foundry.</p>
      </div>}
      <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {modules.map((module, index) => (
          <div key={module} className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
            <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-600">Function {index + 1}</p>
            <p className="mt-2 text-sm font-bold text-white">{module}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[10px] leading-5 text-slate-500">
          Preview only. It shows the intended operating shape before construction; it does not claim live users, transactions, activity or results.
        </p>
        {onBuild && <button onClick={onBuild} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-violet-500 px-4 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-white">Continue into build workspace <ArrowRight className="h-3.5 w-3.5"/></button>}
      </div>
    </div>
  )
}

function LiveSystemCard({ system, onEnter }: { system: any; onEnter?: () => void }) {
  const entries = Array.isArray(system.entries) ? system.entries : []
  const completed = entries.filter((entry: any) => entry.status === 'done').length
  const open = entries.filter((entry: any) => entry.status !== 'done').length
  const state = entries.length > 0 ? 'In use' : 'Ready for first movement'
  const appliedParts = Array.isArray(system.configuration?.appliedParts)
    ? system.configuration.appliedParts.filter((part: any, index: number, parts: any[]) => {
        const key = String(part?.item_key || part?.name || index)
        return parts.findIndex((candidate: any, candidateIndex: number) => String(candidate?.item_key || candidate?.name || candidateIndex) === key) === index
      })
    : []

  return (
    <div className="rounded-2xl border border-emerald-300/15 bg-emerald-400/[0.035] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-300">Live system</p>
          <h4 className="mt-1 text-base font-black text-white">{system.title}</h4>
          <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-slate-500">
            {String(system.system_type || 'system').replaceAll('_', ' ')}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-400/5 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {state}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-white/5 bg-black/20 p-3">
          <p className="text-[8px] uppercase tracking-wider text-slate-600">Records</p>
          <p className="mt-1 text-lg font-black text-white">{entries.length}</p>
        </div>
        <div className="rounded-xl border border-white/5 bg-black/20 p-3">
          <p className="text-[8px] uppercase tracking-wider text-slate-600">Open</p>
          <p className="mt-1 text-lg font-black text-white">{open}</p>
        </div>
        <div className="rounded-xl border border-white/5 bg-black/20 p-3">
          <p className="text-[8px] uppercase tracking-wider text-slate-600">Done</p>
          <p className="mt-1 text-lg font-black text-white">{completed}</p>
        </div>
      </div>
      {appliedParts.length > 0 && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
          <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-600">Built with</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {appliedParts.map((part:any,index:number)=>(
              <span key={part.item_key + ':' + index} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[9px] text-slate-300">{part.name || part.item_key}</span>
            ))}
          </div>
        </div>
      )}
      <p className="mt-4 text-[10px] leading-5 text-slate-500">
        Activated {formatDate(system.activated_at)}. Operation shown here is based on recorded File Folder entries, not simulated traffic.
      </p>
      {onEnter && <button onClick={onEnter} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-2.5 text-[10px] font-black uppercase tracking-[0.14em] text-emerald-100">Enter hosted system <ArrowRight className="h-3.5 w-3.5"/></button>}
    </div>
  )
}

function HostedSystem({
  system,
  onClose,
  onWorldChange,
  onRefreshRequests,
  onNavigate,
  connections,
  events,
}: {
  system: any
  onClose: () => void
  onWorldChange: (world: any) => void
  onRefreshRequests: () => Promise<boolean>
  onNavigate: (surface: 'business' | 'enterprise') => void
  connections: unknown
  events: unknown
}) {
  const modules = systemModules(system.system_type)
  const evidence=systemOperationalEvidence(system,connections,events)
  const institution=Boolean(institutionalArchetype(String(system.system_type||'')))
  const [moduleKey,setModuleKey]=useState(modules[0] || 'Operation')
  const [title,setTitle]=useState('')
  const [body,setBody]=useState('')
  const [busy,setBusy]=useState('')
  const [message,setMessage]=useState('')

  const entries = Array.isArray(system.entries) ? system.entries : []
  const moduleEntries = entries.filter((entry:any)=>{
    const recordedModule = entry.metadata?.moduleKey || entry.entry_type
    return recordedModule === moduleKey || (!entry.metadata?.moduleKey && entry.entry_type === system.system_type)
  })

  const act=async(payload:any,key:string)=>{
    setBusy(key)
    setMessage('')
    try{
      const token=getClientToken()
      const response=await fetch('/api/client/file-folder-world',{
        method:'POST',
        headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
        body:JSON.stringify(payload),
      })
      const result=await response.json()
      if(!response.ok||result.success!==true)throw new Error(result.error||'System movement failed')
      if(result.world)onWorldChange(result.world)
      setMessage('Recorded in the live system.')
      return true
    }catch(error:any){
      setMessage(error?.message||'System movement failed')
      return false
    }finally{
      setBusy('')
    }
  }

  const add=async()=>{
    if(!title.trim())return
    const submittedTitle=title
    const submittedBody=body
    const saved=await act({
      action:'add_system_entry',
      system_id:system.id,
      module_key:moduleKey,
      title:submittedTitle.trim(),
      body:submittedBody.trim(),
    },'add')
    if(saved){
      setTitle(current=>current===submittedTitle?'':current)
      setBody(current=>current===submittedBody?'':current)
    }
  }

  return (
    <section className="weave-system-depth overflow-hidden rounded-3xl border border-emerald-300/15 bg-[#020b0c]">
      <header className="border-b border-white/10 bg-[radial-gradient(circle_at_10%_0%,rgba(52,211,153,.13),transparent_34%)] p-5 md:p-6">
        <button onClick={onClose} className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-slate-300"><ChevronLeft className="h-3.5 w-3.5"/>Build + Systems</button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="weave-word-presence text-[9px] font-black uppercase tracking-[0.22em] text-emerald-300">{institution?'Institutional planning system · Client-owned':'Hosted live inside this File Folder'}</p>
            <h2 className="mt-2 text-2xl font-black text-white">{system.title}</h2>
            <p className="mt-2 text-xs uppercase tracking-[0.12em] text-slate-400">{String(system.system_type||'system').replaceAll('_',' ')} · activated {formatDate(system.activated_at)}</p>
          </div>
          <div className="rounded-2xl border border-emerald-300/15 bg-emerald-400/5 px-4 py-3 text-right">
            <p className="text-[8px] font-black uppercase tracking-[0.16em] text-emerald-300">Runtime</p>
            <p className="mt-1 text-sm font-black text-white">{institution?'Planning': 'Live'} · {entries.length} records</p>
          </div>
        </div>
      </header>

      {system.system_type==='music_studio'&&<div className="border-b border-cyan-300/15 bg-cyan-300/[.04] p-5"><p className="mb-3 text-xs text-slate-300">The Music Studio has been constructed and activated. Compose sound loops, record your voice, weave words into beat cues, and hear Self and Environment in musical conversation.</p><Link className="inline-flex rounded-xl bg-cyan-300 px-5 py-3 text-xs font-bold text-slate-950" href="/music-workshop">Enter Music Studio →</Link></div>}
      {system.system_type==='animation_studio'&&<div className="border-b border-cyan-300/15 bg-cyan-300/[.04] p-5"><p className="mb-3 text-xs text-slate-300">The Animation Workshop is operational. Open the interactive 3D timeline to produce a film, assign a movement path, direct camera shots and record real movie footage.</p><Link className="inline-flex rounded-xl bg-cyan-300 px-5 py-3 text-xs font-bold text-slate-950" href="/animation-workshop">Enter Animation Movie Workshop →</Link></div>}
      {institution&&<p role="note" className="border-b border-amber-300/15 bg-amber-300/[.045] px-5 py-3 text-[11px] leading-5 text-amber-100">This is a Client-owned administrative planning and records workspace. Do not enter patient details, identity credentials, emergency calls or other sensitive operational data. A constructed blueprint is not official authorization, clinical certification or production deployment.</p>}
      <div className="border-b border-amber-200/15 p-4" data-system-operational-evidence="true">
        <FlameInfrastructureCore compact state="linked" detail="System workspace · recorded operational evidence"/>
        {evidence&&<div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs text-amber-100">
          {[
            ['Pending work',evidence.pendingWork],['Completed work',evidence.completedWork],
            ['Incoming active routes',evidence.incomingActive],['Outgoing active routes',evidence.outgoingActive],
            ['Awaiting adapters',evidence.pendingAdapters],['Recent received inbox',evidence.receivedInbox],
          ].map(([label,value])=><div key={String(label)} className="rounded-lg border border-amber-200/20 bg-white/5 p-3"><span className="block text-lg font-semibold tabular-nums">{value??'—'}</span>{label}</div>)}
          <p className="col-span-full text-[11px] leading-5 text-slate-400">Snapshot records only. Received events do not establish processing, fulfillment or settlement. A dash means not retrieved or not applicable.</p>
        </div>}
      </div>
      {system.system_type==='operations_board'&&<ModuleInboxIntake systemId={system.id} events={events} onWorldChange={onWorldChange} onRefresh={onRefreshRequests} onOrders={()=>onNavigate('business')}/>}
      <BuiltSystemRuntime key={system.id} system={system} onNavigate={onNavigate} busy={Boolean(busy)}
        onToggle={entry=>void act({action:'toggle_system_entry',entry_id:entry.id,status:entry.status==='done'?'open':'done'},entry.id)} />
      <div className="grid lg:grid-cols-[240px_1fr]">
        <aside className="border-b border-white/10 bg-black/20 p-3 lg:border-b-0 lg:border-r">
          <p className="px-2 pb-2 text-[8px] font-black uppercase tracking-[0.18em] text-slate-500">System functions</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {modules.map(module=>{
              const count=entries.filter((entry:any)=>(entry.metadata?.moduleKey||entry.entry_type)===module).length
              const active=moduleKey===module
              return <button key={module} onClick={()=>setModuleKey(module)} className={`rounded-xl border p-3 text-left ${active?'border-emerald-300/25 bg-emerald-400/10':'border-white/5 bg-white/[0.02]'}`}>
                <p className="text-[10px] font-black text-white">{module}</p>
                <p className="mt-1 text-[8px] text-slate-500">{count} recorded movements</p>
              </button>
            })}
          </div>
        </aside>

        <div className="p-4 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-300">Operating function</p>
              <h3 className="mt-1 text-xl font-black text-white">{moduleKey}</h3>
              <p className="mt-1 text-xs text-slate-400">Real-life activity recorded here remains attached to this live Client system.</p>
            </div>
            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[9px] font-black text-slate-300">{moduleEntries.length} records</span>
          </div>

          <div className="mt-5 space-y-2">
            {moduleEntries.length===0&&<p className="rounded-2xl border border-dashed border-white/10 p-5 text-sm text-slate-400">No movement recorded in this function yet. The system is live and ready for its first real activity.</p>}
            {moduleEntries.map((entry:any)=><div key={entry.id} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/20 p-4">
              <button
                onClick={()=>void act({action:'toggle_system_entry',entry_id:entry.id,status:entry.status==='done'?'open':'done'},entry.id)}
                disabled={busy===entry.id}
                className={`ff-entry-toggle mt-0.5 h-5 w-5 min-h-0 min-w-0 rounded-full border ${entry.status==='done'?'border-emerald-300 bg-emerald-300':'border-slate-500'}`}
                aria-label={entry.status==='done'?'Reopen record':'Mark record complete'}
              />
              <div className="min-w-0">
                <p className={`text-sm font-black ${entry.status==='done'?'text-slate-500 line-through':'text-white'}`}>{entry.title}</p>
                {entry.body&&<p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-400">{entry.body}</p>}
              </div>
            </div>)}
          </div>

          <div className="mt-5 rounded-2xl border border-emerald-300/10 bg-emerald-400/[0.025] p-4">
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-300">Record new real activity</p>
            <div className="mt-3 grid gap-2">
              <input value={title} onChange={event=>setTitle(event.target.value)} placeholder={`What happened in ${moduleKey}?`} className="rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-semibold text-white outline-none"/>
              <textarea value={body} onChange={event=>setBody(event.target.value)} rows={3} placeholder="Details, result, next action or real-world record…" className="resize-none rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none"/>
              <button onClick={()=>void add()} disabled={!title.trim()||busy==='add'} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-[10px] font-black uppercase tracking-[0.14em] text-slate-950 disabled:opacity-40"><Plus className="h-4 w-4"/>{busy==='add'?'Recording…':'Record in live system'}</button>
            </div>
            {message&&<p className="mt-3 text-xs font-bold text-emerald-200">{message}</p>}
          </div>
        </div>
      </div>
    </section>
  )
}

export default function ClientFileFolderOperatingEnvironment({ data }: Props) {
  const { isVisible, orderFor, ready } = useEnvironmentOrganizer()
  const [surface, setSurface] = useState<Surface>('command')
  const [selection,setSelection]=useState<DirectorySelection>({})
  const [instrument,setInstrument]=useState<string>()
  const [machineStation,setMachineStation]=useState<MachineStation>('command')
  const [panelOpen, setPanelOpen] = useState(false)
  const returning=useRef(false)
  useEffect(()=>{
    if(panelOpen){
      returning.current=true
      document.querySelector<HTMLButtonElement>('.ff-machine-operation-header button')?.focus()
    }else if(returning.current){
      returning.current=false
      document.querySelector<HTMLElement>('.ownerDesk [data-directory-open]')?.focus()
    }
  },[panelOpen])
  const tier = data.file_folder_tier
  const workshopTier = tier === 'plus' || tier === 'premium' || tier === 'pro' ? tier : 'standard'
  const [world, setWorld] = useState(data.file_folder_world)
  const worldRevision=useRef(0)
  const acceptWorkshopWorld=(next:any)=>{
    worldRevision.current++
    setWorld((previous:any)=>({...previous,...next}))
  }
  const [aiFileFolders,setAiFileFolders]=useState<AiFileFolderIdentity[]>(WEAVE_AI_FILE_FOLDERS)
  const [formationDistrict, setFormationDistrict] = useState('workshop_core')
  const [now, setNow] = useState(Date.now())
  const [selectedBlueprintKey, setSelectedBlueprintKey] = useState(
    data.file_folder_world?.blueprints?.[0]?.blueprint_key || '',
  )
  const [selectedSystemId,setSelectedSystemId]=useState('')
  const [selectedBuildId,setSelectedBuildId]=useState('')
  const [connectionSourceId,setConnectionSourceId]=useState('')
  const [connectionTargetId,setConnectionTargetId]=useState('')
  const [connectionBusy,setConnectionBusy]=useState(false)
  const [connectionMessage,setConnectionMessage]=useState('')

  useEffect(() => {
    const tick = visiblePoll(() => setNow(Date.now()), 5000)
    return () => tick()
  }, [])

  const refreshOwnerWorld=(signal?:AbortSignal)=>{
    const revision=worldRevision.current
    const manualController=signal?undefined:new AbortController()
    const timeout=manualController?setTimeout(()=>manualController.abort(),10000):undefined
    return refreshOwnerSnapshot({token:getClientToken()||'',signal:signal||manualController?.signal,stillCurrent:()=>revision===worldRevision.current,apply:next=>setWorld(next)})
      .finally(()=>{if(timeout)clearTimeout(timeout)})
  }
  useEffect(() => {
    const refresh = async (signal:AbortSignal) => {
      try {
        await refreshFolderInstruments(()=>refreshOwnerWorld(signal),async()=>{
          const aiResponse=await fetch('/api/world/ai-file-folders',{cache:'no-store',signal})
          if(!aiResponse.ok)return
          const aiBody=await aiResponse.json()
          if(!signal.aborted&&Array.isArray(aiBody.agents))setAiFileFolders(aiBody.agents)
        })
      } catch {
        // Keep the current File Folder visible if a background refresh fails.
      }
    }

    const interval = visiblePoll(refresh, 15000, false)
    return () => interval()
  }, [])

  const openFormation = (district: string) => {
    setSelectedBuildId('')
    setFormationDistrict(district)
    setPanelOpen(true)
  }

  const enterWorkshopDistrict=(district:string,buildId='')=>{
    setSelectedBuildId(buildId)
    setSelectedSystemId('')
    setFormationDistrict(district)
    setSurface('builds')
    setPanelOpen(true)
  }
  const libraryAvailable = ready && isVisible('/client/system-switch#builds') &&
    isVisible('/client/system-switch#studio:library_district')
  useEffect(() => {
    const openLinkedLibrary = () => {
      if (libraryAvailable && window.location.hash === '#studio:library_district') {
        enterWorkshopDistrict('library_district')
      }
    }
    openLinkedLibrary()
    window.addEventListener('hashchange', openLinkedLibrary)
    return () => window.removeEventListener('hashchange', openLinkedLibrary)
  }, [libraryAvailable])

  const travelToStudio = (district: string) => {
    const station:Partial<Record<string,MachineStation>>={workshop_core:'blueprints',blueprint_foundry:'blueprints',build_market:'materials',parts_workshop:'parts',formation_yard:'formation',boost_bay:'boost',active_systems:'systems',library_district:'library'}
    setMachineStation(station[district]||'blueprints')
    setSelectedBuildId('')
    setSurface('builds')
    setSelectedSystemId('')
    setFormationDistrict(district)
    setPanelOpen(true)
  }

  const connectModules=async()=>{
    if(!connectionSourceId||!connectionTargetId||connectionSourceId===connectionTargetId)return
    setConnectionBusy(true);setConnectionMessage('')
    try{
      const token=getClientToken()
      if(!token)throw new Error('Client login required.')
      const response=await fetch('/api/client/file-folder-world',{
        method:'POST',
        headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
        body:JSON.stringify({action:'connect_modules',source_system_id:connectionSourceId,target_system_id:connectionTargetId}),
      })
      const result=await response.json()
      if(!response.ok)throw new Error(result.error||'Unable to configure connection')
      const refreshed=await fetch('/api/client/file-folder-world',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
      const snapshot=await refreshed.json()
      if(refreshed.ok&&snapshot.world)setWorld(snapshot.world)
      setConnectionMessage(result.runtimeNote||`Connection saved for ${result.connection?.contract_key||'validated contract'}.`)
    }catch(error:any){setConnectionMessage(error?.message||'Unable to configure connection')}
    finally{setConnectionBusy(false)}
  }

  const blueprints = Array.isArray(world?.blueprints) ? world.blueprints : []
  const builds = Array.isArray(world?.builds) ? world.builds : []
  const systems = Array.isArray(world?.systems) ? world.systems : []
  const activeBuilds = builds.filter((build: any) => build.status === 'building')
  const activeSystems = systems.filter((system:any)=>system.status==='active')
  const openHostedSystem=(id:string)=>{
    if(!systems.some((system:any)=>system.id===id&&system.status==='active'))return
    setSelectedSystemId(id)
    setSelectedBuildId('')
    setSurface('builds')
    setPanelOpen(true)
  }
  const openBuild=(id:string)=>{
    if(activeBuilds.some((build:any)=>build.id===id))enterWorkshopDistrict('formation_yard',id)
  }
  const enterpriseApproved=Boolean(data.enterprise?.enterprise_status==='approved' && ['lord','lady'].includes(String(data.enterprise?.position||'').toLowerCase()))
  const businessFormation=world?.businessFormation||{}
  const ownerBusinessName=enterpriseApproved
    ? (data.enterprise?.enterprise_name || businessFormation.business_name || 'Enterprise Dream')
    : (businessFormation.business_name || data.client.business_name || data.workshop.title || 'Client Business')
  const selectedSystem = systems.find((system:any)=>system.id===selectedSystemId) || null
  const selectedBlueprint = useMemo(
    () => blueprints.find((blueprint: any) => blueprint.blueprint_key === selectedBlueprintKey) || blueprints[0] || null,
    [blueprints, selectedBlueprintKey],
  )

  const surfaces = [
    { key: 'command' as Surface, label: 'Business Core', icon: Home, detail: 'Define the business you own and decide what technology it needs next.', tone: 'sky', step: '01' },
    { key: 'builds' as Surface, label: 'Build + Systems', icon: Hammer, detail: 'Choose, configure, build, commission and operate your own systems.', tone: 'violet', step: '02' },
    { key: 'business' as Surface, label: 'Customer Door + Market', icon: Store, detail: 'Connect selected public systems to customers through your WEAVE Customer Door.', tone: 'emerald', step: '03' },
    { key: 'enterprise' as Surface, label: 'Business Expansion', icon: BriefcaseBusiness, detail: 'Expand the Client-owned business into wider enterprise capability when ready.', tone: 'amber', step: '04' },
    ...(data.premium_dj_enabled
      ? [{ key: 'sound' as Surface, label: 'Sound Room', icon: Headphones, detail: 'Private premium File Folder atmosphere and DJ.', tone: 'rose', step: '05' }]
      : []),
  ].filter(item=>isVisible(`/client/system-switch#${item.key}`))
    .sort((a,b)=>orderFor(`/client/system-switch#${a.key}`)-orderFor(`/client/system-switch#${b.key}`))

  const studioDistricts = [
    { label:'Blueprint Foundry', district:'blueprint_foundry', phase:'Design' },
    { label:'Materials Depot', district:'build_market', phase:'Supply' },
    { label:'Parts Workshop', district:'parts_workshop', phase:'Equip' },
    { label:'Formation Yard', district:'formation_yard', phase:'Form' },
    { label:'Acceleration Bay', district:'boost_bay', phase:'Accelerate' },
    { label:'Systems in Motion', district:'active_systems', phase:'Operate + Connect' },
    { label:'Formation Intelligence', district:'library_district', phase:'Recognize + Direct' },
  ].filter(item=>isVisible(`/client/system-switch#studio:${item.district}`))
    .sort((a,b)=>orderFor(`/client/system-switch#studio:${a.district}`)-orderFor(`/client/system-switch#studio:${b.district}`))

  useEffect(()=>{
    if(!surfaces.some(item=>item.key===surface))setSurface((surfaces[0]?.key||'command') as Surface)
  },[surface,isVisible])

  const selectedMachineLabel:Record<MachineStation,string>={command:'Control room',blueprints:'Blueprint Foundry',materials:'Materials Depot',parts:'Build Parts',formation:'Formation Yard',boost:workshopTier==='standard'?'Boost Bay':'Acceleration Bay',systems:'Part Systems',connections:'System connections',flame:'Flame workspace',commerce:'Orders and earnings',enterprise:'Enterprise and Legion',library:'Formation intelligence',sound:'Sound Room'}

  const stationDistrict:Partial<Record<MachineStation,string>>={blueprints:'blueprint_foundry',materials:'build_market',parts:'parts_workshop',formation:'formation_yard',boost:'boost_bay',systems:'active_systems',library:'library_district'}
  const stationSurface=(key:MachineStation):Surface=>stationDistrict[key]?'builds':key==='commerce'?'business':key==='enterprise'?'enterprise':key==='sound'?'sound':'command'
  const stationVisible=(key:MachineStation)=>{
    if(!surfaces.some(item=>item.key===stationSurface(key)))return false
    const district=stationDistrict[key]
    return !district||studioDistricts.some(item=>item.district===district)
  }
  const openMachineStation=(key:MachineStation,record?:string)=>{
    if(!stationVisible(key))return
    setInstrument(record)
    if(record&&key==='systems'){setMachineStation(key);openHostedSystem(record);return}
    if(record&&key==='formation'){setMachineStation(key);openBuild(record);return}
    setMachineStation(key);setSelectedBuildId('');setSelectedSystemId('')
    const district=stationDistrict[key]
    if(district){enterWorkshopDistrict(district);return}
    setSurface(stationSurface(key));setPanelOpen(true)
  }
  const machineDoor=world?.customerDoor
  const doorState=!machineDoor?'Not recorded':machineDoor.enabled===false?'Disabled':machineDoor.formation_status==='selling'&&machineDoor.enabled===true?'Selling enabled':machineDoor.formation_status==='ready_for_offer'&&machineDoor.enabled===true?'Open · ready for first offer':machineDoor.formation_status==='funding_gate'?'Funding gate':'Not confirmed open'
  const numericPower=Number(world?.buildFunding?.buildSpeedMultiplier||data.build_funding?.buildSpeedMultiplier||1)
  if(!panelOpen)return <ClientMachineConsole name={ownerBusinessName} ownerName={data.client.name || "File Folder owner"} fileNumber={data.client.file_number} tier={workshopTier}
    blueprints={blueprints.length} inventory={(Array.isArray(world?.inventory)?world.inventory:[]).reduce((n:number,item:any)=>n+Math.max(0,Number(item.quantity)||0),0)}
    building={activeBuilds.length} systems={activeSystems.length} connections={(Array.isArray(world?.moduleConnections)?world.moduleConnections:[]).length}
    doorState={doorState} buildPower={Number.isFinite(numericPower)?numericPower:1} visible={stationVisible}
    world={world} selection={selection} select={setSelection} onEnter={openMachineStation}/>

  return (
    <section
      className="ff-machine-operation"
      data-file-folder-tier={data.file_folder_tier}
      data-file-folder-panel="interior-open"
    >
      <div className="ff-machine-operation-header sticky top-0 z-40"><button type="button" onClick={()=>setPanelOpen(false)}>← File Folder</button><div className="ff-machine-operation-identity"><strong>{surface==='builds'?'Construction instruments':selectedMachineLabel[machineStation]}</strong><span>{ownerBusinessName} · Private</span></div>{workshopTier==='standard'&&surface!=='builds'&&<label className="ff-machine-switch"><span>Switch instrument</span><select aria-label="Switch File Folder instrument" value={machineStation} onChange={event=>openMachineStation(event.target.value as MachineStation)}>{(Object.keys(selectedMachineLabel) as MachineStation[]).filter(stationVisible).map(key=><option key={key} value={key}>{selectedMachineLabel[key]}</option>)}</select></label>}</div>
      <div
        className="ff-machine-workspace">
        <div className="ff-machine-frame">
          <div className="ff-machine-tools p-3 sm:p-5">
        <section aria-label="Construction sequence" className="ff-build-sequence border-y border-cyan-100/10 bg-[#06101b]/55 px-2 py-2.5 md:px-4 md:py-3" data-file-folder-awareness="compact-build-sequence">
          <div className="flex items-center gap-3">
            <button onClick={()=>travelToStudio('workshop_core')} className="inline-flex shrink-0 items-center gap-1.5 border-r border-cyan-100/10 pr-3 text-[8px] font-black uppercase tracking-[.12em] text-amber-100 md:gap-2 md:text-[9px] md:tracking-[.14em]">
              <Hammer className="h-3.5 w-3.5"/>Build
            </button>
            <div className="flex min-w-0 flex-1 snap-x snap-mandatory gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {BUILD_LADDER.map((stage,index)=><div key={stage.label} className="flex shrink-0 snap-start items-center gap-1.5 px-1.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-amber-200/20 bg-[#21150d] text-[7px] font-black text-amber-100">{index+1}</span>
                <span className="whitespace-nowrap text-[7px] font-black uppercase tracking-[.05em] text-stone-400 md:text-[8px] md:text-stone-300">{stage.label}</span>
                {index<BUILD_LADDER.length-1&&<span className="h-px w-3 bg-amber-200/15 md:w-5"/>}
              </div>)}
            </div>
            <p className="hidden max-w-xs text-[9px] leading-4 text-stone-500 lg:block">Blueprint → physical formation → live operation. The active construction world below carries the detailed location.</p>
          </div>
        </section>

        <div className="mt-3 min-w-0 md:mt-4">

        {surface==='command'&&machineStation==='flame'&&<ClientBridgeAiSupport />}
        {surface === 'command' && !(machineStation==='flame') && (
          <div className="space-y-5" data-file-folder-command-station={machineStation}>
            <div className="grid gap-3 lg:grid-cols-[1.4fr_.6fr]">
              <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 md:p-7">
                <p className="text-[9px] font-black uppercase tracking-[0.22em] text-sky-300">Current movement</p>
                <h2 className="mt-2 text-2xl font-black text-white">{data.workshop.title}</h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">{data.workshop.purpose}</p>
                <button
                  onClick={() => travelToStudio('workshop_core')}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-sky-400 px-4 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-950"
                >
                  Enter construction + systems <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="rounded-3xl border border-white/10 bg-black/20 p-5">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-emerald-300" />
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Money environment</p>
                </div>
                <p className="mt-4 text-2xl font-black text-white">
                  {displayCurrencyName(data.vault?.currency || 'TRX') === 'TRX' ? <UsdValue trx={data.vault?.balance} /> : `${data.vault?.balance ?? '—'} ${data.vault?.currency}`}
                </p>
                <p className="text-[10px] text-slate-500">Client Vault</p>
                <div className="mt-4 space-y-2 text-[10px] text-slate-400">
                  <div className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                    <span>Main wallet</span>
                    <span><UsdValue trx={Number(data.vault?.main_wallet?.flameCoin || 0)} /></span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                    <span>Siblings funds</span>
                    <span><UsdValue trx={Number(data.vault?.siblings_funds?.flameCoin || 0)} /></span>
                  </div>
                </div>
              </div>
            </div>

            <FileFolderPresenceContinuity onEnter={next=>{setSurface(next);setPanelOpen(true)}} />

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-3xl border border-amber-300/10 bg-amber-400/[0.025] p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300">Construction queue</p>
                    <h3 className="mt-1 text-lg font-black text-white">What is becoming real now</h3>
                  </div>
                  <Clock3 className="h-5 w-5 text-amber-300" />
                </div>
                <div className="mt-4 space-y-3">
                  {activeBuilds.length === 0 && (
                    <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-slate-500">
                      No construction is running. Preview a blueprint before starting the next build.
                    </p>
                  )}
                  {activeBuilds.slice(0, 4).map((build: any) => {
                    const progress=buildProgress(build,now)
                    const depth=buildDepth(progress)
                    return <div key={build.id} className="rounded-xl border border-white/10 bg-black/20 p-4" style={{boxShadow:`0 ${8+depth.layer*4}px ${20+depth.layer*8}px rgba(2,8,23,.45), inset 0 1px 0 rgba(255,255,255,.03)`}}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-black text-white">{build.title}</p>
                          <p className="mt-1 text-[9px] uppercase tracking-wider text-slate-500">
                            {String(build.system_type || '').replaceAll('_', ' ')}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-black text-amber-200">{Math.round(progress)}%</span>
                          <p className="mt-1 text-[8px] font-black uppercase tracking-[0.14em] text-amber-300">{depth.label} · Layer {depth.layer}/5</p>
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5">
                        <div className="h-full rounded-full bg-amber-300" style={{ width: progress + '%' }} />
                      </div>
                      <p className="mt-2 text-[9px] text-slate-400">{depth.detail}</p>
                    </div>
                  })}
                </div>
              </div>

              <div className="rounded-3xl border border-emerald-300/10 bg-emerald-400/[0.025] p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-300">Live systems</p>
                    <h3 className="mt-1 text-lg font-black text-white">What is already operating</h3>
                  </div>
                  <Activity className="h-5 w-5 text-emerald-300" />
                </div>
                <div className="mt-4 space-y-3">
                  {systems.length === 0 && (
                    <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-slate-500">
                      No completed system is active yet.
                    </p>
                  )}
                  {systems.slice(0, 3).map((system: any) => <LiveSystemCard key={system.id} system={system} onEnter={()=>{setSelectedSystemId(system.id);setSurface('builds')}} />)}
                </div>
              </div>
            </div>

            <section className="rounded-3xl border border-cyan-300/15 bg-cyan-300/[0.025] p-5" data-file-folder-module-connections="configured">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-200">System Weaves · Module Connections</p>
                <h3 className="mt-1 text-lg font-black text-white">Connect existing systems inside this File Folder</h3>
                <p className="mt-2 text-xs leading-5 text-slate-400">Only active systems in this Client File Folder can be connected. WEAVE validates the source output against the destination input and records the route. A saved contract is not yet live data transfer.</p>
                {machineStation==='connections'&&systems.filter((system:any)=>system.status==='active').length<2&&<div className="ff-connection-empty mt-4" role="status"><strong>Connect two commissioned systems</strong><p>You need two active systems before recording a connection. Build or inspect your existing systems first.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={()=>openMachineStation('blueprints')} className="min-h-11 rounded-md border border-cyan-200/50 px-3">Blueprint Foundry</button><button type="button" onClick={()=>openMachineStation('systems')} className="min-h-11 rounded-md border border-cyan-200/50 px-3">Part Systems</button></div></div>}
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Source system
                    <select aria-label="Source system" value={connectionSourceId} onChange={event=>setConnectionSourceId(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#061111] p-3 text-sm normal-case text-white">
                      <option value="">Choose active source</option>
                      {systems.filter((system:any)=>system.status==='active').map((system:any)=><option key={system.id} value={system.id}>{system.title} · {String(system.system_type).replaceAll('_',' ')}</option>)}
                    </select>
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Destination system
                    <select aria-label="Destination system" value={connectionTargetId} onChange={event=>setConnectionTargetId(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#061111] p-3 text-sm normal-case text-white">
                      <option value="">Choose compatible destination</option>
                      {systems.filter((system:any)=>system.status==='active'&&system.id!==connectionSourceId).map((system:any)=><option key={system.id} value={system.id}>{system.title} · {String(system.system_type).replaceAll('_',' ')}</option>)}
                    </select>
                  </label>
                </div>
                <button type="button" onClick={()=>void connectModules()} disabled={connectionBusy||!connectionSourceId||!connectionTargetId||connectionSourceId===connectionTargetId} className="mt-3 rounded-xl bg-cyan-200 px-4 py-3 text-xs font-black text-slate-950 disabled:opacity-40">{connectionBusy?'Validating and saving…':'Validate and connect systems'}</button>
                {connectionMessage&&<p role="status" className="mt-3 text-xs leading-5 text-cyan-100">{connectionMessage}</p>}
                <div className="mt-4 space-y-2">
                  {(Array.isArray(world?.moduleConnections)?world.moduleConnections:[]).map((connection:any)=><div key={connection.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
                    <p className="text-xs font-bold text-white">{connection.source_title} → {connection.target_title}</p>
                    <p className="mt-1 text-[10px] text-cyan-100">Contract: {connection.contract_key} · {String(connection.status).replaceAll('_',' ')}</p>
                  </div>)}
                  {(!Array.isArray(world?.moduleConnections)||world.moduleConnections.length===0)&&<p className="text-[10px] text-slate-500">No module connections configured yet.</p>}
                </div>
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="text-[9px] font-black uppercase tracking-[0.16em] text-cyan-200">Runtime inbox · real Customer Door events</p>
                  <div className="mt-3 space-y-2">
                    {(Array.isArray(world?.moduleRuntimeEvents)?world.moduleRuntimeEvents:[]).map((event:any)=><div key={event.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
                      <p className="text-xs font-bold text-white">{event.title}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{event.event_type} · {event.contract_key} · {event.status}</p>
                      <p className="mt-1 text-[9px] text-slate-500">{new Date(event.received_at).toLocaleString()}</p>
                    </div>)}
                    {(!Array.isArray(world?.moduleRuntimeEvents)||world.moduleRuntimeEvents.length===0)&&<p className="text-[10px] text-slate-500">No real order events have reached a connected module inbox yet.</p>}
                  </div>
                </div>
              </section>

              <section className="border-y border-emerald-200/10 bg-emerald-300/[0.02] px-4 py-5" data-formation-intelligence="field-evidence">
              <p className="text-[8px] font-black uppercase tracking-[.2em] text-emerald-300">Field Evidence · World Use</p>
              <h3 className="mt-1 text-lg font-black text-white">Potential is recognized through movement already happening.</h3>
              <p className="mt-2 max-w-3xl text-[10px] leading-5 text-slate-400">Investment can fund materials, parts, acceleration and larger systems. Recognition remains separate: it comes from customers, visitors and participants actually using what this business has put into the world.</p>
              <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-5">
                {[
                  ['Customer orders',world?.growth?.vitality?.fieldEvidence?.customerOrders||0],
                  ['Completed operations',world?.growth?.vitality?.fieldEvidence?.completedOperations||0],
                  ['Route movements',world?.growth?.vitality?.fieldEvidence?.routeMovements||0],
                  ['Public programs',world?.growth?.vitality?.fieldEvidence?.streamPrograms||0],
                  ['Active participation',world?.growth?.vitality?.fieldEvidence?.activeLegions||0],
                ].map(([label,value])=><div key={String(label)} className="border-l border-emerald-300/20 bg-black/20 p-3"><p className="text-lg font-black text-white">{String(value)}</p><p className="mt-1 text-[8px] font-black uppercase tracking-wider text-slate-500">{label}</p></div>)}
              </div>
              <p className="mt-3 text-[9px] font-black uppercase tracking-[.14em] text-emerald-200">{world?.growth?.vitality?.fieldEvidence?.demonstrated?'Demonstrated movement present':'Awaiting demonstrated movement'}</p>
            </section>

            <section className="border-y border-cyan-200/10 bg-cyan-300/[0.025] px-4 py-5" data-formation-intelligence="capability-composition">
              <div className="flex items-end justify-between gap-3">
                <div><p className="text-[8px] font-black uppercase tracking-[.2em] text-cyan-300">Formation Intelligence · Emergent capability</p><h3 className="mt-1 text-lg font-black text-white">What this business can become because its systems are woven.</h3></div>
                <span className="text-[8px] font-black uppercase tracking-wider text-slate-500">{(world?.growth?.compositions||[]).filter((item:any)=>item.state==='recognized').length} recognized</span>
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {(world?.growth?.compositions||[]).map((item:any)=><div key={item.key} className="border-l border-cyan-300/20 bg-black/20 p-4">
                  <div className="flex items-center justify-between gap-3"><p className="text-sm font-black text-white">{item.name}</p><span className={`text-[8px] font-black uppercase tracking-wider ${item.state==='recognized'?'text-emerald-300':'text-amber-200'}`}>{item.state}</span></div>
                  <p className="mt-2 text-[10px] leading-5 text-slate-400">{item.description}</p>
                  <p className="mt-3 text-[9px] text-slate-500">{item.presentSystems.length}/{item.requiredSystems.length} required systems present · {item.requiredConnection?(item.connectionPresent?'authorized weave present':'authorized weave required'):'no weave required'}</p>
                  {item.missingSystems?.length>0&&<p className="mt-2 text-[9px] leading-4 text-amber-100">Missing: {item.missingSystems.map((type:string)=>type.replaceAll('_',' ')).join(' · ')}</p>}
                  <button onClick={()=>item.nextMovement==='connect'?openMachineStation('connections'):travelToStudio('blueprint_foundry')} className="mt-3 inline-flex items-center gap-2 border-b border-cyan-300/30 pb-1 text-[8px] font-black uppercase tracking-[.14em] text-cyan-200">{item.nextMovement==='build'?'Move to Blueprint Foundry':item.nextMovement==='connect'?'Move to System Weaves':'Operate recognized capability'} <ArrowRight className="h-3 w-3"/></button>
                </div>)}
                {!(world?.growth?.compositions||[]).length&&<p className="text-xs text-slate-500">Build complementary systems and authorize their movement. Formation Intelligence will recognize larger capabilities from recorded activity.</p>}
              </div>
            </section>

            <ClientBridgeAiSupport />


          </div>
        )}

        {surface === 'builds' && (
          <div className="space-y-4">
            {selectedSystem ? (
              <HostedSystem key={selectedSystem.id} onNavigate={next=>{setSelectedSystemId('');setSurface(next)}} system={selectedSystem} onClose={()=>setSelectedSystemId('')} onWorldChange={acceptWorkshopWorld} onRefreshRequests={()=>refreshOwnerWorld()} connections={world?.moduleConnections} events={world?.moduleRuntimeEvents} />
            ) : (
              <>
                <div className="ff-build-intro flex flex-col gap-3 border-y border-cyan-100/10 bg-[#06101b]/62 px-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[8px] font-black uppercase tracking-[.2em] text-amber-200">Construction instruments</p>
                    <p className="mt-1 text-[11px] leading-5 text-stone-400">Blueprint Foundry, Materials Depot, Parts Workshop, Formation Yard, Acceleration Bay and Systems in Motion are one continuous site.</p>
                  </div>
                  <div className="flex shrink-0 gap-4 text-right text-[8px] uppercase tracking-wider text-stone-500">
                    <span><b className="block text-base text-amber-100">{activeBuilds.length}</b>building</span>
                    <span><b className="block text-base text-emerald-100">{activeSystems.length}</b>live</span>
                  </div>
                </div>
                <div tabIndex={-1} aria-label="Workshop tools" role="region">
                <FileFolderOpenWorld
                  mechanizedConsole
                  initialInstrument={instrument}
                  clientName={data.client.name}
                  fileNumber={data.client.file_number}
                  fileFolderTier={data.file_folder_tier}
                  worldAppearance={resolveFileFolderAppearance(
                    workshopTier,
                    data.file_folder_world_release?.config,
                  )}
                  workshopTitle={data.workshop.title}
                  workshopPurpose={data.workshop.purpose}
                  initialWorld={world}
                  onWorldChange={acceptWorkshopWorld}
                  onOpenCustomerDoor={data.workshop.type==='crypto_exchange'?undefined:()=>setSurface('business')}
                  initialDistrict={formationDistrict || 'workshop_core'}
                  initialBuildId={selectedBuildId}
                  formationTools={{active:panelOpen,openBuild,openSystem:openHostedSystem}}
                  initialAiFileFolders={aiFileFolders}
                  pollWorld={false}
                  pollAi={false}
                />
                </div>
              </>
            )}
          </div>
        )}

        {surface === 'business' && (
          <ClientWorkshopWorld
            initialModule={data.workshop?.type==='crypto_exchange'?'Market':'Business Store'}
            client={data.client}
            folder={data.file_folder}
            vault={data.vault}
            bridge={data.bridge}
            approvedAgents={data.approved_agents || []}
            workshop={data.workshop}
            bridgeAi={data.bridge_ai}
            businessStore={data.business_store}
            internationalPayments={data.international_payments}
            buildFunding={world?.buildFunding || data.build_funding}
            fileFolderWorld={world}
            onOpenConstruction={(district)=>{setSurface('builds');openFormation(district)}}
          />
        )}

        {surface === 'enterprise' && <div className="space-y-5">
          <ClientGrowthWorld
            initialGrowth={world?.growth || data.file_folder_world?.growth}
            systems={systems}
            enterprise={data.enterprise || null}
            onOpenConstruction={(district)=>{setSurface('builds');openFormation(district)}}
          />
          <EnterpriseDreamPanel initialState={data.enterprise || null} growth={world?.growth || data.file_folder_world?.growth} />
        </div>}

        {surface === 'sound' && data.premium_dj_enabled && (
          <ClientPremiumDJ fileNumber={data.client.file_number} />
        )}
        </div>
          </div>
        </div>
      </div>

    </section>
  )
}
