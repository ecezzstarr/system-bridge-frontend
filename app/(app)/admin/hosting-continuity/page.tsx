'use client'

import Link from 'next/link'
import {useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import type {hostingContinuityEvidence} from '@/lib/weave-hosting-continuity'

type Evidence=Awaited<ReturnType<typeof hostingContinuityEvidence>>

export default function HostingContinuityWorkshop(){
 const {user,token,isInitialized}=useAuth()
 const [report,setReport]=useState<Evidence|null>(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [drill,setDrill]=useState(false)
 const check=async()=>{
  if(busy)return
  setBusy(true);setError('');setReport(null)
  try{
   const res=await fetch('/api/admin/hosting-continuity',{
    cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{},
    signal:AbortSignal.timeout(12000),
   })
   if(!res.ok)throw Error('Could not check Weave’s public services.')
   setReport(await res.json())
  }catch{setError('Could not check Weave’s public services. This is not proof they are offline.')}
  finally{setBusy(false)}
 }
 if(!isInitialized)return <main className="p-6">Opening Hosting Continuity…</main>
 if(user?.role!=='admin')return <main className="p-6">Administrations required.</main>
 return <main className="min-h-dvh bg-[#081725] px-4 py-8 text-white">
  <div className="mx-auto max-w-5xl space-y-5">
   <Link href="/admin/sovereign-server" className="text-sm text-cyan-200">← Server Formation</Link>
   <header className="rounded-3xl border border-amber-200/25 bg-[#12293a] p-6 sm:p-9">
    <p className="text-xs font-black uppercase tracking-widest text-amber-200">A Time · Administrations</p>
    <h1 className="mt-3 text-3xl font-bold sm:text-5xl">Hosting Continuity Workshop</h1>
    <p className="mt-4 max-w-2xl text-slate-200">Check what remains reachable when a host drops. A public page is not proof that sign-in, orders, payments, or File Folders are working.</p>
   </header>
   <section className="space-y-3 rounded-2xl border border-white/15 p-5">
    <h2 className="text-xl font-bold">Outside connection</h2>
    <button type="button" onClick={()=>void check()} disabled={busy} className="min-h-11 rounded-xl bg-cyan-100 px-4 font-bold text-slate-950 disabled:opacity-50">{busy?'Checking…':'Check public connections'}</button>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
    {report&&<div role="status" className="space-y-2 text-sm">
     <p>Live operations: {report.live.state==='ready'?'verified ready':report.live.state==='blocked'?'readiness blocked':'not verified'}</p>
     <p>Separate public site: {report.fallback==='reachable'?'reachable independently':'not verified'}</p>
     {report.live.sha&&<p>Verified release: <code>{report.live.sha.slice(0,12)}</code></p>}
     <p className="text-slate-300">Checked {new Date(report.checkedAt).toLocaleString()}. No traffic changed.</p>
    </div>}
    <a href="https://weave-of-presence-public.pages.dev/" className="inline-block text-cyan-200 underline">Open the independent public site</a>
   </section>
   <section className="space-y-3 rounded-2xl border border-white/15 p-5">
    <h2 className="text-xl font-bold">Laptop-off drill</h2>
    <button type="button" aria-expanded={drill} onClick={()=>setDrill(v=>!v)} className="min-h-11 rounded-xl border border-cyan-200/40 px-4 text-cyan-100">{drill?'Close simulation':'Simulate the laptop going offline'}</button>
    {drill&&<div className="space-y-2 text-sm text-slate-200" role="status">
     <p>Simulation only. This does not sleep the laptop or switch traffic.</p>
     <p><strong>Keep available:</strong> approved public information and contact links on the independent public site.</p>
     <p><strong>Do not accept:</strong> sign-ins, new orders, payments, or private records on the public fallback.</p>
     <p><strong>Full standby:</strong> verify the exact release, shared Weave-owned records and uploads, one active writer, and recovery back to the primary before switching.</p>
    </div>}
    <Link href="/admin/phone-setup" className="inline-block text-cyan-200 underline">Open Phone Setup Workshop</Link>
   </section>
  </div>
 </main>
}
