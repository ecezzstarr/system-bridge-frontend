'use client'

import Link from 'next/link'
import { ATimeEmblemChamber } from '@/components/weave/a-time-emblem-chamber'
import styles from '@/components/weave/a-time-operations.module.css'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { REACH_JOB_LABELS } from '@/lib/reach-physical-jobs'

type Job = {id:string;public_reference:string;travel_cost_ngn:string;agent_compensation_ngn:string;regional_manager_id:string|null}
type Manager = {id:string;name:string}
const endpoint='/api/reach-delivery/requests'
const control='mt-1 block min-h-11 w-full rounded-md border border-[#817565] bg-white px-3 py-2 text-base text-[#142439] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5689]'
const button='inline-flex min-h-11 items-center justify-center rounded-md bg-[#19344e] px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b5689] disabled:opacity-60'
const naira=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'})

export default function JobPublishing(){
  const {user,token,isInitialized}=useAuth()
  const allowed=user?.role==='admin'
  const [jobs,setJobs]=useState<Job[]>([])
  const [managers,setManagers]=useState<Manager[]>([])
  const [jobId,setJobId]=useState('')
  const [managerId,setManagerId]=useState('')
  const [label,setLabel]=useState('')
  const [area,setArea]=useState('')
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [status,setStatus]=useState('')
  const job=jobs.find(record=>record.id===jobId)
  const currentManager=job?.regional_manager_id||managerId
  const canPublish=Boolean(job&&label&&area.trim().length>=2&&managers.some(manager=>manager.id===currentManager))
  const headers=useCallback(():Record<string,string>=>token?{Authorization:`Bearer ${token}`}:{},[token])

  const refresh=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true)
    setError('')
    try{
      const response=await fetch(endpoint+'?view=admin_jobs',{headers:headers(),cache:'no-store',signal})
      const result=await response.json()
      if(!response.ok||!result.success)throw new Error(result.error||'Unable to load released jobs.')
      if(!signal?.aborted){
        setJobs(result.jobs)
        setManagers(result.managers)
        setJobId(current=>result.jobs.some((record:Job)=>record.id===current)?current:'')
      }
    }catch(error){
      if(!signal?.aborted){
        setJobs([])
        setManagers([])
        setError(error instanceof Error?error.message:'Unable to load released jobs.')
      }
    }finally{if(!signal?.aborted)setLoading(false)}
  },[headers])

  useEffect(()=>{
    if(!allowed)return
    const controller=new AbortController()
    void refresh(controller.signal)
    return ()=>controller.abort()
  },[allowed,refresh])

  async function publish(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!job||!canPublish||busy||loading)return
    setBusy(true)
    setError('')
    setStatus('')
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({
        action:'publish_job',requestId:job.id,managerId:currentManager,jobLabel:label,serviceArea:area.trim(),
      })})
      const result=await response.json()
      if(!response.ok||!result.success)throw new Error(result.error||'The job was not published.')
      setStatus(`Job ${job.public_reference} posted to eligible regional Agents.`)
      setJobId('')
      setManagerId('')
      setLabel('')
      setArea('')
      await refresh()
    }catch(error){setError(error instanceof Error?error.message:'The job was not published.')}
    finally{setBusy(false)}
  }

  if(!isInitialized)return <main className="p-6">Opening Job Publishing…</main>
  if(!allowed)return <main className="p-6">Job Publishing requires Administrations access.</main>

  return <main className="mx-auto max-w-5xl space-y-5 px-3 py-5 sm:px-5" data-job-publishing>
    <Link href="/admin/dashboard" className="inline-flex min-h-11 items-center rounded-md bg-[#fffdf6] px-3 text-sm font-semibold text-[#19344e] underline">A Time</Link>
    <header className={styles.frame}>
      <div className={styles.desk}>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wide text-[#705221]">A TIME · ADMINISTRATIONS</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Job Publishing</h1>
          <p className="mt-2 text-sm">Post online work for Bridgers or released physical work for regional Agents.</p>
          <Link href="/flame" className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#19344e] underline">Open the Flame workspace</Link>
        </div>
        <ATimeEmblemChamber />
      </div>
    </header>
    <section className={styles.lane+" p-4 sm:p-5"}><h2 className="text-lg font-bold">Stability · company-funded business visits</h2><p className="my-2 text-sm">Prepare in-person outreach separately from Client-funded errands. Forensics verifies the provision; Mandate confirms the willing connection before payout.</p><Link href="/weave/stability-outreach" className={button}>Open physical outreach machine</Link></section>
    <div className="grid items-start gap-4 md:grid-cols-[2fr_3fr]">
      <section className={styles.lane+" p-4 sm:p-5"}>
        <p className="text-sm font-semibold text-[#76531d]">HOPE · ONLINE WORK</p>
        <h2 className="mt-1 text-lg font-bold">Post a Bridger job</h2>
        <p className="mb-4 mt-2 text-sm">Publish a public prospect profile to Prospect Market. Mandate confirms the connection; Forensics credits the reward.</p>
        <Link className={button} href="/admin/bridging#publish-bridger-job">Open Bridging publisher</Link>
      </section>
      <section className={styles.lane+" p-4 sm:p-5"}>
        <p className="text-sm font-semibold text-[#76531d]">STABILITY · PHYSICAL WORK</p>
        <h2 className="mt-1 text-lg font-bold">Post an Agent job</h2>
        <p className="mb-4 mt-2 text-sm">Only already-released errands appear here. Posting does not confirm funding or pay anyone. Enter a town or area, not an address or client details.</p>
        <button type="button" className="mb-3 min-h-11 rounded-md border border-[#817565] px-3 text-sm font-semibold" onClick={()=>void refresh()} disabled={busy||loading}>Refresh released jobs</button>
        {loading&&<p role="status" className="text-sm">Loading released jobs…</p>}
        {error&&<p role="alert" className="mb-3 rounded-md bg-[#faebe6] p-3 text-sm text-[#842d1c]">{error}</p>}
        {status&&<p role="status" className="mb-3 rounded-md bg-[#e8f4eb] p-3 text-sm text-[#184835]">{status}</p>}
        {!loading&&!error&&!jobs.length&&<p className="text-sm">No released Agent jobs are waiting to be posted.</p>}
        {jobs.length>0&&<form className="space-y-3" onSubmit={publish}>
          <fieldset disabled={busy||loading} className="min-w-0 space-y-3">
            <label className="block text-sm font-semibold">Released job
              <select required className={control} value={jobId} onChange={event=>{setJobId(event.target.value);setManagerId('');setLabel('');setArea('');setStatus('')}}>
                <option value="">Choose a job reference</option>
                {jobs.map(record=><option key={record.id} value={record.id}>{record.public_reference}</option>)}
              </select>
            </label>
            {job&&<>
              <p className="text-sm">Agent fee: {naira.format(Number(job.agent_compensation_ngn||0))} · Travel: {naira.format(Number(job.travel_cost_ngn||0))}</p>
              <label className="block text-sm font-semibold">Job type
                <select required className={control} value={label} onChange={event=>setLabel(event.target.value)}>
                  <option value="">Choose a job type</option>
                  {REACH_JOB_LABELS.map(value=><option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold">Town or area
                <input required className={control} minLength={2} maxLength={80} value={area} onChange={event=>setArea(event.target.value)} placeholder="e.g. Warri"/>
              </label>
              <label className="block text-sm font-semibold">Regional Manager
                <select required className={control} disabled={Boolean(job.regional_manager_id)} value={currentManager} onChange={event=>setManagerId(event.target.value)}>
                  <option value="">Choose an active Regional Manager</option>
                  {managers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
              </label>
              {job.regional_manager_id&&!managers.some(person=>person.id===job.regional_manager_id)&&<p className="text-sm">The referred Regional Manager is no longer active. This job cannot be posted here.</p>}
              {!job.regional_manager_id&&!managers.length&&<p className="text-sm">No active Regional Manager is available.</p>}
            </>}
            <button className={button} disabled={!canPublish||busy||loading}>{busy?'Posting…':'Post to regional Agents'}</button>
          </fieldset>
        </form>}
      </section>
    </div>
  </main>
}
