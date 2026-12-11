'use client'
import {useCallback,useEffect,useState} from 'react'
import Link from 'next/link'
import {useAuth} from '@/lib/auth-provider'

type Job={id:string;agent_id:string;agent_name:string;title:string;location:string;instructions:string;customer_label:string;deadline:string|null;status:string;evidence:string|null;review_note:string|null;expense_ngn:number;transport_ngn:number;agent_fee_ngn:number;company_fee_ngn:number;total:number;received:number;outstanding:number;agent_paid:number;expense_advanced:number}
type Entry={id:string;job_id:string;action:string;note:string;created_at:string}
type MoneyEntry={id:string;job_id:string;kind:string;amount_ngn:number;reference:string;note:string;created_at:string}
const ngn=(x:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(x)
const initial={title:'',location:'',instructions:'',customer:'',agentId:'',deadline:'',expense:'0',transport:'0',agentFee:'',companyFee:'0'}
const field='w-full rounded-xl border border-white/20 bg-slate-950 p-3 text-sm text-white'
const button='rounded-xl border border-emerald-300/40 bg-emerald-300/10 px-4 py-2 text-sm font-bold text-emerald-100 disabled:opacity-40'
export default function StabilityJobPickups({mode}:{mode:'admin'|'agent'|'regional'}){
 const {user,token,isInitialized,isLoading}=useAuth()
 const [jobs,setJobs]=useState<Job[]>([]),[agents,setAgents]=useState<{id:string;name:string}[]>([]),[events,setEvents]=useState<Entry[]>([]),[ledger,setLedger]=useState<MoneyEntry[]>([])
 const [form,setForm]=useState(initial),[notes,setNotes]=useState<Record<string,string>>({}),[amounts,setAmounts]=useState<Record<string,string>>({}),[refs,setRefs]=useState<Record<string,string>>({}),[kinds,setKinds]=useState<Record<string,string>>({})
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 const admin=mode==='admin'
 const load=useCallback(async()=>{
  if(!token)return
  const res=await fetch('/api/stability/job-pickups',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
  const d=await res.json()
  if(!res.ok)throw new Error(d.error||'Cannot load job pickups')
  if((mode==='regional'&&!d.regional)||(mode==='admin'&&!d.admin))throw new Error('This workshop requires the approved position.')
  setJobs(d.jobs);setAgents(d.agents);setEvents(d.events);setLedger(d.ledger)
 },[token,mode])
 useEffect(()=>{if(!isInitialized||isLoading)return;if(!token){setLoading(false);setError('Sign in to continue');return}
  if((admin&&user?.role!=='admin')||(mode==='agent'&&user?.role!=='agent')){setLoading(false);setError('This workshop belongs to the authorized department.');return}
  load().catch(e=>setError(e.message)).finally(()=>setLoading(false))
  const interval=setInterval(()=>{load().catch(()=>{})},20000);return()=>clearInterval(interval)
 },[isInitialized,isLoading,token,user?.role,admin,mode,load])
 async function act(body:Record<string,unknown>){
  if(!token||busy)return false
  setBusy(true);setError('');setMessage('')
  try{const res=await fetch('/api/stability/job-pickups',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
   const d=await res.json();if(!res.ok)throw new Error(d.error||'Unable to record action')
   setMessage('Job record updated.');await load();return true
  }catch(e){setError(e instanceof Error?e.message:'Unable to update job');return false}finally{setBusy(false)}
 }
 const set=(key:keyof typeof initial,value:string)=>setForm(f=>({...f,[key]:value}))
 async function offer(e:React.FormEvent){e.preventDefault();const ok=await act({...form,action:'offer',deadline:form.deadline?new Date(form.deadline).toISOString():null,expense:Number(form.expense),transport:Number(form.transport),agentFee:Number(form.agentFee),companyFee:Number(form.companyFee)});if(ok)setForm(initial)}
 if(loading||isLoading||!isInitialized)return <main className="p-6 text-slate-200">Opening Job Pickups…</main>
 return <main className="weave-operating-environment mx-auto max-w-5xl space-y-6 px-4 pb-24 pt-6 text-white">
  <Link className="text-xs text-emerald-200" href={admin?'/admin/control-center':mode==='regional'?'/weave/lifestyles/regional-manager/workspace':'/agent/work'}>← Return to work</Link>
  <header><p className="text-xs uppercase tracking-widest text-emerald-300">{admin?'A Time · Administrations':mode==='regional'?'Regional Management · Supervision':'Stability · Agent'}</p><h1 className="mt-2 text-3xl font-black">Job Pickups</h1><p className="mt-2 text-sm text-slate-300">Paid physical assignments. Accept work when available, record completion and keep earnings distinct from customer settlement.</p></header>
  {error&&<p role="alert" className="rounded-xl border border-red-400/40 p-3 text-red-200">{error}</p>}
  {message&&<p role="status" className="text-emerald-200">{message}</p>}
  {admin&&user?.role==='admin'&&<form onSubmit={offer} className="space-y-3 rounded-2xl border border-white/15 p-4">
   <h2 className="text-lg font-bold">Offer a paid assignment</h2>
   <label className="block text-sm">Agent<select className={field} required value={form.agentId} onChange={e=>set('agentId',e.target.value)}><option value="">Choose active Agent</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
   {(['title','location','customer'] as const).map(k=><label key={k} className="block text-sm">{k==='customer'?'Customer reference (minimum necessary information)':k==='title'?'Job title':'Location'}<input className={field} required maxLength={k==='location'?200:160} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
   <label className="block text-sm">Instructions<textarea className={field} required maxLength={4000} value={form.instructions} onChange={e=>set('instructions',e.target.value)}/></label>
   <label className="block text-sm">Deadline (optional, local time)<input type="datetime-local" className={field} value={form.deadline} onChange={e=>set('deadline',e.target.value)}/></label>
   <div className="grid grid-cols-2 gap-3">{(['expense','transport','agentFee','companyFee'] as const).map(k=><label className="text-sm" key={k}>{{expense:'Direct job expense',transport:'Transportation',agentFee:'Agent earning',companyFee:'Company charge'}[k]} (NGN)<input className={field} required type="number" min={k==='agentFee'?1:0} max={100000000} step="1" value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}</div>
   <p className="text-sm">Total quotation: <strong>{ngn(Number(form.expense)+Number(form.transport)+Number(form.agentFee)+Number(form.companyFee))}</strong></p>
   <button className={button} disabled={busy} type="submit">Send job notification</button>
  </form>}
  <section className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">{admin?'Company assignments':mode==='regional'?'Regional assignments':'My assignments'}</h2><button className={button} onClick={()=>load().catch(e=>setError(e.message))}>Refresh</button></div>
   {!jobs.length&&<p className="text-sm text-slate-400">No recorded jobs.</p>}
   {jobs.map(j=>{
    const mine=mode==='agent'&&j.agent_id===user?.id
    const actions=admin?(j.status==='submitted'?['complete','return']:['offered','accepted'].includes(j.status)?['cancel']:[]):mine?(j.status==='offered'?['accept','decline']:j.status==='accepted'?['start','submit']:j.status==='in_progress'?['submit']:[]):[]
    return <article key={j.id} className="space-y-3 rounded-2xl border border-white/15 p-4">
     <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl font-bold">{j.title}</h3><span className="rounded-lg bg-white/10 px-2 py-1 text-xs">{j.status.replaceAll('_',' ')}</span></div>
     <p className="text-sm text-slate-300">{j.location} · {j.agent_name}{j.deadline?' · Due '+new Date(j.deadline).toLocaleString():''}</p><p className="text-sm">Customer: {j.customer_label}</p><p className="whitespace-pre-wrap text-sm">{j.instructions}</p>
     <div className="grid grid-cols-2 gap-2 text-sm">{[['Job expense',j.expense_ngn],['Transport',j.transport_ngn],['Agent earning',j.agent_fee_ngn],['Company charge',j.company_fee_ngn],['Total',j.total],['Customer paid',j.received],['Outstanding',j.outstanding],['Agent paid',j.agent_paid],['Expense advanced',j.expense_advanced]].map(([label,value])=><div className="rounded-lg border border-white/10 p-2" key={String(label)}><p className="text-xs text-slate-400">{label}</p><strong>{ngn(Number(value))}</strong></div>)}</div>
     {j.evidence&&<p className="whitespace-pre-wrap text-sm">Evidence: {j.evidence}</p>}{j.review_note&&<p className="whitespace-pre-wrap text-sm">Review: {j.review_note}</p>}
     {(actions.length>0||admin)&&<label className="block text-sm">Evidence, reconciliation note or reason<textarea className={field} maxLength={4000} value={notes[j.id]||''} onChange={e=>setNotes(n=>({...n,[j.id]:e.target.value}))}/></label>}
     <div className="flex flex-wrap gap-2">{actions.map(action=><button className={button} disabled={busy||(['submit','complete','return','cancel','decline'].includes(action)&&!notes[j.id]?.trim())} key={action} onClick={()=>void act({id:j.id,action,note:notes[j.id]||''})}>{({accept:'Pick up job',decline:'Decline',start:'Start work',submit:'Submit completion evidence',complete:'Verify completion',return:'Return for correction',cancel:'Cancel offer'} as Record<string,string>)[action]}</button>)}</div>
     {admin&&!['cancelled','declined'].includes(j.status)&&<div className="space-y-2 border-t border-white/10 pt-3"><h4 className="text-sm font-bold">Record verified external payment</h4><p className="text-xs text-slate-400">Records only. This does not transfer money or credit a wallet.</p><select className={field} value={kinds[j.id]||'customer_receipt'} onChange={e=>setKinds(n=>({...n,[j.id]:e.target.value}))}><option value="customer_receipt">Customer payment</option><option value="agent_payout">Agent payout</option><option value="expense_advance">Expense advance</option></select><input aria-label="Amount NGN" className={field} placeholder="Amount NGN" type="number" min="1" step="1" value={amounts[j.id]||''} onChange={e=>setAmounts(n=>({...n,[j.id]:e.target.value}))}/><input aria-label="External payment reference" className={field} placeholder="External transaction reference" value={refs[j.id]||''} onChange={e=>setRefs(n=>({...n,[j.id]:e.target.value}))}/><button className={button} disabled={busy||!notes[j.id]?.trim()||!refs[j.id]?.trim()||Number(amounts[j.id])<=0} onClick={()=>void act({id:j.id,action:'money',kind:kinds[j.id]||'customer_receipt',amount:Number(amounts[j.id]),reference:refs[j.id],note:notes[j.id]})}>Record payment</button></div>}
     <details className="text-sm"><summary>Activity and records</summary>{events.filter(e=>e.job_id===j.id).map(e=><p className="mt-2 text-xs text-slate-300" key={e.id}>{new Date(e.created_at).toLocaleString()} · {e.action} · {e.note}</p>)}{ledger.filter(e=>e.job_id===j.id).map(e=><p className="mt-2 text-xs text-slate-300" key={e.id}>{e.kind} · {ngn(e.amount_ngn)} · {e.reference} · {e.note}</p>)}</details>
    </article>
   })}
  </section>
 </main>
}
