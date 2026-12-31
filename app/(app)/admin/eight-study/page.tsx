'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {continuityHandoff,nextContinuityHandoff} from '@/lib/eight-continuity-policy'
import {EIGHT_STUDY_PERIOD,type EightStudyReport} from '@/lib/eight-study-policy'

type Brief={slot:number;finishedAt:string;report:EightStudyReport}
type Study={latest:Brief|null;recent:Brief[];runningSince:string|null}
const date=(value:string)=>new Date(value).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'})
const repo='https://github.com/ecezzstarr/system-bridge-frontend'
const displayCount=(value:number|null)=>value===null?'Unknown':value.toLocaleString('en-NG')
const surface='min-w-0 rounded-xl border border-[#ded3bf] bg-[#fffdfa] p-4 text-[#382e23] sm:p-5'

export default function EightStudyPage(){
  const {token,user}=useAuth()
  const [study,setStudy]=useState<Study|null>(null)
  const [selection,setSelection]=useState<number|null>(null)
  const [error,setError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [loading,setLoading]=useState(true)
  useEffect(()=>{
    if(!token||user?.role!=='admin')return
    const controller=new AbortController()
    setLoading(true);setError('')
    fetch('/api/eight/study',{cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+token}})
      .then(async r=>{
        const data=await r.json()
        if(!r.ok)throw Error(data.error)
        if(!controller.signal.aborted)setStudy(data)
      })
      .catch(e=>{if(!controller.signal.aborted){setStudy(null);setError(e.message||'The study brief could not be read.')}})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[token,user?.role,refresh])
  const brief=study?.recent.find(candidate=>candidate.slot===selection)??study?.latest
  const report=brief?.report
  const handoff=nextContinuityHandoff(report?.company.continuity??[])
  const latestMs=study?.latest?Date.parse(study.latest.finishedAt):0
  const runningMs=study?.runningSince?Date.parse(study.runningSince):0
  const overdueRun=runningMs>0&&Date.now()-runningMs>10*60*1000
  const stale=latestMs>0&&Date.now()-latestMs>EIGHT_STUDY_PERIOD+2*60*60*1000
  return <main className="mx-auto min-h-dvh w-full min-w-0 max-w-5xl space-y-4 px-3 py-5 text-[#382e23] sm:px-6">
    <Link href="/admin/dashboard" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Back to Administrations Flame</Link>
    <header className={surface}>
      <p className="text-xs font-bold uppercase tracking-wider text-[#72542b]">A Time · Eight</p>
      <h1 className="mt-2 text-3xl font-bold">Study brief</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#526a7b]">Scheduled study runs outside the chat. Eight reads selected public source, looks for published research and checks company totals. It records evidence and suggested next steps. It does not edit code, train on conversations, or release changes.</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={()=>{setSelection(null);setRefresh(n=>n+1)}} disabled={loading} className="min-h-11 rounded-lg border border-[#bca67d] bg-white px-3 text-sm font-semibold disabled:opacity-55">Refresh brief</button>
        <p role="status" className="text-sm text-[#526a7b]">{loading?'Reading study records…':study?.latest?'Latest saved study: '+date(study.latest.finishedAt)+' UTC+01:00':'No completed study saved yet.'}</p>
      </div>
      {study?.runningSince&&<p className="mt-2 text-sm">This cycle started at {date(study.runningSince)} UTC+01:00. {overdueRun?'No completion was recorded. Check the scheduler run.':'It is not yet complete.'}</p>}
      {stale&&<p role="status" className="mt-2 text-sm font-semibold text-[#744500]">The latest brief is older than the usual study interval. Check the scheduler before relying on it.</p>}
      {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      {study&&!study.latest&&!study.runningSince&&!loading&&<p className="mt-3 text-sm">After deployment, the first authenticated scheduler run must complete before findings appear. A chat message does not start a study.</p>}
    </header>
    {brief&&report&&<>
      <label className="block text-sm font-semibold">Study to inspect
        <select value={brief.slot} onChange={e=>setSelection(Number(e.target.value))} className="mt-1 block min-h-11 max-w-full rounded-lg border bg-white px-3 text-sm">
          {study?.recent.map(row=><option key={row.slot} value={row.slot}>{date(row.finishedAt)} UTC+01:00</option>)}
        </select>
      </label>
      {Boolean(report.changes?.length)&&<section className={surface} aria-label="Changes since the previous comparable study">
        <h2 className="font-bold">What changed</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">{report.changes?.map(change=><li key={change}>{change}</li>)}</ul>
      </section>}
      <div className="grid min-w-0 gap-3 lg:grid-cols-3">
        <article className={surface}>
          <h2 className="font-bold">Code and release</h2>
          <p className="mt-2 text-sm leading-6">Production: {report.source.production}. Security: {report.source.security}.</p>
          <p className="mt-2 text-sm leading-6">{report.source.observation}</p>
          <p className="mt-2 text-sm leading-6"><strong>Next:</strong> {report.source.next}</p>
          {report.source.sha&&<a className="mt-2 inline-flex min-h-11 items-center break-all text-sm font-semibold underline" href={repo+'/blob/'+report.source.sha+'/'+report.source.path}>Inspect source at {report.source.sha.slice(0,8)}</a>}
          <p className="mt-1 text-xs leading-5 text-[#526a7b]">GitHub main is not proof of what is deployed.</p>
        </article>
        <article className={surface}>
          <h2 className="font-bold">Technology research</h2>
          <p className="mt-2 text-sm leading-6">{report.research.topic}</p>
          {report.research.sources.length>0?<ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
            {report.research.sources.map((source,i)=><li key={source.doi+i}><a className="break-words underline" href={'https://doi.org/'+source.doi.split('/').map(encodeURIComponent).join('/')}>{source.title||source.doi}</a>{source.year?' ('+source.year+')':''}</li>)}
          </ul>:<p className="mt-2 text-sm">{report.research.available?'No usable references returned.':'The public research index was unavailable.'}</p>}
          <p className="mt-2 text-xs leading-5 text-[#526a7b]">Crossref references are leads to read and verify, not proof that a technology works for Weave.</p>
        </article>
        <article className={surface}>
          <h2 className="font-bold">Company movement</h2>
          <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm">
            <dt>Launch reviews waiting</dt><dd>{displayCount(report.company.launchWaiting)}</dd>
            <dt>Waiting over 48 hours</dt><dd>{displayCount(report.company.launchOlder48h)}</dd>
            <dt>Settlements in last 7 days</dt><dd>{displayCount(report.company.settled7d)}</dd>
          </dl>
          <p className="mt-3 text-sm leading-6"><strong>Next:</strong> {report.company.next}</p>
          {handoff?<Link className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline" href={handoff.href}>Open current queue</Link>:<Link className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline" href="/flame/launch">Open launch review</Link>}
        </article>
      </div>
      {report.company.continuity&&<section className={surface} data-eight-continuity aria-label="Operational handoffs">
        <h2 className="font-bold">Operational handoffs</h2>
        <p className="mt-2 text-sm text-[#526a7b]">Saved queue counts at the study time, not live approvals. The 24-hour mark is a review signal, not a payment deadline.</p>
        {report.company.continuity.some(row=>row.waiting===null)&&<Link href="/admin/recovery-cockpit" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Check unavailable sources in Recovery Cockpit</Link>}
        <ul className="mt-3 divide-y divide-[#ded3bf]">
          {report.company.continuity.map(row=>{
            const queue=continuityHandoff(row.id)
            if(!queue)return null
            return <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
              <div className="min-w-0"><p className="font-semibold text-sm">{queue.label}</p>
                <p className="text-xs text-[#526a7b]">{displayCount(row.waiting)} waiting · {displayCount(row.older24h)} older than 24 hours</p></div>
              <Link href={queue.href} className="inline-flex min-h-11 items-center text-sm font-semibold underline">Check current queue</Link>
            </li>
          })}
        </ul>
      </section>}
    </>}
  </main>
}
