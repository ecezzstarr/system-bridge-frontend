'use client'

import Link from 'next/link'
import { useUsdValue } from '@/components/usd-value'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { BRIDGING_MIN_NGN, BRIDGING_MAX_NGN, validBridgingPrice, BRIDGING_STAGE_LABELS, SCREENSHOT_MAX_BYTES, type BridgingStage, type CarrierPosition } from '@/lib/hope-bridging-policy'

type Scope = 'hope'|'admin'|'carrier'
type Job = {
  id:string; platform:string; username:string; profileUrl:string; occupation:string; priceNgn:number; sourceKind?:'number'|'profile'
  stage:BridgingStage; paymentState:'not_earned'|'due'|'paid'; ownsBridge:boolean; ownsStage:boolean
  canClaimCase:boolean; canCompleteCase:boolean; stageAssigned:boolean; workerId?:string; workerName?:string
  connectionNote?:string; reviewNote?:string; mandateNote?:string; attorneyNote?:string; buyerContact?:string
  paymentReference?:string; fileNumber?:string; purchaseReference?:string
  hasEvidence:boolean;canReadEvidence:boolean;canConfirmConnection:boolean;canCredit:boolean;mandateConfirmed:boolean
  mandateConfirmationNote?:string;creditedAmount?:string|number;creditRate?:string|number;mandateConfirmedBy?:string;creditedBy?:string
}
type Submit = (body:Record<string,unknown>,screenshot?:File)=>Promise<void>
const money = (n:number) => '₦'+Number(n).toLocaleString('en-NG')
const input = 'min-h-11 w-full rounded-lg border border-current/20 bg-transparent px-3 py-2 text-sm'
const button = 'min-h-11 rounded-lg border border-current/25 px-3 py-2 text-sm font-medium hover:bg-current/5 disabled:opacity-50'
const primary = 'min-h-11 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50'

function ScreenshotViewer({id}:{id:string}){
  const {token}=useAuth()
  const [url,setUrl]=useState('')
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
  async function open(){
    setLoading(true);setError('')
    try {
      const r=await fetch('/api/hope/bridging/evidence?id='+encodeURIComponent(id),{cache:'no-store',headers:token?{Authorization:`Bearer ${token}`}:{}})
      if(!r.ok)throw Error('Screenshot unavailable to this position.')
      setUrl(URL.createObjectURL(await r.blob()))
    }catch(e){setError(e instanceof Error?e.message:'Unable to open screenshot.')}
    finally{setLoading(false)}
  }
  return <div className="space-y-2">
    {url?<><button className={button} onClick={()=>setUrl('')}>Hide screenshot</button><img src={url} alt="Private connection evidence" className="max-h-[32rem] max-w-full rounded-lg border border-current/20 object-contain"/></>:<button className={button} disabled={loading} onClick={()=>void open()}>{loading?'Opening…':'View private connection screenshot'}</button>}
    {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  </div>
}

function JobCard({job,scope,submit,busy}:{job:Job;scope:Scope;submit:Submit;busy:boolean}) {
  const usd=useUsdValue()
  const [note,setNote]=useState('')
  const [willing,setWilling]=useState(false)
  const [confirmedInteraction,setConfirmedInteraction]=useState(false)
  const [confirmCredit,setConfirmCredit]=useState(false)
  const [screenshot,setScreenshot]=useState<File>()
  const [fileError,setFileError]=useState('')
  const [reference,setReference]=useState('')
  const [buyerContact,setBuyerContact]=useState('')
  const [purchaseSource,setPurchaseSource]=useState('direct')
  const run = async (action:string,extra:Record<string,unknown>={}) => {
    try { await submit({id:job.id,action,...extra},action==='submit'?screenshot:undefined);setNote('');setWilling(false);setConfirmedInteraction(false);setConfirmCredit(false);setScreenshot(undefined);setReference('');setBuyerContact('') }
    catch { /* parent shows server error without discarding evidence */ }
  }
  const noteField = (placeholder:string) => <textarea rows={3} maxLength={2000} className={input} aria-label={placeholder} placeholder={placeholder} value={note} onChange={e=>setNote(e.target.value)}/>
  const action = (label:string, name:string, extra:Record<string,unknown>={}, disabled=false) =>
    <button type="button" className={button} disabled={busy||disabled} onClick={()=>void run(name,extra)}>{label}</button>
  return <article className="space-y-3 rounded-xl border border-current/15 p-4" data-bridging-stage={job.stage}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs capitalize opacity-70">{job.platform}</p><h2 className="text-lg font-semibold">{job.sourceKind==='number'?'+'+job.username:'@'+job.username}</h2><p className="text-sm">{job.occupation}</p></div>
      <div className="text-right"><p className="text-lg font-bold">{money(job.priceNgn)}</p><p className="text-xs">{BRIDGING_STAGE_LABELS[job.stage]}</p></div>
    </div>
    <a className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4" href={job.profileUrl} target="_blank" rel="noopener noreferrer">{job.sourceKind==='number'?'Open assigned WhatsApp contact':'Open public profile'}</a>
    {job.sourceKind==='number'&&<p className="text-xs opacity-75">Unverified contact. Reward depends on an actual willing reply and independent Mandate confirmation.</p>}
    {(scope==='admin'||job.ownsBridge||job.canCredit)&&<p className="text-sm">Bridging payment: <strong>{job.paymentState==='due'?'Mandate confirmed · awaiting Forensics credit':job.paymentState==='paid'?'Credited':'Awaiting confirmed connection'}</strong></p>}
    {job.workerId&&<p className="break-all text-xs opacity-70">Assigned Bridger: {job.workerName||job.workerId}</p>}
    {job.paymentReference&&<p className="break-all text-xs">Credit reference: {job.paymentReference}</p>}
    {job.creditedAmount!=null&&<p className="text-sm font-semibold">Wallet credit: {Number(job.creditedAmount).toLocaleString('en-NG',{maximumFractionDigits:6})} TRX · {usd(job.creditedAmount)} {job.creditRate!=null&&<span className="text-xs opacity-75">(₦{Number(job.creditRate).toLocaleString('en-NG',{maximumFractionDigits:6})} / TRX)</span>}</p>}
    {job.hasEvidence&&<p className="text-xs text-emerald-400">Connection screenshot submitted</p>}
    {job.canReadEvidence&&<ScreenshotViewer id={job.id}/>}
    {job.mandateConfirmedBy&&<p className="break-all text-xs opacity-75">Mandate confirmation by: {job.mandateConfirmedBy}</p>}
    {job.creditedBy&&<p className="break-all text-xs opacity-75">Credit by: {job.creditedBy}</p>}
    {job.mandateConfirmationNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Mandate interaction confirmed:</strong> {job.mandateConfirmationNote}</p>}
    {job.connectionNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Connection:</strong> {job.connectionNote}</p>}
    {job.reviewNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Review:</strong> {job.reviewNote}</p>}
    {job.mandateNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Mandate:</strong> {job.mandateNote}</p>}
    {job.attorneyNote&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Attorney:</strong> {job.attorneyNote}</p>}
    {job.buyerContact&&<p className="break-all text-sm"><strong>Agreed purchase contact:</strong> {job.buyerContact}</p>}
    {job.fileNumber&&<p className="text-sm font-semibold">Confirmed File Folder: {job.fileNumber}</p>}
    {scope==='hope'&&job.stage==='available'&&action('Pick up job','claim')}
    {scope==='hope'&&job.stage==='bridging'&&job.ownsBridge&&<div className="space-y-3">
      {noteField('Record the reply and agreed handoff channel. Do not include private credentials.')}
      <label className="block space-y-1 text-sm">Connection screenshot (required)
        <input className={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
          const file=e.target.files?.[0];setFileError('')
          if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>SCREENSHOT_MAX_BYTES)){
            setScreenshot(undefined);setFileError('Choose a PNG, JPEG or WebP image up to 3 MB.');e.target.value=''
          }else setScreenshot(file)
        }}/>
      </label>
      <p className="text-xs opacity-75">Show the actual willing reply. Crop unrelated chats, private credentials and unnecessary personal details.</p>
      {fileError&&<p role="alert" className="text-sm text-red-400">{fileError}</p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={willing} onChange={e=>setWilling(e.target.checked)}/>The prospect responded and agreed to further contact from Weave.</label>
      <div className="flex flex-wrap gap-2">{action('Submit connection','submit',{note,willingConnection:willing},!willing||!screenshot||note.trim().length<20)}{action(job.sourceKind==='number'?'Close number job':'Release job','release')}</div>
    </div>}
    {scope==='admin'&&(job.stage==='review'||job.stage==='mandate'&&!job.mandateConfirmed&&!job.paymentReference)&&<div className="space-y-2">
      <p className="text-sm">Awaiting an appointed Mandate's actual interaction. Administrations cannot confirm on the Mandate's behalf.</p>
      {noteField('Reason for returning incomplete evidence')}
      {action('Return for correction','return',{note},note.trim().length<10)}
    </div>}
    {scope==='carrier'&&job.canClaimCase&&action(job.stage==='review'?'Take connection as Mandate':'Take Carrier case','claim_case')}
    {scope==='carrier'&&job.canConfirmConnection&&<div className="space-y-3 rounded-lg border border-amber-600/40 p-3">
      <p className="font-semibold text-sm">Mandate · confirmation through interaction</p>
      <p className="text-xs opacity-75">Review the screenshot and contact the actual prospect. A screenshot alone never authorizes payment.</p>
      {noteField('Record the interaction and the prospect’s confirmation')}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmedInteraction} onChange={e=>setConfirmedInteraction(e.target.checked)}/>I interacted with this prospect and confirmed the Bridger opened a willing connection.</label>
      <div className="flex flex-wrap gap-2">{action('Confirm connection · send reward to Forensics','confirm_connection',{note,interactionConfirmed:confirmedInteraction},!confirmedInteraction||note.trim().length<20)}{action('Return connection','return_connection',{note},note.trim().length<10)}</div>
    </div>}
    {scope==='carrier'&&job.canCredit&&<div className="space-y-3 rounded-lg border border-emerald-500/40 p-3">
      <p className="font-semibold text-sm">Forensics · {money(job.priceNgn)} Bridging reward</p>
      <p className="text-xs opacity-75">Review the screenshot and confirmed Mandate interaction. Credit the fixed NGN equivalent to the Bridger's existing wallet; no File Folder sale is required.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmCredit} onChange={e=>setConfirmCredit(e.target.checked)}/>I verified the evidence and Mandate confirmation and authorize this credit.</label>
      {action('Credit '+money(job.priceNgn),'credit_bridging',{confirmCredit},!confirmCredit)}
    </div>}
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

export function BridgingWorkspace({scope,embedded=false}:{scope:Scope;embedded?:boolean}) {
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
  const [price,setPrice]=useState<string>(String(BRIDGING_MIN_NGN))
  const [filter,setFilter]=useState('all')
  const [search,setSearch]=useState('')
  const [query,setQuery]=useState('')
  const [page,setPage]=useState(0)
  const [hasMore,setHasMore]=useState(false)
  useEffect(()=>{if(scope==='hope'){const job=new URLSearchParams(window.location.search).get('job');if(job&&/^[a-f0-9-]{36}$/i.test(job)){setFilter('mine');setSearch(job);setQuery(job);setPage(0)}}},[scope])
  const headers=useCallback(()=>({...(token?{Authorization:`Bearer ${token}`}:{}),'Content-Type':'application/json'}),[token])
  const refresh=useCallback(async()=>{
    const params=new URLSearchParams({scope,...(scope==='hope'?{q:query,page:String(page),filter}:{})})
    const response=await fetch('/api/hope/bridging?'+params,{cache:'no-store',headers:headers()})
    const data=await response.json()
    if(!response.ok)throw Error(data.error||'Unable to load bridging jobs')
    setJobs(data.jobs||[]);setPositions(data.positions||[]);setHasMore(Boolean(data.hasMore))
  },[scope,headers,query,page,filter])
  useEffect(()=>{
    if(!isInitialized||!user)return
    setLoading(true)
    refresh().catch(e=>setError(e.message)).finally(()=>setLoading(false))
  },[isInitialized,user?.id,refresh])
  const submit:Submit=async (body,screenshot)=>{
    setBusy(true);setError('')
    try {
      const form=screenshot?new FormData():null
      if(form&&screenshot){for(const [key,value] of Object.entries(body))form.set(key,String(value));form.set('screenshot',screenshot)}
      const response=await fetch('/api/hope/bridging',{method:'POST',
        headers:form?(token?{Authorization:`Bearer ${token}`}:{}):headers(),
        body:form||JSON.stringify(body)})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Unable to update job')
      await refresh()
    } catch(e) {setError(e instanceof Error?e.message:'Unable to update job');throw e}
    finally{setBusy(false)}
  }
  async function publish(event:FormEvent){
    event.preventDefault()
    try{await submit({action:'publish',platform,username,profileUrl,occupation,priceNgn:Number(price)});setUsername('');setProfileUrl('');setOccupation('')}catch{}
  }
  const role=user?.role
  if(!isInitialized)return <div className="p-6">Opening workspace…</div>
  if(!user||(scope==='admin'?role!=='admin':scope==='hope'?role!=='bridger':!['bridger','admin'].includes(role||'')))
    return <div className="p-6">This workspace requires the authorized Weave position.</div>
  const visible=scope==='hope'?jobs:jobs.filter(j=>filter==='all'||(filter==='due'?j.paymentState==='due':filter==='credit'?j.canCredit:filter==='mine'?j.ownsBridge||j.ownsStage||j.canCompleteCase:j.stage===filter))
  const Wrapper=embedded?'section':'main'
  return <Wrapper className={embedded?'space-y-5':'mx-auto max-w-5xl space-y-5 px-4 py-6'} data-hope-bridging={scope}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {!embedded&&<Link href={scope==='admin'?'/admin/dashboard':scope==='hope'?'/weave/market/prospects':'/weave/carrier'} className="text-sm underline">{scope==='admin'?'A Time':scope==='hope'?'Prospect Market':'Carrier'}</Link>}
      <button className={button} disabled={busy} onClick={()=>{setError('');void refresh().catch(e=>setError(e.message))}}>Refresh</button>
    </div>
    <header className="space-y-2">
      {embedded?<h2 className="text-2xl font-bold">Paid Bridging jobs</h2>:<h1 className="text-3xl font-bold">{scope==='carrier'?'Carrier · Bridging credit & File Folder interaction':'Bridging'}</h1>}
      <p className="max-w-2xl text-sm opacity-80">{scope==='admin'?'Publish active public profiles to Prospect Market. Oversee evidence, Mandate confirmation and Forensics wallet credits.':scope==='hope'?'Pick a published profile job or start a ₦300 assigned number job from My Prospects. Submit a screenshot of the willing connection. Mandate confirms through actual interaction; Forensics credits the fixed reward without requiring a File Folder purchase.':'Mandate confirms the connection through interaction, Forensics credits the Bridger, and Carrier continues separately through Mandate → Attorney → Forensics for File Folder acquisition.'}</p>
      {scope==='hope'&&<Link href="/weave/carrier/bridging" className="inline-flex min-h-11 items-center text-sm underline">Carrier · appointed positions</Link>}
      {scope==='carrier'&&role==='bridger'&&<p className="text-sm">Active positions: {positions.length?positions.map(p=>BRIDGING_STAGE_LABELS[p]).join(', '):'None. Approved Lifestyle positions are required to take Carrier cases.'}</p>}
    </header>
    {scope==='hope'&&<form className="flex gap-2" onSubmit={e=>{e.preventDefault();setPage(0);setQuery(search)}}><input className={input} aria-label="Search Bridging jobs" placeholder="Search platform, occupation or identifier" value={search} onChange={e=>setSearch(e.target.value)} maxLength={160}/><button className={button}>Search</button></form>}
    {scope==='admin'&&<form id="publish-bridger-job" className="scroll-mt-20 space-y-3 rounded-xl border border-current/15 p-4" onSubmit={publish}>
      <h2 className="text-lg font-semibold">Publish a bridging job</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Platform<input className={input} value={platform} maxLength={60} onChange={e=>setPlatform(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Username / public identifier<input className={input} placeholder="@username" maxLength={160} value={username} onChange={e=>setUsername(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Public profile URL<input className={input} type="url" placeholder="https://" value={profileUrl} onChange={e=>setProfileUrl(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Occupation / business<input className={input} maxLength={180} value={occupation} onChange={e=>setOccupation(e.target.value)} required/></label>
        <label className="space-y-1 text-sm">Reward (₦)<input className={input} type="number" min={BRIDGING_MIN_NGN} max={BRIDGING_MAX_NGN} step={1} value={price} onChange={e=>setPrice(e.target.value)} required/><span className="block text-xs opacity-75">{money(BRIDGING_MIN_NGN)}–{money(BRIDGING_MAX_NGN)} per job, fixed on publication.</span></label>
      </div>
      <button className={primary} disabled={busy||!validBridgingPrice(Number(price))}>Publish job</button>
    </form>}
    {error&&<p role="alert" className="rounded-lg border border-red-500/40 p-3 text-sm text-red-600">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{scope==='carrier'?'Carrier cases':'Bridging jobs'}</h2>
      <select className="rounded-lg border border-current/20 bg-transparent px-3 py-2 text-sm" aria-label="Filter jobs" value={filter} onChange={e=>{setPage(0);setFilter(e.target.value)}}>
        <option value="all">All visible jobs</option><option value="mine">My jobs</option>
        {scope==='carrier'&&positions.includes('forensic')&&<option value="credit">Forensics · credit due</option>}
        <option value="review">Awaiting Mandate</option>
        {scope!=='carrier'&&<><option value="available">Available</option><option value="due">Credit due</option></>}
        {scope!=='hope'&&<><option value="mandate">Mandate</option><option value="attorney">Attorney</option><option value="forensic">Forensics</option><option value="confirmed">Confirmed</option></>}
      </select>
    </div>
    {loading?<p>Loading…</p>:visible.length===0?<p className="rounded-lg border border-current/15 p-4 text-sm opacity-75">No matching jobs yet.</p>:<div className="grid gap-3">{visible.map(job=><JobCard key={job.id} job={job} scope={scope} submit={submit} busy={busy}/>)}</div>}
    {scope==='hope'&&(page>0||hasMore)&&<div className="flex items-center justify-between gap-2"><button className={button} disabled={page===0||loading} onClick={()=>setPage(n=>Math.max(0,n-1))}>Previous</button><span className="text-sm">Page {page+1}</span><button className={button} disabled={!hasMore||loading} onClick={()=>setPage(n=>n+1)}>Next</button></div>}
  </Wrapper>
}
