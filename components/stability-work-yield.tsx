'use client'

import {useEffect,useState} from 'react'

type Counts=Record<string,number|null>
type Operation={id:string;label:string}
const endpoint='/api/admin/company-movement?view=stability-work-yield'
const groups=[
  ['Work in the 14-day cohort',[
    ['posted','Posted'],['assigned','Has an Agent assignment'],['started','Movement started'],['verified','Completion evidence verified'],
    ['waiting_assignment','Open, waiting for an Agent'],['assigned_open','Open, already assigned'],['completion_unknown','Recorded complete without verified evidence'],
    ['closed_without_completion','Cancelled or declined'],
  ]],
  ['Separate settlement outcomes',[
    ['verified_with_agent_fee','Verified jobs with an Agent fee'],['agent_fee_paid','Agent fee recorded paid'],
    ['accepted_repayments','Client repayments accepted'],['client_repaid','Client repayment recorded'],
  ]],
  ['Older open work (outside this cohort)',[['older_open','Still open']]],
] as const

export function StabilityWorkYield({token}:{token:string|null|undefined}){
  const [options,setOptions]=useState<Operation[]|null>(null)
  const [operation,setOperation]=useState('')
  const [report,setReport]=useState<{operation:string;counts:Counts}|null>(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!token)return
    const controller=new AbortController()
    setOptions(null)
    setError('')
    fetch(endpoint,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        const result=await response.json()
        if(!response.ok)throw Error(result.error||'Work Yield is unavailable.')
        if(!controller.signal.aborted)setOptions(result.operations)
      })
      .catch(error=>{if(!controller.signal.aborted)setError(error.message)})
    return ()=>controller.abort()
  },[token])
  useEffect(()=>{
    if(!token||!operation)return
    const controller=new AbortController()
    setError('')
    setReport(null)
    fetch(endpoint+'&operation='+encodeURIComponent(operation),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        const result=await response.json()
        if(!response.ok)throw Error(result.error||'Work Yield is unavailable.')
        if(!controller.signal.aborted)setReport({operation,counts:result.counts})
      })
      .catch(error=>{if(!controller.signal.aborted)setError(error.message)})
    return ()=>controller.abort()
  },[token,operation,revision])
  const counts=report?.operation===operation?report.counts:null
  return <section className="space-y-3 rounded-xl border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]" aria-labelledby="work-yield-heading">
    <h2 id="work-yield-heading" className="text-xl font-bold">Work Yield · Stability</h2>
    <p className="text-sm">Choose a regional operation. This pilot follows physical jobs from the day they were posted. A Regional Manager’s operation is not a fixed geographic territory.</p>
    <div className="flex flex-wrap items-end gap-2">
      <label className="block text-sm font-semibold">Regional operation
        <select className="mt-1 block min-h-11 max-w-full rounded-md border border-[#817565] bg-white px-2" value={operation} onChange={event=>setOperation(event.target.value)} disabled={!options?.length}>
          <option value="">Choose one operation</option>
          {options?.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <button type="button" className="min-h-11 rounded-md bg-[#19344e] px-3 text-sm font-semibold text-white disabled:opacity-60" disabled={!counts} onClick={()=>setRevision(n=>n+1)}>Refresh Work Yield</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {!error&&options?.length===0&&<p>No regional operation has posted a physical job yet.</p>}
    {!error&&operation&&!counts&&<p role="status">Loading Work Yield…</p>}
    {counts?.posted===0&&<p role="status">No posted work to measure in the last 14 days. Older open work is shown separately.</p>}
    {counts&&<>
      <div className="grid gap-3 md:grid-cols-3">{groups.map(([heading,fields])=><section className="min-w-0 rounded-md border border-[#b69a65] p-3" key={heading}>
        <h3 className="mb-2 font-semibold">{heading}</h3>
        <dl className="space-y-1 text-sm">{fields.map(([key,label])=><div className="flex justify-between gap-2" key={key}><dt className="min-w-0 break-words">{label}</dt><dd className="shrink-0 tabular-nums">{counts[key]}</dd></div>)}</dl>
      </section>)}</div>
      <p className="text-sm">Oldest open job in the cohort: {counts.oldest_open_hours===null?'None':counts.oldest_open_hours+' h since posting'}. Oldest open job outside the cohort: {counts.oldest_backlog_hours===null?'None':counts.oldest_backlog_hours+' h since posting'}.</p>
      <p className="text-sm">Assignment time is not recorded. Queue age is measured from posting; these figures do not infer a claim time, show individual records, or move funds.</p>
    </>}
  </section>
}
