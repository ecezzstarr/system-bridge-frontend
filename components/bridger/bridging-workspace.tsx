'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { BRIDGING_PRICES, BRIDGING_STAGE_LABELS, type BridgingStage, type CarrierPosition } from '@/lib/hope-bridging-policy'

type Scope = 'hope'|'admin'|'carrier'
type Job = {
  id:string; platform:string; username:string; profileUrl:string; occupation:string; priceNgn:number
  stage:BridgingStage; paymentState:'not_earned'|'due'|'paid'; ownsBridge:boolean; ownsStage:boolean
  canClaimCase:boolean; canCompleteCase:boolean; stageAssigned:boolean; workerId?:string; workerName?:string
  connectionNote?:string; reviewNote?:string; mandateNote?:string; attorneyNote?:string; buyerContact?:string
  paymentReference?:string; fileNumber?:string; purchaseReference?:string
}
type Submit = (body:Record<string,unknown>)=>Promise<void>
const money = (n:number) => '₦'+Number(n).toLocaleString('en-NG')
const input = 'min-h-11 w-full rounded-lg border border-current/20 bg-transparent px-3 py-2 text-sm'
const button = 'min-h-11 rounded-lg border border-current/25 px-3 py-2 text-sm font-medium hover:bg-current/5 disabled:opacity-50'
const primary = 'min-h-11 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50'

function JobCard({job,scope,submit,busy}:{job:Job;scope:Scope;submit:Submit;busy:boolean}) {
  const [note,setNote]=useState('')
  const [willing,setWilling]=useState(false)
  const [paid,setPaid]=useState(false)
  const [reference,setReference]=useState('')
  const [buyerContact,setBuyerContact]=useState('')
  const [purchaseSource,setPurchaseSource]=useState('direct')
  const run = async (action:string,extra:Record<string,unknown>={}) => {
    try { await submit({id:job.id,action,...extra});setNote('');setWilling(false);setPaid(false);setReference('');setBuyerContact('') }
    catch { /* parent shows server error without discarding evidence */ }
  }
  const noteField = (placeholder:string) => <textarea rows={3} maxLength={2000} className={input} aria-label={placeholder} placeholder={placeholder} value={note} onChange={e=>setNote(e.target.value)}/>
  const action = (label:string, name:string, extra:Record<string,unknown>={}, disabled=false) =>
    <button type="button" className={button} disabled={busy||disabled} onClick={()=>void run(name,extra)}>{label}</button>
  return <article className="space-y-3 rounded-xl border border-current/15 p-4" data-bridging-stage={job.stage}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs capitalize opacity-70">{job.platform}</p><h2 className="text-lg font-semibold">@{job.username}</h2><p className="text-sm">{job.occupation}</p></div>
      <div className="text-right"><p className="text-lg font-bold">{money(job.priceNgn)}</p><p className="text-xs">{BRIDGING_STAGE_LABELS[job.stage]}</p></div>
    </div>
    <a className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4" href={job.profileUrl} target="_blank" rel="noopener noreferrer">Open public profile</a>
    {(scope==='admin'||job.ownsBridge)&&<p className="text-sm">Bridging payment: <strong>{job.paymentState==='due'?'Earned · awaiting NGN payment':job.paymentState==='paid'?'Payment recorded':'Not earned yet'}</strong></p>}
    {job.workerId&&<p className="break-all text-xs opacity-70">Assigned Bridger: {job.workerName||job.workerId}</p>}
    {job.paymentReference&&<p className="break-all text-xs">Transfer reference: {job.paymentReference}</p>}
    {job.connectionNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Connection:</strong> {job.connectionNote}</p>}
    {job.reviewNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Review:</strong> {job.reviewNote}</p>}
    {job.mandateNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Mandate:</strong> {job.mandateNote}</p>}
    {job.attorneyNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Attorney:</strong> {job.attorneyNote}</p>}
    {job.buyerContact&&<p className="break-all text-sm"><strong>Agreed purchase contact:</strong> {job.buyerContact}</p>}
    {job.fileNumber&&<p className="text-sm font-semibold">Confirmed File Folder: {job.fileNumber}</p>}
    {scope==='hope'&&job.stage==='available'&&action('Pick up job','claim')}
    {scope==='hope'&&job.stage==='bridging'&&job.ownsBridge&&<div className="space-y-3">
      {noteField('Record the reply and agreed handoff channel. Do not include private credentials.')}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={willing} onChange={e=>setWilling(e.target.checked)}/>The prospect responded and agreed to further contact from Weave.</label>
      <div className="flex flex-wrap gap-2">{action('Submit connection','submit',{note,willingConnection:willing},!willing||note.trim().length<20)}{action('Release job','release')}</div>
    </div>}
    {scope==='admin'&&job.stage==='review'&&<div className="space-y-3">
      {noteField('Verification or return reason')}
      <div className="flex flex-wrap gap-2">{action('Verify connection · initiate Carrier','verify',{note},note.trim().length<10)}{action('Return for correction','return',{note},note.trim().length<10)}</div>
    </div>}
    {scope==='admin'&&job.paymentState==='due'&&<div className="space-y-2 rounded-lg border border-amber-600/40 p-3">
      <p className="font-semibold text-sm">Company owes {money(job.priceNgn)}</p>
      <p className="text-xs opacity-75">Pay the Bridger in NGN; record the actual transfer afterward. This action does not send funds.</p>
      <input className={input} aria-label="Actual transfer reference" placeholder="Actual transfer reference" maxLength={180} value={reference} onChange={e=>setReference(e.target.value)}/>
      <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)}/>I confirmed the full NGN payment was transferred.</label>
      {action('Record payment','record_payment',{paymentReference:reference,amountNgn:job.priceNgn,paidExternally:paid},!paid||reference.trim().length<5)}
    </div>}
    {scope==='carrier'&&job.canClaimCase&&action('Take Carrier case','claim_case')}
    {scope==='carrier'&&job.canCompleteCase&&<div className="space-y-3">
      {job.stage==='mandate'&&<p className="text-sm">Continue with the willing prospect. Discuss their business and File Folder using your <Link className="underline" href="/bridger/bridge-ai">own Bridge AI purchase path</Link>; pass the interaction to Attorney.</p>}
      {job.stage==='attorney'&&<p className="text-sm">Confirm the agreed File Folder terms and purchase contact before handing the case to Forensics.</p>}
      {job.stage==='forensic'&&<p className="text-sm">Examine the existing verified purchase and issued File Folder. Pending or unrelated payments cannot complete the case.</p>}
      {noteField(job.stage==='forensic'?'Forensic examination note':'Record the handoff outcome')}
      {job.stage==='attorney'&&<input className={input} aria-label="Agreed purchase email or international phone" placeholder="Agreed purchase email or international phone" value={buyerContact} onChange={e=>setBuyerContact(e.target.value)}/>}
      {job.stage==='forensic'&&<>
        <select className={input} aria-label="Purchase record type" value={purchaseSource} onChange={e=>setPurchaseSource(e.target.value)}><option value="direct">Bridge of Radiance purchase</option><option value="bridge">Bridge AI deposit</option></select>
        <input className={input} aria-label="Verified transaction reference" placeholder="Verified transaction reference" value={reference} onChange={e=>setReference(e.target.value)}/>
      </>}
      {action(job.stage==='mandate'?'Hand to Attorney':job.stage==='attorney'?'Hand to Forensics':'Confirm File Folder','complete_case',{note,buyerContact,purchaseReference:reference,purchaseSource},note.trim().length<10||(job.stage==='attorney'&&!buyerContact.trim())||(job.stage==='forensic'&&!reference.trim()))}
    </div>}
    {scope==='admin'&&!['closed','confirmed'].includes(job.stage)&&<details className="text-sm">
      <summary className="cursor-pointer py-2">Case controls</summary>
      <div className="space-y-2">{noteField('Reason for closing or releasing the case')}
        <div className="flex flex-wrap gap-2">
          {job.stage==='bridging'&&action('Release unfinished bridging','release')}
          {job.stageAssigned&&action('Release current position holder','release_case',{note},note.trim().length<10)}
          {action('Close case','close',{note},note.trim().length<10)}
        </div>
      </div>
    </details>}
  </article>
}

export function BridgingWorkspace({scope}:{scope:Scope}) {
  const {user,token,isInitialized}=useAuth()
  const [jobs,setJobs]=useState<Job[]>([])
  const [positions,setPositions]=useState<CarrierPosition[]>([])
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [platform,setPlatform]=useState('Threads')
  const [username,setUsername]=useState('')
  const [profileUrl,setProfileUrl]=useState('')
  const [occupation,setOccupation]=useState('')
  const [price,setPrice]=useState<number>(1000)
  const [filter,setFilter]=useState('all')
  const headers=useCallback(()=>({...(token?{Authorization:`Bearer ${token}`}:{}),'Content-Type':'application/json'}),[token])
  const refresh=useCallback(async()=>{
    const response=await fetch('/api/hope/bridging?scope='+scope,{cache:'no-store',headers:headers()})
    const data=await response.json()
    if(!response.ok)throw Error(data.error||'Unable to load bridging jobs')
    setJobs(data.jobs||[]);setPositions(data.positions||[])
  },[scope,headers])
  useEffect(()=>{
    if(!isInitialized||!user)return
    setLoading(true)
    refresh().catch(e=>setError(e.message)).finally(()=>setLoading(false))
  },[isInitialized,user?.id,refresh])
  const submit:Submit=async body=>{
    setBusy(true);setError('')
    try {
      const response=await fetch('/api/hope/bridging',{method:'POST',headers:headers(),body:JSON.stringify(body)})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Unable to update job')
      await refresh()
    } catch(e) {setError(e instanceof Error?e.message:'Unable to update job');throw e}
    finally{setBusy(false)}
  }
  async function publish(event:FormEvent){
    event.preventDefault()
    try{await submit({action:'publish',platform,username,profileUrl,occupation,priceNgn:price});setUsername('');setProfileUrl('');setOccupation('')}catch{}
  }
  const role=user?.role
  if(!isInitialized)return <main className="p-6">Opening workspace…</main>
  if(!user||(scope==='admin'?role!=='admin':scope==='hope'?role!=='bridger':!['bridger','admin'].includes(role||'')))
    return <main className="p-6">This workspace requires the authorized Weave position.</main>
  const visible=jobs.filter(j=>filter==='all'||(filter==='due'?j.paymentState==='due':filter==='mine'?j.ownsBridge||j.ownsStage||j.canCompleteCase:j.stage===filter))
  return <main className="mx-auto max-w-5xl space-y-5 px-4 py-6" data-hope-bridging={scope}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href={scope==='admin'?'/admin/dashboard':scope==='hope'?'/bridger/dashboard':'/weave/carrier'} className="text-sm underline">{scope==='admin'?'A Time':scope==='hope'?'Hope':'Carrier'}</Link>
      <button className={button} disabled={busy} onClick={()=>{setError('');void refresh().catch(e=>setError(e.message))}}>Refresh</button>
    </div>
    <header className="space-y-2">
      <h1 className="text-3xl font-bold">{scope==='carrier'?'Carrier · File Folder interaction':'Bridging'}</h1>
      <p className="max-w-2xl text-sm opacity-80">{scope==='admin'?'Publish active social prospects, review completed connections and settle Bridger payments. Verified jobs initiate Carrier.':scope==='hope'?'Pick a company-paid job. Open a willing connection, submit it for verification and earn the listed NGN amount; File Folder purchase is not required.':'Mandate (Regional Manager) → Attorney → Forensics. Continue the prospect relationship after the connection has been verified.'}</p>
      {scope==='hope'&&<Link href="/weave/carrier/bridging" className="inline-flex min-h-11 items-center text-sm underline">Carrier · appointed positions</Link>}
      {scope==='carrier'&&role==='bridger'&&<p className="text-sm">Active positions: {positions.length?positions.map(p=>BRIDGING_STAGE_LABELS[p]).join(', '):'None. Approved Lifestyle positions are required to take Carrier cases.'}</p>}
    </header>
    {scope==='admin'&&<form className="space-y-3 rounded-xl border border-current/15 p-4" onSubmit={publish}>
      <h2 className="text-lg font-semibold">Publish a bridging job</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Platform<input className={input} value={platform} maxLength={60} onChange={e=>setPlatform(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Username<input className={input} placeholder="@username" maxLength={160} value={username} onChange={e=>setUsername(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Public profile URL<input className={input} type="url" placeholder="https://" value={profileUrl} onChange={e=>setProfileUrl(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Occupation / business<input className={input} maxLength={180} value={occupation} onChange={e=>setOccupation(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Bridging price<select className={input} value={price} onChange={e=>setPrice(Number(e.target.value))}>{BRIDGING_PRICES.map(p=><option key={p} value={p}>{money(p)}</option>)}</select></label>
      </div>
      <button className={primary} disabled={busy}>Publish job</button>
    </form>}
    {error&&<p role="alert" className="rounded-lg border border-red-500/40 p-3 text-sm text-red-600">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{scope==='carrier'?'Carrier cases':'Bridging jobs'}</h2>
      <select className="rounded-lg border border-current/20 bg-transparent px-3 py-2 text-sm" aria-label="Filter jobs" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">All visible jobs</option><option value="mine">My jobs</option>
        {scope!=='carrier'&&<><option value="available">Available</option><option value="review">Connection review</option><option value="due">Payment due</option></>}
        {scope!=='hope'&&<><option value="mandate">Mandate</option><option value="attorney">Attorney</option><option value="forensic">Forensics</option><option value="confirmed">Confirmed</option></>}
      </select>
    </div>
    {loading?<p>Loading…</p>:visible.length===0?<p className="rounded-lg border border-current/15 p-4 text-sm opacity-75">No matching jobs yet.</p>:<div className="grid gap-3">{visible.map(job=><JobCard key={job.id} job={job} scope={scope} submit={submit} busy={busy}/>)}</div>}
  </main>
}
