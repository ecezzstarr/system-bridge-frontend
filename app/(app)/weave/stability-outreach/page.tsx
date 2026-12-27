'use client'
import {useCallback,useEffect,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {useAuth} from '@/lib/auth-provider'
import {Building2,MapPin,Handshake,ShieldCheck,Wallet} from 'lucide-react'
const money=(n:unknown)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(Number(n||0))
const input='block min-h-11 w-full rounded-lg border border-[#8ca19a] bg-white px-3 py-2 text-[#16383a]'
const button='inline-flex min-h-11 items-center justify-center rounded-lg bg-[#214d49] px-4 py-2 text-sm font-bold !text-white disabled:opacity-50'
const labels:Record<string,string>={draft:'Awaiting verified company funding',available:'Available to regional Agents',claimed:'Assigned visit',review:'Mandate review',verified:'Verified · payout due',paid:'Payout recorded',cancelled:'Cancelled draft'}
type Job={id:string;company_name:string;service_area:string;public_address:string|null;assignment:string;reward_ngn:string;transport_ngn:string;status:string;agent_id:string|null;evidence_reference:string|null;interaction_summary:string|null;interaction_seconds:number|null;return_note:string|null;funding_reference:string|null;payout_reference:string|null;can_claim:boolean}
export default function StabilityOutreachPage(){
 const {user,token,isInitialized}=useAuth()
 const [jobs,setJobs]=useState<Job[]>([]),[managers,setManagers]=useState<{id:string;name:string}[]>([]),[positions,setPositions]=useState<string[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[error,setError]=useState('')
 const headers=useCallback(()=>({'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}),[token])
 const refresh=useCallback(async()=>{setLoading(true);try{const r=await fetch('/api/stability/outreach',{headers:headers(),cache:'no-store'});const j=await r.json();if(!r.ok||!j.success)throw Error(j.error||'Visits unavailable');setJobs(j.jobs);setManagers(j.managers);setPositions(j.positions);setError('')}catch(e){setJobs([]);setError(e instanceof Error?e.message:'Visits unavailable')}finally{setLoading(false)}},[headers])
 useEffect(()=>{if(isInitialized&&user)void refresh()},[isInitialized,user?.id,refresh])
 async function act(action:string,job?:Job,event?:FormEvent<HTMLFormElement>){
  event?.preventDefault();if(busy)return
  const data:Record<string,unknown>=event?Object.fromEntries(new FormData(event.currentTarget)):{};for(const key of ['followupAllowed','connectionConfirmed'])if(key in data)data[key]=data[key]==='on'
  setBusy(true);setError('');setMessage('')
  try{const r=await fetch('/api/stability/outreach',{method:'POST',headers:headers(),body:JSON.stringify({...data,action,jobId:job?.id,evidenceReference:action==='verify'||action==='return'?job?.evidence_reference:data.evidenceReference})});const j=await r.json();if(!r.ok||!j.success)throw Error(j.error||'Action unavailable');setMessage(labels[j.status]||j.status);await refresh()}catch(e){setError(e instanceof Error?e.message:'Action unavailable')}finally{setBusy(false)}
 }
 const totals=jobs.reduce((a,j)=>{if(j.status==='available')a.available++;if(j.status==='verified')a.due+=Number(j.reward_ngn)+Number(j.transport_ngn);if(j.status==='paid')a.paid++;return a},{available:0,due:0,paid:0})
 if(!isInitialized)return <main className="p-5">Opening Stability…</main>
 if(!user)return <main className="p-5"><Link href="/login">Sign in to Weave</Link></main>
 return <main className="mx-auto max-w-6xl space-y-5 px-3 py-5 text-[#183e3d] sm:px-5" data-stability-outreach>
  <header className="rounded-2xl border border-[#829e96] bg-[linear-gradient(130deg,#fffef7,#d9e7df)] p-5 shadow-[inset_0_2px_2px_white,0_4px_0_#91a49b]">
   <Link href={user.role==='admin'?'/admin/job-publishing':user.role==='agent'?'/agent/work':'/weave/reach-delivery?view=mandate'} className="font-semibold underline">Return to work</Link>
   <p className="mt-4 text-xs font-bold uppercase tracking-widest">Stability · business visits</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Physical outreach</h1>
   <p className="mt-2 max-w-2xl text-sm leading-6">Visit a real business, introduce Weave through a willing conversation of at least five minutes, and hand a genuine interested connection to Mandate. A File Folder sale is not required for the verified visit reward. Do not pressure anyone who declines.</p>
   <div className="mt-4 grid grid-cols-3 gap-2">{[[Building2,'Available',totals.available],[Wallet,'Verified payout due',money(totals.due)],[ShieldCheck,'Paid visits',totals.paid]].map(([Icon,label,value]:any)=><div key={label} className="min-w-0 rounded-lg border border-[#99aea7] bg-white p-2"><Icon size={18}/><p className="text-xs">{label}</p><p className="break-words text-sm font-bold sm:text-xl">{value}</p></div>)}</div>
  </header>
  <div className="flex items-center gap-3"><button className={button} disabled={loading||busy} onClick={()=>void refresh()}>Refresh instrument</button>{loading&&<span role="status">Checking assignments…</span>}</div>
  {error&&<p role="alert" className="rounded-lg bg-[#ffe8d9] p-3 font-semibold">{error}</p>}{message&&<p role="status" className="rounded-lg bg-[#dcf0df] p-3 font-semibold">{message}</p>}
  {user.role==='admin'&&<section className="rounded-xl border border-[#829e96] bg-[#f4f7f0] p-4"><h2 className="text-xl font-bold">Prepare a company visit</h2><p className="text-sm">This creates an unfunded draft. Forensics must verify the exact reserved budget before an Agent can claim.</p>
   <form onSubmit={e=>act('create',undefined,e)} className="mt-4 grid gap-3 sm:grid-cols-2">
    <label>Business name<input className={input} name="companyName" required maxLength={160}/></label>
    <label>Town / operating area<input className={input} name="serviceArea" required maxLength={120}/></label>
    <label>Public business address<input className={input} name="publicAddress" required maxLength={300}/></label>
    <label>Regional Manager<select className={input} name="managerId" defaultValue="" required><option value="" disabled>Choose region</option>{managers.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    <label>Reward (NGN)<input className={input} name="rewardNgn" type="number" min="1" step=".01" defaultValue="6000" required/></label>
    <label>Transport provision (NGN)<input className={input} name="transportNgn" type="number" min="0" step=".01" defaultValue="0" required/></label>
    <label className="sm:col-span-2">Assignment<textarea className={input} name="assignment" required minLength={12} maxLength={700} defaultValue="Introduce Weave to a willing manager, confirm their business needs and ask whether they want Mandate to follow up." /></label>
    <button className={button} disabled={busy||loading||!managers.length}>Prepare unfunded draft</button>
   </form>
  </section>}
  {!loading&&!error&&!jobs.length&&<p className="rounded-xl border border-[#829e96] bg-white p-4">No authorized business visits are in your queue yet.</p>}
  {jobs.map(j=><section key={j.id} className="rounded-xl border border-[#829e96] bg-[#f4f7f0] p-4 shadow-sm">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-wider">{labels[j.status]}</p><h2 className="text-xl font-bold">{j.company_name}</h2><p className="flex items-center gap-1 text-sm"><MapPin size={16}/>{j.service_area}</p></div><div className="rounded-lg bg-[#dbece2] p-3"><p className="text-xs">Reward · transport shown separately</p><p className="text-xl font-bold">{money(j.reward_ngn)}</p><p className="text-sm">Transport: {money(j.transport_ngn)}</p></div></div>
   <p className="mt-3 leading-6">{j.assignment}</p>{j.public_address&&<p className="mt-2 font-semibold">Public visit address: {j.public_address}</p>}{j.return_note&&<p className="mt-2 font-semibold">Returned for correction: {j.return_note}</p>}
   {j.evidence_reference&&<div className="mt-3 rounded-lg border border-[#9caea3] bg-white p-3"><p>Recorded interaction: {j.interaction_seconds} seconds</p><p>Evidence reference: {j.evidence_reference}</p><p>{j.interaction_summary}</p></div>}
   {j.status==='draft'&&user.role==='admin'&&<button className={button+' mt-3'} disabled={busy} onClick={()=>act('cancel_draft',j)}>Cancel unfunded draft</button>}
   {j.status==='draft'&&positions.includes('forensic')&&<form className="mt-3 grid gap-2" onSubmit={e=>act('fund',j,e)}><label>Verified reserved company funding reference<input className={input} name="fundingReference" minLength={6} required/></label><label>Exact provision (NGN)<input className={input} name="amountNgn" type="number" step=".01" defaultValue={(Number(j.reward_ngn)+Number(j.transport_ngn)).toFixed(2)} required/></label><button className={button} disabled={busy}>Verify reserved budget and publish</button></form>}
   {j.status==='available'&&j.can_claim&&!j.agent_id&&<button className={button+' mt-3'} disabled={busy} onClick={()=>act('claim',j)}><Handshake className="mr-2" size={17}/>Claim business visit</button>}
   {j.status==='claimed'&&j.agent_id===user.id&&<form className="mt-3 grid gap-2" onSubmit={e=>act('submit',j,e)}><label>Duration in seconds (at least 300)<input className={input} name="interactionSeconds" type="number" min="300" required/></label><label>Private evidence or handoff reference<input className={input} name="evidenceReference" minLength={6} maxLength={160} required/></label><label>Business needs and willing interaction summary<textarea className={input} name="interactionSummary" minLength={20} maxLength={1000} required/></label><label className="flex gap-2"><input name="followupAllowed" type="checkbox" required/>The business freely agreed to Mandate follow-up.</label><button className={button} disabled={busy}>Submit to Mandate</button></form>}
   {j.status==='review'&&positions.includes('mandate')&&j.agent_id!==user.id&&<><form className="mt-3 grid gap-2" onSubmit={e=>act('verify',j,e)}><label>Independent contact and consent review<textarea className={input} name="reviewNote" required minLength={10} maxLength={400}/></label><label className="flex gap-2"><input type="checkbox" name="connectionConfirmed" required/>I independently confirmed the willing interaction and handoff.</label><button className={button} disabled={busy}>Verify connection · reward due</button></form><form className="mt-3 grid gap-2" onSubmit={e=>act('return',j,e)}><label>Return reason<textarea name="reviewNote" className={input} required minLength={10} maxLength={400}/></label><button className={button} disabled={busy}>Return evidence</button></form></>}
   {j.status==='verified'&&positions.includes('forensic')&&j.agent_id!==user.id&&<form className="mt-3 grid gap-2" onSubmit={e=>act('settle',j,e)}><label>Actual payout reference<input className={input} name="payoutReference" minLength={6} required/></label><label>Exact paid amount (NGN)<input className={input} name="amountNgn" type="number" step=".01" defaultValue={(Number(j.reward_ngn)+Number(j.transport_ngn)).toFixed(2)} required/></label><p className="text-sm">Only record an actual completed payout. This does not send funds.</p><button className={button} disabled={busy}>Record verified payout</button></form>}
   {j.status==='paid'&&<p className="mt-3 font-semibold">Forensics has recorded actual payment. This is not a Client sale.</p>}
  </section>)}
 </main>
}
