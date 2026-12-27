'use client'

import { ATimeEmblemChamber } from '@/components/weave/a-time-emblem-chamber'
import styles from '@/components/weave/a-time-operations.module.css'
import { useEffect, useState, type FormEvent } from 'react'
import { getClientToken } from '@/lib/client-auth'
import { BRIDGING_MAX_NGN, BRIDGING_MIN_NGN } from '@/lib/hope-bridging-policy'
import { REACH_JOB_LABELS } from '@/lib/reach-physical-jobs'

type Kind='bridger'|'agent'|'outreach'
type Queue={jobs:{id:string;public_reference:string;regional_manager_id:string|null}[];managers:{id:string;name:string}[]}
type Review={details:Record<string,string|number>;review:string}
const endpoint='/api/eight/job-publishing'
const field='mt-1 block min-h-11 w-full rounded-md border border-[#817565] bg-white px-3 py-2 text-base text-[#142439]'
const action='min-h-11 rounded-md bg-[#19344e] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
const names:Record<string,string>={platform:'Platform',username:'Public identifier',profileUrl:'Public profile URL',occupation:'Occupation or business',priceNgn:'Bridger reward (₦)',jobLabel:'Job type',serviceArea:'Town or area',reference:'Released job',manager:'Regional Manager',fee:'Agent fee (₦)',travel:'Travel (₦)',companyName:'Business',publicAddress:'Public visit address',assignment:'Assignment',rewardNgn:'Reward (₦)',transportNgn:'Transport (₦)',managerId:'Regional Manager reference'}
const headers=():Record<string,string>=>{
  const token=getClientToken()
  return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
const empty:Queue={jobs:[],managers:[]}

export function EightJobPublisher({initialKind,onClose}:{initialKind:Kind;onClose:()=>void}){
  const [kind,setKind]=useState<Kind>(initialKind)
  const [queue,setQueue]=useState<Queue>(empty)
  const [requestId,setRequestId]=useState('')
  const [managerId,setManagerId]=useState('')
  const [review,setReview]=useState<Review|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  const [loading,setLoading]=useState(false)
  const [revision,setRevision]=useState(0)
  const assigned=queue.jobs.find(job=>job.id===requestId)?.regional_manager_id
  const manager=assigned||managerId
  useEffect(()=>{
    if(kind==='bridger'){setLoading(false);return}
    const controller=new AbortController()
    setLoading(true)
    setQueue(empty)
    setRequestId('')
    setManagerId('')
    setError('')
    fetch(endpoint+(kind==='outreach'?'?kind=outreach':''),{headers:headers(),cache:'no-store',signal:controller.signal})
      .then(async response=>{
        const result=await response.json()
        if(!response.ok||!result.success)throw Error(result.error||'Released jobs are unavailable.')
        if(!controller.signal.aborted)setQueue(result)
      })
      .catch(error=>{if(!controller.signal.aborted)setError(error.message)})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[kind,revision])

  async function submit(payload:object){
    setError('')
    setBusy(true)
    try{
      const response=await fetch(endpoint,{method:'POST',headers:headers(),body:JSON.stringify(payload)})
      const result=await response.json()
      if(!response.ok)throw Error(result.error||'Eight did not verify this operation.')
      return result
    }catch(error){setError(error instanceof Error?error.message:'Eight did not verify this operation.')}
    finally{setBusy(false)}
  }
  async function prepare(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy||loading)return
    const data=Object.fromEntries(new FormData(event.currentTarget))
    const result=await submit({action:'prepare',kind,...data,...(kind==='bridger'?{priceNgn:Number(data.priceNgn)}:{requestId,managerId:manager})})
    if(result?.review&&result.details)setReview(result)
  }
  async function publish(){
    if(!review||busy)return
    const result=await submit({action:'publish',confirm:true,review:review.review})
    if(result?.message){
      setReview(null)
      setSuccess(result.message)
    }
  }

  return <section aria-label="Post jobs with Eight" className={styles.publisher+" mx-2 my-3 space-y-3 p-3 sm:p-4"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <ATimeEmblemChamber />
        <div className="min-w-0"><p className="text-xs font-semibold text-[#705221]">A TIME · FLAME</p><h3 className="font-bold">Post jobs with Eight</h3></div>
      </div>
      <button type="button" className="min-h-11 px-2 text-sm underline" onClick={onClose} disabled={busy}>Close</button>
    </div>
    <ol aria-label="Publishing progress" className={styles.progress}>
      <li aria-current={!review&&!success?'step':undefined}>1. Prepare</li>
      <li aria-current={review?'step':undefined}>2. Review and confirm</li>
      <li aria-current={success?'step':undefined}>3. Posted</li>
    </ol>
    {error&&<p role="alert" className="rounded-md bg-[#faebe6] p-2 text-sm text-[#842d1c]">{error}</p>}
    {success?<div>
      <p role="status" className="mb-2 text-sm font-semibold">{success}</p>
      <button type="button" className={action} onClick={()=>{setSuccess('');setRevision(value=>value+1)}}>Prepare another job</button>
    </div>:review?<div className="space-y-3">
      <strong>Review the exact {kind==='bridger'?'Hope · Bridger':kind==='agent'?'Stability · Agent':'Stability · Company visit'} job</strong>
      <dl className={styles.detail+" space-y-1 rounded-md p-3 text-sm"}>
        {Object.entries(review.details).map(([key,value])=><div key={key}><dt className="inline font-semibold">{names[key]||key}: </dt><dd className="inline break-all">{value}</dd></div>)}
      </dl>
      <p className="text-sm">{kind==='outreach'?'Confirm to prepare an unfunded company visit draft. Forensics must verify actual provision before publication.':'Confirm to post this job. Posting does not approve funding, contact anyone or pay a worker.'}</p>
      <div className="flex flex-wrap gap-2"><button type="button" className={action} onClick={()=>void publish()} disabled={busy}>{kind==='outreach'?'Confirm and prepare draft':'Confirm and post'}</button>
      <button type="button" className="min-h-11 px-2 text-sm underline" onClick={()=>{setReview(null);setError('')}} disabled={busy}>Discard review</button></div>
    </div>:<>
      <label className="block text-sm font-semibold">Work lane
        <select className={field} value={kind} disabled={busy} onChange={event=>{setError('');setKind(event.target.value as Kind)}}>
          <option value="bridger">Hope · online jobs for Bridgers</option>
          <option value="agent">Stability · released jobs for Agents</option>
          <option value="outreach">Stability · company business visits</option>
        </select>
      </label>
      <form onSubmit={prepare}>
        <fieldset disabled={busy||loading} className="min-w-0 space-y-3">
          {kind==='bridger'?<>
            <label className="block text-sm font-semibold">Platform<input name="platform" className={field} maxLength={60} required/></label>
            <label className="block text-sm font-semibold">Public identifier<input name="username" className={field} maxLength={160} required/></label>
            <label className="block text-sm font-semibold">Public profile URL<input name="profileUrl" className={field} type="url" required/></label>
            <label className="block text-sm font-semibold">Occupation or business<input name="occupation" className={field} maxLength={180} required/></label>
            <label className="block text-sm font-semibold">Bridger reward (₦)<input name="priceNgn" className={field} type="number" min={BRIDGING_MIN_NGN} max={BRIDGING_MAX_NGN} step="1" required/></label>
          </>:loading?<p role="status" className="text-sm">Loading regional operations…</p>:kind==='outreach'?<>
            <label className="block text-sm font-semibold">Business name<input name="companyName" className={field} required maxLength={160}/></label>
            <label className="block text-sm font-semibold">Town or operating area<input name="serviceArea" className={field} required maxLength={120}/></label>
            <label className="block text-sm font-semibold">Public business address<input name="publicAddress" className={field} required maxLength={300}/></label>
            <label className="block text-sm font-semibold">Regional Manager<select className={field} value={managerId} onChange={event=>setManagerId(event.target.value)} required><option value="">Select an active manager</option>{queue.managers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
            <label className="block text-sm font-semibold">Reward (₦)<input name="rewardNgn" type="number" className={field} min="1" step=".01" defaultValue="6000" required/></label>
            <label className="block text-sm font-semibold">Transport provision (₦)<input name="transportNgn" type="number" className={field} min="0" step=".01" defaultValue="0" required/></label>
            <label className="block text-sm font-semibold">Assignment<textarea name="assignment" className={field} required minLength={12} maxLength={700} defaultValue="Introduce Weave to a willing business manager and ask permission for Mandate follow-up."/></label>
          </>:<>
            {!queue.jobs.length&&<p className="text-sm">No released jobs to select.</p>}
            <label className="block text-sm font-semibold">Released job
              <select className={field} value={requestId} onChange={event=>{setRequestId(event.target.value);setManagerId('')}} required>
                <option value="">Select a released job</option>
                {queue.jobs.map(job=><option key={job.id} value={job.id}>{job.public_reference}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">Regional Manager
              <select className={field} value={manager} onChange={event=>setManagerId(event.target.value)} disabled={Boolean(assigned)} required>
                <option value="">Select an active Regional Manager</option>
                {queue.managers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold">Job type
              <select className={field} name="jobLabel" required><option value="">Select a job type</option>{REACH_JOB_LABELS.map(label=><option key={label}>{label}</option>)}</select>
            </label>
            <label className="block text-sm font-semibold">Town or area, without a private address<input name="serviceArea" className={field} minLength={2} maxLength={80} required/></label>
          </>}
          <button className={action} disabled={busy||loading||(kind==='agent'&&(!requestId||!queue.managers.some(person=>person.id===manager)))||(kind==='outreach'&&!queue.managers.some(person=>person.id===manager))}>Prepare job for review</button>
        </fieldset>
      </form>
      {kind==='agent'&&<button type="button" className="min-h-11 px-2 text-sm underline" onClick={()=>setRevision(value=>value+1)} disabled={loading||busy}>Refresh released jobs</button>}
    </>}
  </section>
}
