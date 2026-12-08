'use client'

import Link from 'next/link'
import {useEffect,useId,useRef,useState} from 'react'
import {getClientToken} from '@/lib/client-auth'

type Person={id:string;name:string}
type Lead=Person&{manager_id:string|null}
type Report={managers:Person[];leads:Lead[];assistants:(Person&{lead_id:string})[]}
const path='/api/admin/regional-managers'
const headers=()=>{
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
const control='mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[#baab8c] bg-white px-2 text-slate-900'
const button='min-h-11 rounded-lg border border-[#baab8c] px-3 font-semibold disabled:opacity-50'

export function RegionalTeamSetup(){
 const [open,setOpen]=useState(false)
 const [data,setData]=useState<Report|null>(null)
 const [managerId,setManagerId]=useState('')
 const [leadId,setLeadId]=useState('')
 const [review,setReview]=useState<{manager:Person;lead:Lead}|null>(null)
 const [error,setError]=useState('')
 const [result,setResult]=useState('')
 const [busy,setBusy]=useState(false)
 const [version,reload]=useState(0)
 const locked=useRef(false)
 const managerField=useId(),leadField=useId()
 useEffect(()=>{
  if(!open)return
  const controller=new AbortController()
  setError('')
  fetch(path+'?view=team_setup',{headers:headers(),cache:'no-store',signal:controller.signal})
   .then(async r=>{
    const report=await r.json()
    if(!r.ok||!Array.isArray(report.managers)||!Array.isArray(report.leads)||!Array.isArray(report.assistants))
     throw Error(report.error||'Regional team records could not be checked.')
    if(!controller.signal.aborted)setData(report)
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message)})
  return()=>controller.abort()
 },[open,version])
 const manager=data?.managers.find(person=>person.id===managerId)
 const leads=data?.leads.filter(person=>person.id!==managerId&&(!person.manager_id||person.manager_id===managerId))??[]
 const lead=leads.find(person=>person.id===leadId)
 const assistants=lead?data?.assistants.filter(person=>person.lead_id===lead.id)??[]:[]
 const linked=Boolean(manager&&lead&&lead.manager_id===manager.id)
 function choosePreview(){
  if(!manager||!lead||linked||locked.current)return
  setError('');setResult('');setReview({manager,lead})
 }
 async function confirm(){
  const pair=review
  if(!pair||locked.current)return
  locked.current=true;setBusy(true);setError('')
  try{
   const r=await fetch(path,{method:'POST',headers:headers(),body:JSON.stringify({
    action:'assign_distribution_manager',userId:pair.lead.id,regionalManagerId:pair.manager.id,requireUnassigned:true,
   })})
   const response=await r.json()
   if(!r.ok||response?.assignment?.regional_manager_user_id!==pair.manager.id||response?.assignment?.distribution_manager_user_id!==pair.lead.id)
    throw Error(response.error||'The assignment could not be verified. Refresh the team before trying again.')
   setData(previous=>previous?{...previous,leads:previous.leads.map(l=>l.id===pair.lead.id?{...l,manager_id:pair.manager.id}:l)}:null)
   setReview(null)
   setResult(pair.manager.name+' and '+pair.lead.name+' are linked. They can start work together.')
  }catch(e){setReview(null);setData(null);setError(e instanceof Error?e.message:'The team could not be saved.')}
  finally{locked.current=false;setBusy(false)}
 }
 const caption=(person:Person)=>person.name+' · '+person.id.slice(0,8)
 return <section aria-label="Regional team setup" className="my-3 min-w-0 scroll-mt-20 rounded-xl border border-[#d7c8a9] bg-[#fffdf6] p-3 text-sm leading-relaxed text-slate-900 sm:p-4">
  <h3 className="text-base font-semibold">Start a regional team</h3>
  <p className="mt-1">Connect two people who already hold their positions. Leave the assistant seat open if it isn’t filled.</p>
  {!open?<button type="button" className={button+' mt-2'} onClick={()=>setOpen(true)}>Choose appointed people</button>:<>
   {error&&<div className="mt-2 text-rose-800"><p role="alert">{error}</p><button type="button" className={button+' mt-2'} onClick={()=>reload(v=>v+1)}>Refresh appointments</button></div>}
   {!data&&!error&&<p role="status" className="mt-2">Checking appointments…</p>}
   {data&&<>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
     <label htmlFor={managerField}>Regional Manager
      <select id={managerField} className={control} disabled={busy} value={managerId} onChange={e=>{
       setManagerId(e.target.value);setLeadId('');setReview(null);setResult('');setError('')
      }}><option value="">Choose an appointed manager</option>
       {data.managers.map(m=><option key={m.id} value={m.id}>{caption(m)}</option>)}
      </select>
     </label>
     <label htmlFor={leadField}>Lead Distribution Manager
      <select id={leadField} className={control} disabled={busy||!manager} value={leadId} onChange={e=>{
       setLeadId(e.target.value);setReview(null);setResult('');setError('')
      }}><option value="">Choose an employed lead</option>
       {leads.map(l=><option key={l.id} value={l.id}>{caption(l)}{l.manager_id?' · already linked':''}</option>)}
      </select>
     </label>
    </div>
    {!data.managers.length&&<p className="mt-2">No active appointments found. <Link href="/admin/regional-manager-applications" className="underline">Review Regional Manager applications</Link>.</p>}
    {manager&&!leads.length&&<p className="mt-2">No eligible lead is available here. <Link href="/admin/distribution-employment" className="underline">Review Distribution Manager employment</Link>.</p>}
    {lead&&<div className="mt-3">
     <p><strong>Assistants:</strong> {assistants.length?assistants.map(person=>person.name).join(', '):'No assistant appointed. This does not delay the team.'}</p>
     {linked&&!result&&<p className="mt-1">This pair is already linked and can start work.</p>}
     {!linked&&!review&&<button type="button" className={button+' mt-2'} onClick={choosePreview}>Review team assignment</button>}
    </div>}
    {review&&<section aria-label="Confirm regional team" className="mt-3 border-t border-[#d7c8a9] pt-3">
     <p><strong>{review.manager.name}</strong> will oversee <strong>{review.lead.name}</strong>. This records their regional work assignment. It does not hire, change pay, or move either person from another region.</p>
     <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" className={button+' bg-[#25394a] text-white'} onClick={()=>void confirm()} disabled={busy}>Confirm team assignment</button>
      <button type="button" className={button} disabled={busy} onClick={()=>setReview(null)}>Cancel</button>
     </div>
    </section>}
    {result&&<p role="status" className="mt-3 font-semibold text-emerald-800">{result}</p>}
    <details className="mt-3 border-t border-[#d7c8a9] pt-2">
     <summary className="min-h-11 cursor-pointer font-semibold">What each person does first</summary>
     <ul className="space-y-1 pb-1">
      <li><strong>Regional Manager:</strong> Agree on the first priority with the lead. Assign a task in the Regional Manager workspace and check the result.</li>
      <li><strong>Lead Distribution Manager:</strong> Open the assigned work, record progress and bring blockers back to the Regional Manager.</li>
      <li><strong>Assistant:</strong> Administrations checks eligibility. The lead makes the appointment and then assigns the assistant’s work.</li>
     </ul>
    </details>
   </>}
  </>}
 </section>
}
