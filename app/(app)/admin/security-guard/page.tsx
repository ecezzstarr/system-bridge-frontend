'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {parseSecurityGuard} from '@/lib/security-guard'

const badge={clear:'bg-emerald-100 text-emerald-900',attention:'bg-red-100 text-red-900',unverified:'bg-amber-100 text-amber-900'}
const title={clear:'No signal in this check',attention:'Review needed',unverified:'Not verified'}
export default function SecurityGuardPage(){
 const {user,token,isInitialized}=useAuth()
 const allowed=user?.role==='admin'
 const [snapshot,setSnapshot]=useState<ReturnType<typeof parseSecurityGuard>>(null)
 const [error,setError]=useState(false)
 const [refresh,setRefresh]=useState(0)
 useEffect(()=>{
  if(!allowed)return
  const controller=new AbortController()
  setSnapshot(null);setError(false)
  fetch('/api/admin/security-guard',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error('Unverified');const value=parseSecurityGuard(await response.json());if(!value)throw Error('Unverified');if(!controller.signal.aborted)setSnapshot(value)})
   .catch(()=>{if(!controller.signal.aborted)setError(true)})
  return()=>controller.abort()
 },[allowed,token,refresh])
 if(!isInitialized)return <main className="p-5">Opening Security Guard…</main>
 if(!allowed)return <main className="p-5">Administrations access required.</main>
 return <main className="mx-auto max-w-4xl space-y-4 px-3 py-6 sm:px-5" data-security-guard>
  <Link href="/admin/dashboard" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Return to A Time</Link>
  <header className="rounded-xl border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]">
   <p className="text-xs font-semibold tracking-wide text-[#76531d]">A TIME · SECURITY INSTRUMENT</p>
   <h1 className="text-2xl font-bold sm:text-3xl">Security Guard</h1>
   <p className="mt-2 text-sm">Inspect account-protection signals and database runtime privileges. The guard does not disclose credentials, change accounts, or automatically lock users out.</p>
   <button type="button" className="mt-4 min-h-11 rounded-md bg-[#19344e] px-4 font-semibold text-white" onClick={()=>setRefresh(n=>n+1)}>Refresh guard</button>
  </header>
  {error?<p role="alert">No current observations verified. Do not treat this as clearance.</p>:!snapshot?<p role="status">Checking security signals…</p>:<section aria-labelledby="guard-results" className="space-y-3">
   <h2 id="guard-results" className="text-lg font-bold">Security observations</h2>
   <p className="text-sm" data-security-watch-status>{snapshot.watch.state==='disabled'?'Scheduled inbox observation is not enabled. Manual checks remain available.':snapshot.watch.state==='recent'?'A recent scheduled observation was recorded. Attention and recovery transitions can create Administrations inbox alerts.':snapshot.watch.state==='partial'?'The latest scheduled observation is incomplete; review the unverified checks.':snapshot.watch.state==='stale'?'The last scheduled observation is stale. Review the worker and do not assume clearance.':'Scheduled observation has not been verified.'}{snapshot.watch.observedAt&&<> Last record: <time dateTime={snapshot.watch.observedAt}>{new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}).format(new Date(snapshot.watch.observedAt))} WAT</time>.</>}</p>
   <p className="text-xs">Checked <time dateTime={snapshot.observedAt}>{new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}).format(new Date(snapshot.observedAt))} WAT</time></p>
   <p role="status" className="text-sm">{snapshot.checks.some(c=>c.status==='attention')?'One or more signals require review.':snapshot.checks.some(c=>c.status==='unverified')?'Some observations could not be verified.':'No signals in the listed checks. This is not a complete security assessment.'}</p>
   <div className="grid gap-3 sm:grid-cols-2">{snapshot.checks.map(c=><article key={c.id} className="min-w-0 rounded-lg border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]">
    <h3 className="font-semibold">{c.label}</h3><p className={'mt-2 inline-block rounded px-2 py-1 text-xs font-medium '+badge[c.status]}>{title[c.status]}</p>
    <p className="mt-2 break-words text-sm">{c.detail}</p>
   </article>)}</div>
  </section>}
  <section className="rounded-lg border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]">
   <h2 className="font-semibold">Operational boundaries</h2>
   <p className="mt-2 text-sm">Release checks, host protection, financial controls, incident history, and network threats require separate verified evidence. Do not revoke accounts or alter a live service on this snapshot alone.</p>
   <Link href="/admin/recovery-cockpit" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline">Server &amp; Database Recovery</Link>
  </section>
 </main>
}
