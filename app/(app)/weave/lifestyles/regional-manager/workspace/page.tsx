'use client'
import { UsdValue } from '@/components/usd-value'
import { DistributionEntryBonusDesk } from '@/components/weave/distribution-entry-bonus-desk'
import Link from 'next/link'
import {useAuth} from '@/lib/auth-provider'
import {Suspense,useEffect,useRef,useState} from 'react'
import {useSearchParams} from 'next/navigation'
import {RegionalSystemSwitchGate} from '@/components/weave/regional-system-switch-gate'
import {RegionalManagerCommandCenter,type RegionalPanel} from '@/components/weave/regional-manager-command-center'
import {RegionalEntryLoanDesk} from '@/components/weave/regional-entry-loan-desk'
import {RegionalStandardKitLibrary} from '@/components/weave/regional-standard-kit-library'
import {canUseRegionalStandardKit} from '@/lib/regional-standard-kit'
import {regionalAssignmentAnchor,regionalLeadFirstWork} from '@/lib/regional-first-work'
import {visiblePoll} from '@/lib/visible-poll'

type Member={user_id:string;name:string;role:string;position:string;level:'direct'|'assistant';lead_user_id:string|null}
type Task={id:string;assigned_user_id:string;assigned_name:string;title:string;instructions:string;status:string;
  evidence_note:string|null;manager_note:string|null;work_date:string}
type Checkin={member_user_id:string;member_name:string;work_date:string;work_status:string;
  summary:string;support_status:string;manager_response:string|null}
type SupportRecord={id:string;worker_id:string;worker_name:string;purpose:string;status:string;
  task_reference:string|null;requested_amount:number;offered_amount:number|null;currency:string|null;
  outstanding:number;unused:number;updated_at:string}
type Value={available:boolean;packages?:number;folders?:number;orders?:number;units?:number}
type Data={mode:'manager'|'member';managerId:string;team:Member[];membership:Member|null;
  tasks:Task[];checkins:Checkin[];supportAvailable:boolean;supportQueue:SupportRecord[];
  summary:{teamMembers:number;directReports:number;assistantReports:number;
    todayCheckins:number;needsHelp:number;tasksOpen:number;tasksCompleted:number;
    awaitingTaskReviews:number;supportCasesPending:number|null;outstandingSystemSwitchSupport:number|null;outstandingNgnSupport:number|null}|null;
  metrics:{prospectPurchases:Value;confirmedFileFolders:Value;fulfilledFood:Value}|null}
const format=(n:unknown)=>Number(n||0).toLocaleString('en-NG')
const date=(s:string)=>String(s||'').slice(0,10)
const label=(s:string)=>s.replaceAll('_',' ')

export default function RegionalDailyWorkspace(){
  return <Suspense fallback={<main className="p-6 text-slate-200">Reading your regional workspace…</main>}>
    <RegionalDailyWork/>
  </Suspense>
}

function RegionalDailyWork(){
  const {user,token,isInitialized}=useAuth()
  const regionalRole=Boolean(token)&&['agent','bridger'].includes(user?.role||'')
  const [data,setData]=useState<Data|null>(null)
  const [loading,setLoading]=useState(true)
  const [working,setWorking]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [activePanel,setActivePanel]=useState<RegionalPanel>('overview')
  const requestedPanel=useRef(false)
  const openedAssignment=useRef('')
  const linkedTask=useSearchParams().get('assignment')||''
  useEffect(()=>{
    if(!linkedTask||!data?.tasks.some(task=>task.id===linkedTask)||openedAssignment.current===linkedTask)return
    if(data.mode==='manager'&&activePanel!=='tasks'){setActivePanel('tasks');return}
    const frame=requestAnimationFrame(()=>{
      const task=document.getElementById(regionalAssignmentAnchor(linkedTask))
      if(!task)return
      openedAssignment.current=linkedTask
      task.focus({preventScroll:true})
      task.scrollIntoView({block:'start'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[linkedTask,data,activePanel])
  const openPanel=(panel:RegionalPanel)=>{
    if(panel===activePanel)return
    requestedPanel.current=true
    setActivePanel(panel)
  }
  useEffect(()=>{
    if(!requestedPanel.current||data?.mode!=='manager')return
    requestedPanel.current=false
    const frame=requestAnimationFrame(()=>{
      const section=document.getElementById(activePanel==='overview'?'regional-manager-command-center':'regional-panel-'+activePanel)
      if(!section)return
      section.tabIndex=-1
      section.focus({preventScroll:true})
      section.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[activePanel,data?.mode])
  const [target,setTarget]=useState('')
  const [title,setTitle]=useState('')
  const [instructions,setInstructions]=useState('')
  const [workStatus,setWorkStatus]=useState('working')
  const [summary,setSummary]=useState('')
  const [notes,setNotes]=useState<Record<string,string>>({})
  useEffect(()=>{
    if(!isInitialized||!regionalRole||!token)return
    let disposed=false
    const load=async(signal:AbortSignal)=>{
      try{
        const r=await fetch('/api/regional-manager/workspace',
          {headers:{Authorization:'Bearer '+token},cache:'no-store',signal})
        const body=await r.json()
        if(!r.ok)throw new Error(body.error||'Unable to read regional records')
        if(!disposed&&!signal.aborted){setData(body);setError('')}
      }catch(e){
        if(!disposed&&!document.hidden)setError(signal.aborted
          ?'The workspace records did not respond. Retry to check again.'
          :e instanceof Error?e.message:'Regional workspace unavailable')
      }finally{if(!disposed&&(!signal.aborted||!document.hidden))setLoading(false)}
    }
    const stop=visiblePoll(load,20000)
    return ()=>{disposed=true;stop()}
  },[isInitialized,token,regionalRole,refresh])
  const writing=useRef(false)
  const send=async(body:Record<string,unknown>)=>{
    if(!token||writing.current)return
    writing.current=true
    setWorking(true);setError('');setMessage('')
    try{
      const r=await fetch('/api/regional-manager/workspace',{method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(body)})
      const result=await r.json()
      if(!r.ok)throw new Error(result.error||'Company record was not accepted')
      const status=body.status
      setMessage(body.action==='assign'?'Assignment saved. Your team member can open it in Regional work.':
        body.action==='task_progress'?status==='submitted'?'Evidence sent for Regional Manager review.':
          status==='completed'?'Completion recorded.':status==='returned'?'Returned with your review note.':'Work started. Submit evidence here when ready.':
        'Company record saved and available for review.')
      if(body.action==='assign'){setTitle('');setInstructions('');setTarget('')}
      if(body.action==='check_in')setSummary('')
      const savedNoteKey=body.action==='task_progress'&&status!=='in_progress'?body.taskId:
        body.action==='respond_support'?[body.memberId,body.workDate].join('-'):undefined
      if(typeof savedNoteKey==='string')setNotes(current=>{
        if(current[savedNoteKey]!==body.note)return current
        const next={...current};delete next[savedNoteKey];return next
      })
      setRefresh(value=>value+1)
    }catch(e){setError(e instanceof Error?e.message:'Unable to record work')}
    finally{writing.current=false;setWorking(false)}
  }
  if(isInitialized&&!regionalRole)return <main className="mx-auto max-w-3xl p-6 text-slate-100">
    <Link href="/weave/lifestyles/regional-manager" className="text-cyan-200">← Regional Manager position</Link>
    <p role="status" className="mt-5 text-sm">This workspace is for Agents and Bridgers with a regional assignment.</p>
  </main>
  if(!isInitialized||loading)return <main className="p-6 text-slate-200">Reading your Regional Manager working records…</main>
  if(!data)return <main className="mx-auto max-w-3xl p-6 text-slate-100">
    <Link href="/weave/lifestyles/regional-manager" className="text-cyan-200">← Regional Manager position</Link>
    <p role="status" className="mt-5 text-sm text-rose-200">{error||'No active regional assignment'}</p>
    {error&&<button type="button" className="mt-3 min-h-11 rounded-lg border px-4" onClick={()=>{
      setError('');setLoading(true);setRefresh(value=>value+1)
    }}>Retry regional workspace</button>}
  </main>
  const isManager=data.mode==='manager'
  const hasLibrary=canUseRegionalStandardKit({kind:data.mode,member:data.membership})
  const direct=data.team.filter(x=>x.level==='direct')
  const starter=regionalLeadFirstWork(data.team,data.tasks)
  const draftFirstWork=()=>{
    if(!starter||working||target||title.trim()||instructions.trim())return
    setTarget(starter.member.user_id);setTitle(starter.title);setInstructions(starter.instructions)
    openPanel('tasks')
  }
  const support=data.checkins.filter(x=>['open','acknowledged'].includes(x.support_status))
  const localDay=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Lagos'})
  const missingCheckins=data.team.filter(person=>!data.checkins.some(c=>c.member_user_id===person.user_id&&date(c.work_date)===localDay))
  const pendingReviews=data.tasks.filter(task=>task.status==='submitted')
  const waitingSupport=data.supportQueue.filter(caseItem=>['open','offered','accepted'].includes(caseItem.status)||caseItem.outstanding>0||caseItem.unused>0)
  const cards=[
    {name:'Assigned staff',value:data.summary?.teamMembers},
    {name:'Lead and direct staff',value:data.summary?.directReports},
    {name:'Assistant staff',value:data.summary?.assistantReports},
    {name:'Staff needing support',value:data.summary?.needsHelp},
    {name:'Open assignments',value:data.summary?.tasksOpen},
    {name:'Completed assignments',value:data.summary?.tasksCompleted},
    {name:'Work needing review',value:data.summary?.awaitingTaskReviews},
  ]
  return <main className="weave-operating-environment mx-auto min-h-screen max-w-7xl space-y-6 px-3 py-6 text-white sm:px-6" data-regional-daily-workspace>
    <header className={isManager?'hidden':'space-y-2'}>
      <Link href="/weave/lifestyles/work" className="text-sm text-cyan-200">← My Staff Workspace</Link>
      <p className="text-xs uppercase tracking-widest text-amber-200">The Company of Time · Regional leadership</p>
      <h1 className="text-3xl font-black">{isManager?'Regional Manager · Daily Operations':'My Regional Work & Check-in'}</h1>
      <p className="max-w-3xl text-sm leading-6 text-slate-300">
        {isManager?'Keep your assigned Bridgers, Distribution Managers and Food Distribution Managers moving. Review each team member’s work and wellbeing without taking over the lead’s authority to organize assistants.':
          'Read your assigned regional responsibilities, record evidence of completed work and let your Regional Manager know when guidance is needed.'}
      </p>
      <div className="flex flex-wrap gap-3 text-sm text-cyan-200">
        {(isManager||data.membership?.position==='Bridger')&&<Link href="/weave/lifestyles/regional-manager/hope-outreach" className="font-semibold text-amber-100">Hope · Daily outreach control</Link>}
        {isManager&&<Link href="/weave/lifestyles/sunshine" data-regional-sunshine-oversight="true" className="font-semibold text-amber-100">Sunshine · Staff capital continuity</Link>}
        {hasLibrary&&<a href="#regional-panel-library">Standard File Folder library</a>}
        <Link href="/communications">Team communications</Link>
        <Link href={isManager?'/weave/lifestyles/support':'/weave/lifestyles/support?managerId='+encodeURIComponent(data.managerId)}>Work support · private conversations</Link>
        <Link href="/weave/lifestyles/work">All approved positions</Link>
        <Link href="/event">Burning River · Company Loop</Link>
      </div>
      {!isManager&&error&&<p role="alert" className="border border-rose-400/30 p-3 text-sm text-rose-200">{error}</p>}
      {!isManager&&message&&<p role="status" className="border border-cyan-300/25 p-3 text-sm text-cyan-200">{message}</p>}
    </header>
    {isManager&&error&&<p role="alert" className="rounded-xl border border-rose-300/40 bg-rose-950/80 p-3 text-sm text-rose-100">{error}</p>}
    {isManager&&message&&<p role="status" className="rounded-xl border border-cyan-200/40 bg-slate-950/80 p-3 text-sm text-cyan-100">{message}</p>}
    {isManager&&<Link href="/weave/reach-delivery?view=regional" className="inline-block rounded-lg border border-cyan-200/30 px-4 py-3 text-sm font-bold text-cyan-100">Client obstacle removal · physical jobs</Link>}
    {isManager&&<RegionalManagerCommandCenter managerName={user?.name} team={data.team} tasks={data.tasks} summary={data.summary}
      todayCheckins={data.summary?.todayCheckins??0} missingCheckins={missingCheckins.length}
      supportCases={data.supportAvailable?waitingSupport.length:null} supportAvailable={data.supportAvailable}
      metrics={data.metrics} firstWork={starter?{name:starter.member.name,onDraft:draftFirstWork,hasDraft:Boolean(target||title.trim()||instructions.trim()),onOpen:()=>openPanel('tasks')}:undefined} selected={activePanel} onSelect={openPanel} onRefresh={()=>setRefresh(value=>value+1)}/>}
    {linkedTask&&!data.tasks.some(task=>task.id===linkedTask)&&<p role="status" className="text-sm text-slate-300">This assignment is not available in your current work records.</p>}
    {hasLibrary&&token&&(!isManager||activePanel==='library')&&<RegionalStandardKitLibrary token={token}/>}
    {(!isManager||activePanel==='gate')&&<div id="regional-panel-gate"><RegionalSystemSwitchGate /></div>}
    {isManager&&<>
      <section id="regional-panel-guide" data-regional-manager-daily-cycle="verify-direct-delegate-support-record" className={activePanel==='guide'?'rounded-2xl border border-amber-200/25 bg-gradient-to-br from-[#152531] to-[#0b1722] p-5 sm:p-6':'hidden'}>
        <h2 className="text-2xl font-bold">Regional Manager · A complete working day</h2>
        <p className="mt-2 text-sm leading-6 text-slate-200">One active region, many real company careers. Your duty is to keep verified leads, their assistants, Bridgers and Agents working with clear instructions, support and records. You do not take over a lead's assistants or approve unverified company payments.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['1 · Start at the regional gate','Review the latest company direction, participation and verified regional activity.'],
            ['2 · Check every department','Review each direct worker and lead, confirm assistants are supported, and find people missing their daily check-in.'],
            ['3 · Give work and remove obstacles','Assign specific tasks, ask for evidence, respond to support requests and open authorized one-to-one cases.'],
            ['4 · Verify progress and report','Accept or return submitted tasks, monitor actual service orders and follow outstanding support balances.'],
          ].map(([name,detail])=><div key={name} className="rounded-xl border border-white/15 bg-white/[.035] p-4"><h3 className="text-base font-bold text-amber-100">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-200">{detail}</p></div>)}
        </div>
      </section>
      <div id="regional-panel-reports" className={activePanel==='reports'?'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7':'hidden'}>
        {cards.map(c=><section key={c.name} className="rounded-xl border border-white/15 bg-slate-950/75 p-3">
          <p className="text-xs text-slate-400">{c.name}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{format(c.value)}</p>
        </section>)}
      </div>
      <section id="regional-panel-attention" data-regional-manager-live-attention="today" className={activePanel==='attention'?'rounded-xl border border-cyan-300/25 bg-[#0f1c28] p-5':'hidden'}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Daily attention queue</h2><button type="button" onClick={()=>setRefresh(value=>value+1)} className="min-h-11 rounded-lg border border-cyan-200/30 px-4 py-2 text-sm font-semibold text-cyan-100">Refresh verified records</button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Assigned staff without a check-in today</p><p className="mt-2 text-3xl font-bold">{missingCheckins.length}</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Tasks submitted for your decision</p><p className="mt-2 text-3xl font-bold">{pendingReviews.length}</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Private support cases awaiting follow-up</p><p className="mt-2 text-3xl font-bold">{data.supportAvailable?waitingSupport.length:'Unavailable'}</p></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={()=>openPanel('team')} className="min-h-11 rounded-lg border border-cyan-300/30 px-4 py-2 text-sm font-semibold text-cyan-100">Review team check-ins</button><button type="button" onClick={()=>openPanel('tasks')} className="min-h-11 rounded-lg border border-cyan-300/30 px-4 py-2 text-sm font-semibold text-cyan-100">Review submitted tasks</button><button type="button" onClick={()=>setActivePanel('support')} className="min-h-11 rounded-lg border border-cyan-300/30 px-4 py-2 text-sm font-semibold text-cyan-100">Handle support requests</button></div>
        {missingCheckins.length>0&&<div className="mt-4 rounded-xl border border-amber-300/20 p-4"><h3 className="font-semibold text-amber-100">Contact and assist absent workers</h3><p className="mt-2 text-sm leading-6 text-slate-200">{missingCheckins.map(m=>m.name+' ('+m.position+')').join(' · ')}</p><p className="mt-2 text-xs text-slate-400">Missing a check-in is not proof of misconduct. Contact the person or their lead before interpreting the absence.</p></div>}
        {!data.supportAvailable&&<p role="alert" className="mt-4 text-sm text-amber-200">Work Support records are unavailable. No zero balance or absence of requests is assumed. Open the support workspace and retry.</p>}
      </section>
      <section className={activePanel==='reports'?'rounded-xl border border-white/15 bg-slate-950/70 p-4':'hidden'}>
        <h2 className="text-xl font-black">Today's recorded company movement</h2>
        <p className="mt-2 text-xs text-slate-400">Only staff formally assigned to this Regional Manager count here. Activity is not company profit.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            {label:'Prospect packages purchased',key:'prospectPurchases',field:'packages'},
            {label:'Confirmed Client File Folders',key:'confirmedFileFolders',field:'folders'},
            {label:'Paid and fulfilled food orders',key:'fulfilledFood',field:'orders'},
          ].map(x=>{
            const rec=data.metrics?.[x.key as keyof NonNullable<Data['metrics']>]
            return <div key={x.key} className="rounded-lg border border-white/15 p-3">
              <p className="text-xs text-slate-400">{x.label}</p>
              <p className="mt-2 text-2xl font-bold">{rec?.available?format(rec[x.field as keyof Value]):'Unavailable'}</p>
            </div>
          })}
        </div>
      </section>
      <section id="regional-panel-team" className={activePanel==='team'?'space-y-3 rounded-xl border border-white/15 bg-slate-950/70 p-4':'hidden'}>
        <h2 className="text-xl font-black">Staff and departmental hierarchy</h2>
        <p className="text-sm text-slate-300">Direct Bridgers and approved leads receive regional assignments. Lead managers remain responsible for their own assistants.</p>
        {!data.team.length?<p className="text-sm text-amber-200">No staff have been assigned by Administrations. Ask Administrations to allocate the approved team.</p>:
        <div className="grid gap-2 sm:grid-cols-2">
          {data.team.map((m,i)=><article key={m.user_id+'-'+i} className="rounded-lg border border-white/10 p-3">
            <p className="font-semibold">{m.name}</p>
            <p className="mt-1 text-xs text-slate-300">{m.position} · {m.role} · {m.level==='direct'?'Direct report':'Under appointed lead'}</p>
            <p className="mt-1 text-sm text-cyan-100">Daily check-in: {data.checkins.some(c=>c.member_user_id===m.user_id&&date(c.work_date)===localDay)?'Recorded':'Not recorded'}</p>
            <p className="mt-2 text-sm text-slate-300">Assigned tasks: {data.tasks.filter(t=>t.assigned_user_id===m.user_id).length} · Awaiting review: {data.tasks.filter(t=>t.assigned_user_id===m.user_id&&t.status==='submitted').length}</p>
            <Link href={'/weave/lifestyles/support?workerId='+encodeURIComponent(m.user_id)} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-cyan-200/25 px-4 py-2 text-sm font-semibold text-cyan-100">Private support and follow-up</Link>
          </article>)}
        </div>}
      </section>
      <section id="regional-panel-support" data-regional-work-support-queue="private" className={activePanel==='support'?'rounded-xl border border-amber-300/20 bg-slate-950/70 p-5':'hidden'}>
        <h2 className="text-xl font-bold">Manager Work Support · Approved advances and conversations</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">One-to-one obstacles belong to their real employee. Guidance is a conversation; financial support requires a written offer, worker acceptance and confirmed funding. System Switch credit is restricted to approved Prospect Market purchases, with recovery from eligible verified platform earnings. Food stock funding in NGN requires separate Administrations verification and repayment evidence.</p>
        {data.supportAvailable?<div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Cases needing action</p><p className="mt-2 text-2xl font-bold">{waitingSupport.length}</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Used support awaiting recovery</p><p className="mt-2 text-2xl font-bold"><UsdValue trx={data.summary?.outstandingSystemSwitchSupport} /></p><p className="mt-2 text-sm text-slate-300">NGN stock repayment: ₦{format(data.summary?.outstandingNgnSupport)} · separately verified</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-sm text-slate-300">Unspent reserved support</p><p className="mt-2 text-2xl font-bold"><UsdValue trx={waitingSupport.filter(c=>c.currency==='SYSTEM_SWITCH').reduce((sum,c)=>sum+c.unused,0)} /></p></div>
        </div>:<p role="alert" className="mt-4 text-sm text-amber-200">Support records are temporarily unavailable. Recheck in the private support workspace; no financial records have been assumed.</p>}
        <div className="mt-4 space-y-3">
          {waitingSupport.slice(0,18).map(c=><article key={c.id} className="rounded-xl border border-white/15 p-4">
            <p className="font-semibold">{c.worker_name} · {label(c.purpose)}</p>
            <p className="mt-1 text-sm text-slate-300">Stage: {label(c.status)}{c.task_reference?' · '+c.task_reference:''}</p>
            {c.currency&&<p className="mt-1 text-sm text-amber-100">Used and unpaid: {format(c.outstanding)} {c.currency==='NGN'?'NGN':'System Switch'} · Reserved unused: {format(c.unused)}</p>}
            <Link href={'/weave/lifestyles/support?caseId='+encodeURIComponent(c.id)} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-cyan-200/30 px-4 py-2 text-sm font-semibold text-cyan-100">Open case · reply or take authorized action</Link>
          </article>)}
        </div>
        {data.supportAvailable&&waitingSupport.length===0&&<p className="mt-4 text-sm text-slate-400">No pending support cases for the currently assigned team. Staff may still submit a new request.</p>}
        <Link href="/weave/lifestyles/support" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-amber-200 px-5 py-3 text-sm font-bold text-[#172633]">Open private Support Workshop</Link>
        <div className="mt-5 border-t border-amber-300/20 pt-5"><h3 className="mb-3 text-base font-bold">Entry-ticket loan decisions</h3><p className="mb-3 text-sm text-slate-300">Review applicants within authorized loan limits; registration remains a separate verified step.</p><RegionalEntryLoanDesk token={token || ''}/></div>
      </section>
      <section id="regional-panel-tasks" className={activePanel==='tasks'?'space-y-3 rounded-xl border border-white/15 bg-slate-950/70 p-4':'hidden'}>
        <h2 className="text-xl font-black">Assign today's work</h2>
        {starter&&<p className="text-sm text-slate-300">Start with one priority the lead can complete and report. An assistant is not required. Review and adapt any draft before assigning it.</p>}
        {!direct.length&&<p className="rounded-lg border border-amber-300/30 p-3 text-sm text-amber-100">No direct workers assigned. Administrations must assign an approved Bridger, Agent or lead manager before you can issue regional tasks.</p>}
        <label className="block text-xs text-slate-300">Approved direct report
          <select value={target} onChange={e=>setTarget(e.target.value)} className="mt-2 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white">
            <option value="">Select a Bridger or lead manager</option>
            {direct.map(m=><option key={m.user_id} value={m.user_id}>{m.name} · {m.position}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-300">Assignment title
          <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} placeholder="e.g. Review prospect follow-up and report outcomes" className="mt-2 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white"/>
        </label>
        <label className="block text-xs text-slate-300">Exact work instructions and expected evidence
          <textarea value={instructions} onChange={e=>setInstructions(e.target.value)} rows={3} maxLength={2000} className="mt-2 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white"/>
        </label>
        <button disabled={working||!direct.some(person=>person.user_id===target)||title.trim().length<6||instructions.trim().length<15}
          onClick={()=>void send({action:'assign',memberId:target,title,instructions})}
          className="min-h-11 rounded-lg border border-cyan-300/40 px-4 py-3 text-sm font-bold disabled:opacity-50">
          Assign work
        </button>
      </section>
    </>}
    <section id="regional-assignment-list" className={!isManager||activePanel==='tasks'?'space-y-3 rounded-xl border border-white/15 bg-slate-950/70 p-4':'hidden'}>
      <h2 className="text-xl font-black">{isManager?'Assignments · Evidence · Review':'My assigned work'}</h2>
      {!isManager&&<p className="text-sm text-slate-300">Begin the assignment, then submit what you found or what blocked you. If work is returned, follow the manager’s note and resubmit on the same assignment. Your <a href="#regional-check-in" className="underline">daily check-in</a> is separate.</p>}
      {!data.tasks.length?<p className="text-sm text-slate-400">No regional assignments in the current work period.</p>:
      data.tasks.slice().sort((a,b)=>{
        const rank=(status:string)=>status==='submitted'?0:status==='returned'?1:status==='in_progress'?2:status==='assigned'?3:4
        return rank(a.status)-rank(b.status)
      }).map(t=><article key={t.id} id={regionalAssignmentAnchor(t.id)} tabIndex={-1} className="scroll-mt-28 space-y-2 break-words border-b border-white/10 pb-4">
        <p className="font-semibold">{t.title}</p>
        <p className="text-xs text-slate-400">{t.assigned_name} · {date(t.work_date)} · {label(t.status)}</p>
        <p className="text-sm text-slate-300">{t.instructions}</p>
        {t.evidence_note&&<p className="text-xs text-cyan-100">{['returned','in_progress'].includes(t.status)?'Previous evidence':'Work evidence'}: {t.evidence_note}</p>}
        {t.manager_note&&<p className="text-xs text-amber-100">{['returned','in_progress'].includes(t.status)?'Correction requested':'Review'}: {t.manager_note}</p>}
        {((isManager&&t.status==='submitted')||(!isManager&&['assigned','returned','in_progress'].includes(t.status)))&&<>
          {(isManager||t.status==='in_progress')&&<textarea aria-label="Task progress or review note" rows={2} maxLength={1500}
            placeholder={isManager?'Explain the review decision or what needs correcting':t.manager_note?'Describe what changed and include the updated evidence':'Describe what you completed and include the evidence'}
            value={notes[t.id]||''} onChange={e=>setNotes(v=>({...v,[t.id]:e.target.value}))}
            className="w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-sm text-white"/>}
          <div className="flex flex-wrap gap-2">
          {(isManager?['completed','returned']:t.status==='in_progress'?['submitted']:['in_progress']).map(status=>
            <button key={status} disabled={working||(status!=='in_progress'&&(notes[t.id]||'').trim().length<(status==='submitted'?15:8))}
              onClick={()=>void send({action:'task_progress',taskId:t.id,status,...(status==='in_progress'?{}:{note:notes[t.id]})})}
              className="min-h-10 rounded-lg border border-cyan-300/30 px-3 text-xs font-semibold disabled:opacity-50">
              {status==='completed'?'Approve completion':status==='returned'?'Return for correction':
                status==='submitted'?(t.manager_note?'Submit revised evidence':'Submit evidence'):t.status==='returned'?'Resume work':'Begin work'}</button>)}
          </div>
        </>}
      </article>)}
    </section>
    {!isManager&&<section id="regional-check-in" className="space-y-3 rounded-xl border border-white/15 bg-slate-950/70 p-4">
      <h2 className="text-xl font-black">My daily presence</h2>
      <p className="text-sm text-slate-300">Record the actual work you are doing, or request help without losing your position.</p>
      <label className="block text-xs text-slate-300">Today's participation
        <select value={workStatus} onChange={e=>setWorkStatus(e.target.value)}
          className="mt-2 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white">
          <option value="working">Working</option>
          <option value="needs_help">I need assistance</option>
          <option value="no_assignment">No work assigned yet</option>
        </select>
      </label>
      <label className="block text-xs text-slate-300">What are you working on, or what help do you need?
        <textarea value={summary} onChange={e=>setSummary(e.target.value)} rows={4} maxLength={2000}
          className="mt-2 w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white"/>
      </label>
      <button disabled={working||summary.trim().length<15}
        onClick={()=>void send({action:'check_in',workStatus,summary})}
        className="min-h-11 rounded-lg border border-cyan-300/40 px-4 py-3 text-sm font-semibold disabled:opacity-50">
        Record today's check-in
      </button>
      {data.checkins.slice(0,4).map(c=><div key={date(c.work_date)} className="border-t border-white/10 pt-2 text-xs">
        <p>{date(c.work_date)} · {label(c.work_status)} · {label(c.support_status)}</p>
        <p className="mt-1 text-slate-300">{c.summary}</p>
        {c.manager_response&&<p className="mt-1 text-cyan-200">Regional Manager: {c.manager_response}</p>}
      </div>)}
    </section>}
    {isManager&&<section className={activePanel==='support'?'space-y-3 rounded-xl border border-amber-300/20 bg-slate-950/70 p-4':'hidden'}>
      <h2 className="text-xl font-black">Employee care · Check-in obstacles needing attention</h2>
      <p className="text-sm leading-6 text-slate-300">These are regional check-in responses. For funded help, open the employee's private Work Support case; acknowledging a check-in does not approve money or discharge a repayment obligation.</p>
      {!support.length?<p className="text-sm text-slate-400">No unresolved requests for staff support in the displayed period.</p>:
      support.map(c=>{
        const k=c.member_user_id+'-'+date(c.work_date)
        return <article key={k} className="space-y-2 rounded-lg border border-white/15 p-3">
          <p className="font-semibold">{c.member_name} · {date(c.work_date)}</p>
          <p className="text-sm text-slate-300">{c.summary}</p>
          <textarea aria-label="Support response" placeholder="Explain guidance given or the next authorized step"
            maxLength={2000} rows={2} value={notes[k]||''}
            onChange={e=>setNotes(x=>({...x,[k]:e.target.value}))}
            className="w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-sm text-white"/>
          <div className="flex flex-wrap gap-2">
            <Link href={'/weave/lifestyles/support?workerId='+encodeURIComponent(c.member_user_id)} className="inline-flex min-h-11 items-center rounded-lg border border-amber-200/30 px-3 py-2 text-sm font-semibold text-amber-100">Open a private support conversation</Link>
            {['acknowledged','resolved'].map(status=><button key={status} disabled={working||(notes[k]||'').trim().length<10}
              onClick={()=>void send({action:'respond_support',memberId:c.member_user_id,workDate:date(c.work_date),note:notes[k],supportStatus:status})}
              className="min-h-10 rounded-lg border border-white/25 px-3 text-xs font-semibold disabled:opacity-50">
              {status==='resolved'?'Mark support resolved':'Acknowledge & respond'}</button>)}
          </div>
        </article>
      })}
    </section>}
    <DistributionEntryBonusDesk token={token || ''}/>
    <footer className="text-xs leading-6 text-slate-400">The Regional Manager supervises verified work and support, not payment confirmation, employment appointment, Client ownership or salary credits. Administrations retains those authorities.</footer>
  </main>
}
