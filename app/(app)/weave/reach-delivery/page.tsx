'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, LoaderCircle, RefreshCw } from 'lucide-react'
import { REACH_JOB_LABELS, REACH_JOB_VIEWS, reachMandatePostedHandoff } from '@/lib/reach-physical-jobs'
import { useAuth } from '@/lib/auth-provider'
import { PublicReachRequestForm } from '@/components/reach-delivery/public-request-form'
import { ReachRequestTracker } from '@/components/reach-delivery/request-tracker'

type ReachRow = {
  id: string; public_reference: string; request_kind: string; sender_name: string; recipient_name: string
  origin_address: string; destination_address: string; request_details: string; item_budget_ngn: number | null
  status: string; item_cost_ngn: number | null; travel_cost_ngn: number | null; agent_compensation_ngn: number | null
  other_cost_ngn: number | null; company_profit_ngn: number | null; quoted_total_ngn: number | null
  forensic_note: string | null; approval_ticket: string | null
  regional_manager_id?:string; pay_later_amount:number|null; pay_later_due:string|null; pay_later_accepted_at?:string
  received_at_release:number|null; posted_at?:string; settled_at?:string
  evidence_reference?:string; evidence_kind?:string; evidence_submitted_at?:string; evidence_verified_at?:string; evidence_return_note?:string; agent_paid_at?:string
}
type View=typeof REACH_JOB_VIEWS[number]
type MarketJob=Pick<ReachRow,'id'|'public_reference'|'travel_cost_ngn'|'agent_compensation_ngn'>&{job_label:string;service_area:string}
const date=(v:string|null)=>String(v||'').slice(0,10)
const money = (v: number | null) => v == null ? '—' : new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(Number(v))
const inputClass = 'mt-1 min-h-10 w-full rounded border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white'
const fieldClass = 'block text-xs font-semibold text-slate-300'

const secondary='mt-3 self-end min-h-11 rounded border border-sky-200/25 px-4 py-2 text-sm font-bold text-sky-100 disabled:opacity-50'
const views={forensic:'Forensics queue',mandate:'Mandate queue',agent:'Agent physical jobs',regional:'Regional Manager obstacle removal'}

export default function ReachDeliveryWorkspace() {
  const { user, token, isInitialized } = useAuth()
  const [view,setView] = useState<View|null>(null)
  useEffect(()=>{
    if(!isInitialized||view)return
    const requested=new URLSearchParams(window.location.search).get('view')
    setView(REACH_JOB_VIEWS.includes(requested as View)?requested as View:(user?.role==='agent'?'agent':'forensic'))
  },[isInitialized,user?.role,view])
  const [market,setMarket]=useState<MarketJob[]>([])
  const [rows,setRows] = useState<ReachRow[]>([])
  const [busy,setBusy] = useState('')
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const [costs,setCosts] = useState<Record<string,Record<string,string>>>({})
  const [agentIds,setAgentIds] = useState<Record<string,string>>({})
  const headers: Record<string, string> = {'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})}
  const load = useCallback(async () => {
    if (!token||!view) return
    setBusy('load'); setError('')
    try {
      const res=await fetch('/api/reach-delivery/requests?view='+view,{headers,cache:'no-store'})
      const data=await res.json()
      if(!res.ok||!data.success) throw new Error(data.error||'Unable to load requests')
      setRows(data.requests); setMarket(data.market||[])
    } catch(e) { setError(e instanceof Error?e.message:'Unable to load requests') }
    finally { setBusy('') }
  },[token,view])
  useEffect(()=>{void load()},[load])

  async function act(row:Pick<ReachRow,'id'>, action:string, extra:Record<string,unknown>={}) {
    setBusy(row.id+action);setError('');setMessage('')
    try {
      const res=await fetch('/api/reach-delivery/requests',{method:'POST',headers,body:JSON.stringify({action,requestId:row.id,...extra})})
      const data=await res.json()
      if(!res.ok||!data.success) throw new Error(data.error||'Action could not be completed')
      setMessage(data.message||'Request updated.')
      await load()
    } catch(e) {setError(e instanceof Error?e.message:'Action could not be completed')}
    finally {setBusy('')}
  }

  if(!isInitialized)return <main className="p-6 text-white">Opening Reach and Delivery…</main>
  if(!user)return <main className="mx-auto max-w-3xl p-6 text-white"><h1 className="text-2xl font-black">Weave Reach and Delivery</h1><p className="mt-3 text-sm">Sign in with an authorized Agent, Bridger, or appointed department position to continue.</p><Link href="/login" className="mt-4 inline-block text-sky-200">Sign in</Link></main>

  return <main className="mx-auto max-w-6xl px-4 pb-16 pt-5 text-white" data-weave-reach-workspace>
    <Link href="/" className="inline-flex items-center gap-2 text-xs text-sky-200"><ArrowLeft className="h-4 w-4"/>Public homepage</Link>\n    <section className="mb-8 rounded-2xl border border-sky-200/15 bg-slate-950/35 p-3 sm:p-5" data-reach-inside-user-entry>
      <PublicReachRequestForm />
      <div className="px-2 pb-4 sm:px-4"><ReachRequestTracker /></div>
    </section>

    <header className="mt-5 border-b border-white/10 pb-5">
      <p className="text-xs font-black uppercase tracking-[.2em] text-sky-200">The Weave of Presence</p>
      <h1 className="mt-2 text-3xl font-black">Reach and Delivery · Operations</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">Forensics calculates the quote and Company profit. Mandate issues the approval ticket, records funding and assigns an Agent. Regional Managers can offer pay-later terms to remove an obstacle. Agents perform the physical job; Forensics verifies the evidence separately from payment settlement.</p>
    </header>
    <div className="mt-5 flex flex-wrap gap-2">
      <Link href="/weave/stability-outreach" className="inline-flex min-h-10 items-center rounded border border-emerald-200/25 px-4 py-2 text-xs font-bold">Company prospect visits · Stability</Link>
      {REACH_JOB_VIEWS.map(key=><button key={key} disabled={Boolean(busy)} onClick={()=>{if(view!==key){setRows([]);setMarket([]);setView(key)}}} className={`min-h-10 rounded border px-4 py-2 text-xs font-black capitalize ${view===key?'border-sky-200 bg-sky-100 text-slate-950':'border-white/15 text-slate-200'}`}>{views[key]}</button>)}
      <button onClick={()=>void load()} disabled={busy==='load'} className="inline-flex min-h-10 items-center gap-2 rounded border border-white/15 px-4 py-2 text-xs font-bold"><RefreshCw className="h-3 w-3"/>Refresh</button>
    </div>
    {error&&<p role="alert" className="mt-4 border border-rose-200/25 p-3 text-sm text-rose-200">{error}</p>}
    {message&&<p role="status" className="mt-4 border border-emerald-200/25 p-3 text-sm text-emerald-100">{message}</p>}
    {busy==='load'&&<p className="mt-5 inline-flex items-center gap-2 text-sm text-slate-300"><LoaderCircle className="h-4 w-4 animate-spin"/>Loading queue…</p>}
    {view==='agent'&&<section className="mt-5 space-y-3" aria-label="Available physical jobs">
      <h2 className="text-xl font-black">Available physical jobs</h2>
      {market.length===0&&busy!=='load'&&<p className="text-sm text-slate-300">No released physical jobs are available in your assigned region.</p>}
      {market.map(job=><article key={job.id} className="rounded-lg border border-emerald-200/20 p-4">
        <h3 className="font-black">{job.job_label} · {job.service_area}</h3>
        <p className="mt-2 text-sm text-slate-300">{job.public_reference} · Agent fee {money(job.agent_compensation_ngn)} · Transport {money(job.travel_cost_ngn)}</p>
        <button disabled={Boolean(busy)} onClick={()=>void act(job,'claim_job')} className={secondary}>Pick up job</button>
      </article>)}
      <h2 className="pt-3 text-xl font-black">My assignments and completed work</h2>
    </section>}
    {!busy&&rows.length===0&&<p className="mt-5 border border-white/10 p-5 text-sm text-slate-300">No requests are available in this queue.</p>}
    <div className="mt-5 grid gap-4">
      {rows.map(row=>{
        const entry=costs[row.id]||{}
        const handoff=reachMandatePostedHandoff(view,row)
        const update=(key:string,value:string)=>setCosts(old=>({...old,[row.id]:{...old[row.id],[key]:value}}))
        const field=(key:string,placeholder='')=><input className={inputClass} value={entry[key]||''} placeholder={placeholder} onChange={e=>update(key,e.target.value)}/>
        return <article key={row.id} className="border border-white/10 bg-white/[.025] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-black text-sky-200">{row.public_reference} · {row.request_kind.replace('_',' ')}</p><h2 className="mt-1 text-lg font-black">{view==='regional'?'Physical errand':`${row.sender_name} → ${row.recipient_name}`}</h2><p className="mt-1 text-xs text-slate-400">{row.status}</p></div>
          {row.approval_ticket&&<p className="text-xs font-bold text-emerald-200">Ticket {row.approval_ticket}</p>}
        </div>
        {view!=='regional'&&<div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <p className="text-slate-300"><strong className="text-white">From:</strong> {row.origin_address}</p><p className="text-slate-300"><strong className="text-white">To:</strong> {row.destination_address}</p>
          <p className="whitespace-pre-wrap leading-6 text-slate-300 md:col-span-2"><strong className="text-white">Request:</strong> {row.request_details}</p>
          {row.request_kind==='item'&&<p className="text-slate-300"><strong className="text-white">Sender item budget:</strong> {money(row.item_budget_ngn)}</p>}
        </div>}
        {view==='agent'&&<p className="mt-3 text-sm text-slate-300">Task expense {money(row.item_cost_ngn)} · Transport {money(row.travel_cost_ngn)} · Agent fee {money(row.agent_compensation_ngn)}</p>}
        {row.quoted_total_ngn!=null&&<p className="mt-3 text-sm text-slate-300">Total {money(row.quoted_total_ngn)} · Task costs {money(row.item_cost_ngn)} · Transport {money(row.travel_cost_ngn)} · Agent fee {money(row.agent_compensation_ngn)}</p>}
        {row.pay_later_accepted_at&&<p className="mt-2 text-sm text-amber-100">{row.settled_at?'Deferred balance settled':`${money(row.pay_later_amount)} deferred through Regional Manager obstacle removal · due ${date(row.pay_later_due)}${row.received_at_release!=null?' · still outstanding':''}`}</p>}
        {row.evidence_verified_at?<p className="mt-2 text-sm text-emerald-100">Work verified complete.</p>:row.evidence_submitted_at?<p className="mt-2 text-sm text-sky-100">Proof submitted; awaiting Forensics.</p>:null}
        {view==='forensic'&&['submitted','forensic_review'].includes(row.status)&&<div className="mt-5 border-t border-white/10 pt-4">
          <h3 className="font-black">Forensic costing (NGN)</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(['itemCostNgn','travelCostNgn','agentCompensationNgn','otherCostNgn','companyProfitNgn'] as const).map((key,i)=><label key={key} className={fieldClass}>{['Item cost','Travel cost','Agent compensation','Other costs','Company profit'][i]}<input type="number" min="0" step="0.01" value={costs[row.id]?.[key]??(key==='itemCostNgn'&&row.request_kind==='message'?'0':'')} onChange={e=>setCosts(old=>({...old,[row.id]:{...old[row.id],[key]:e.target.value}}))} className={inputClass}/></label>)}
          </div>
          <label className={`${fieldClass} mt-3`}>Forensic notes / distance and availability basis<textarea rows={2} maxLength={1500} value={costs[row.id]?.forensicNote||''} onChange={e=>setCosts(old=>({...old,[row.id]:{...old[row.id],forensicNote:e.target.value}}))} className={inputClass}/></label>
          <button disabled={busy===row.id+'quote'} onClick={()=>void act(row,'quote',{...Object.fromEntries(['itemCostNgn','travelCostNgn','agentCompensationNgn','otherCostNgn','companyProfitNgn'].map(key=>[key,Number(costs[row.id]?.[key]??(key==='itemCostNgn'&&row.request_kind==='message'?'0':'NaN'))])),forensicNote:costs[row.id]?.forensicNote||''})} className="mt-3 min-h-11 rounded bg-sky-100 px-4 py-3 text-xs font-black text-slate-950 disabled:opacity-50">Record cost and profit</button>
        </div>}
        {view==='mandate'&&row.status==='quoted'&&<button disabled={busy===row.id+'issue_ticket'} onClick={()=>void act(row,'issue_ticket')} className="mt-4 min-h-11 rounded bg-amber-200 px-4 py-3 text-xs font-black text-slate-950 disabled:opacity-50">Issue approval ticket to requester · {money(row.quoted_total_ngn)}</button>}
        {view==='mandate'&&row.status==='requester_accepted'&&<div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          {row.request_kind==='lawful_task'&&!row.regional_manager_id&&<div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className={fieldClass}>Regional Manager account ID{field('managerId','UUID')}</label>
            <button disabled={Boolean(busy)} onClick={()=>void act(row,'refer_obstacle',{managerId:entry.managerId})} className={secondary}>Refer for obstacle removal</button>
          </div>}
          {row.regional_manager_id&&<p className="text-sm">Obstacle removal: {row.pay_later_accepted_at?`requester accepted ${money(row.pay_later_amount)} due ${date(row.pay_later_due)}`:row.pay_later_amount?'waiting for requester acceptance':'waiting for the Regional Manager’s terms (full payment can still release the job)'}.</p>}
          {(!row.pay_later_amount||row.pay_later_accepted_at)&&<div className="grid gap-3 sm:grid-cols-2">
            <label className={fieldClass}>Amount actually received (NGN){field('receivedAmount','0 only when fully deferred')}</label>
            <label className={fieldClass}>Verified payment reference (if money received){field('fundingReference')}</label>
            {row.pay_later_accepted_at&&<label className={fieldClass}>Verified coverage for the deferred amount{field('coverageReference','Internal authorization or allocation reference')}</label>}
            <button disabled={Boolean(busy)||!entry.receivedAmount} onClick={()=>void act(row,'confirm_funding',{receivedAmount:entry.receivedAmount,fundingReference:entry.fundingReference,coverageReference:entry.coverageReference})} className={secondary}>Verify funding and release work</button>
          </div>}
        </div>}
        {view==='mandate'&&row.status==='funding_confirmed'&&<div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          {row.request_kind==='lawful_task'&&!row.posted_at&&row.received_at_release!=null&&<div className="grid gap-3 sm:grid-cols-2">
            {!row.regional_manager_id&&<label className={fieldClass}>Regional Manager account ID{field('managerId','UUID')}</label>}
            <label className={fieldClass}>Job type<select className={inputClass} value={entry.jobLabel||''} onChange={e=>update('jobLabel',e.target.value)}><option value="">Choose a type</option>{REACH_JOB_LABELS.map(label=><option key={label}>{label}</option>)}</select></label>
            <label className={fieldClass}>Town or area only (no Client details){field('serviceArea','e.g. Warri')}</label>
            <button disabled={Boolean(busy)} onClick={()=>void act(row,'publish_job',{managerId:entry.managerId,jobLabel:entry.jobLabel,serviceArea:entry.serviceArea})} className={secondary}>Publish to regional Agents</button>
          </div>}
          {handoff&&<aside aria-label="Regional job handoff" className="rounded-lg border border-emerald-300/20 bg-emerald-950/30 p-3 text-sm text-emerald-50">
              <p className="font-semibold">{handoff.status}</p>
              <p className="mt-1">{handoff.next}</p>
              <p className="mt-1 text-emerald-100/80">{handoff.note}</p>
          </aside>}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className={fieldClass}>Assign directly · active Agent account ID<input value={agentIds[row.id]||''} onChange={e=>setAgentIds(old=>({...old,[row.id]:e.target.value}))} className={inputClass} placeholder="Agent UUID"/></label>
            <button disabled={Boolean(busy)} onClick={()=>void act(row,'assign_agent',{agentId:agentIds[row.id]||''})} className={secondary}>Assign Agent</button>
          </div>
        </div>}
        {view==='regional'&&row.status==='requester_accepted'&&!row.pay_later_amount&&<div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
          <label className={fieldClass}>Amount to pay later (NGN){field('payLaterAmount','Amount the Client cannot pay now')}</label>
          <label className={fieldClass}>Agreed due date (WAT)<input className={inputClass} type="date" value={entry.dueDate||''} onChange={e=>update('dueDate',e.target.value)}/></label>
          <label className={fieldClass}>Written terms the Client will see{field('terms','Explain what is deferred and how to settle')}</label>
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'offer_pay_later',{amount:entry.payLaterAmount,dueDate:entry.dueDate,terms:entry.terms})} className={secondary}>Offer pay-later terms</button>
        </div>}
        {view==='regional'&&row.status==='requester_accepted'&&row.pay_later_due&&date(row.pay_later_due)<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lagos'}).format(new Date())&&
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'clear_expired_offer')} className={secondary}>Clear expired terms</button>}
        {view==='agent'&&row.status==='assigned'&&<button disabled={Boolean(busy)} onClick={()=>void act(row,'start_movement')} className={secondary}>Accept assignment and begin movement</button>}
        {view==='agent'&&row.status==='in_movement'&&!row.evidence_submitted_at&&<div className="mt-4 grid gap-3 sm:grid-cols-2">
          {row.evidence_return_note&&<p className="text-sm text-amber-100 sm:col-span-2">Forensics returned the evidence: {row.evidence_return_note}</p>}
          <label className={fieldClass}>Evidence type<select value={entry.evidenceKind||'original_receipt'} onChange={e=>update('evidenceKind',e.target.value)} className={inputClass}><option value="original_receipt">Original receipt</option><option value="handoff_record">Handoff record</option></select></label>
          <label className={fieldClass}>Private evidence reference{field('evidenceReference','Record ID for the original receipt or signed handoff')}</label>
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'complete',{evidenceKind:entry.evidenceKind||'original_receipt',evidenceReference:entry.evidenceReference})} className={secondary}>Submit proof for review</button>
        </div>}
        {view==='forensic'&&row.status==='in_movement'&&row.evidence_reference&&<div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          <p>Review the original {row.evidence_kind==='original_receipt'?'receipt':'handoff record'} using this reference: <strong>{row.evidence_reference}</strong>. A rewritten or enhanced copy is not payment evidence.</p>
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'verify_completion',{evidenceReference:row.evidence_reference})} className={secondary}>Verify work completed</button>
          <label className={fieldClass}>Correction note (if returning proof){field('evidenceNote')}</label>
          <button disabled={Boolean(busy)||!entry.evidenceNote} onClick={()=>void act(row,'return_evidence',{evidenceReference:row.evidence_reference,evidenceNote:entry.evidenceNote})} className={secondary}>Return evidence to Agent</button>
        </div>}
        {row.evidence_verified_at&&Number(row.agent_compensation_ngn)>0&&<p className="mt-2 text-sm text-slate-300">Agent fee: {row.agent_paid_at?'paid and verified':'payment not yet verified'}</p>}
        {view==='forensic'&&row.status==='completed'&&row.evidence_verified_at&&Number(row.agent_compensation_ngn)>0&&!row.agent_paid_at&&<div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
          <label className={fieldClass}>Amount actually paid to the Agent (NGN){field('agentPaidAmount',String(row.agent_compensation_ngn))}</label>
          <label className={fieldClass}>Verified Agent payout reference{field('agentPaymentReference')}</label>
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'settle_agent_fee',{receivedAmount:entry.agentPaidAmount,agentPaymentReference:entry.agentPaymentReference})} className={secondary}>Verify Agent fee paid</button>
        </div>}
        {view==='forensic'&&row.status==='completed'&&row.pay_later_accepted_at&&!row.settled_at&&<div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
          <label className={fieldClass}>Deferred amount actually received (NGN){field('settledAmount',String(row.pay_later_amount))}</label>
          <label className={fieldClass}>Verified settlement reference{field('settlementReference')}</label>
          <button disabled={Boolean(busy)} onClick={()=>void act(row,'settle_deferred',{receivedAmount:entry.settledAmount,settlementReference:entry.settlementReference})} className={secondary}>Verify deferred balance settled</button>
        </div>}
      </article>})}
    </div>
  </main>
}
