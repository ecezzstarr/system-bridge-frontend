'use client'

import {useEffect,useState} from 'react'
import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {Activity,ArrowLeft,CloudUpload,History,RefreshCw,RotateCcw,ShieldCheck,Server} from 'lucide-react'
import {toast} from 'sonner'
import {useAuth} from '@/lib/auth-provider'
import {visiblePoll} from '@/lib/visible-poll'
import WorkGithubOracleFlow,{type WorkMainCandidate} from '@/components/admin/work-github-oracle-flow'

type Job={
  id:string;server_key:string;action:'deploy_latest'|'rollback';target_sha:string|null
  resolved_sha:string|null;previous_sha:string|null;status:string
  requested_at:string;started_at:string|null;finished_at:string|null;verification:string|null
  details?:{runId?:number;artifactId?:number;artifactName?:string;artifactDigest?:string}
}
type WindowsPackage={sha:string;workflowUrl:string;artifactName:string;status:'missing'|'building'|'failed'|'ready'|'artifact_missing';runUrl:string|null;runId?:number;artifactId?:number;artifactDigest?:string|null}
type Snapshot={success:boolean;windowsPackageBuildConfigured?:boolean;windowsLedger?:boolean;executionMode:'windows_manual'|'host_worker';serverKey:string;hostProvider:string;activeRelease:string|null;workerOnline:boolean;workerLastSeen:string|null;healthyReleases:string[];healthyReleaseCount:number; jobs:Job[];error?:string}
const abbreviated=(sha:string|null|undefined)=>sha?sha.slice(0,12):'unreported'
const date=(time:string|null)=>time?new Date(time).toLocaleString():'—'
export default function SovereignReleaseWorkshop(){
  const {user,token,isInitialized}=useAuth()
  const router=useRouter()
  const [state,setState]=useState<Snapshot|null>(null)
  const [selected,setSelected]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [githubMain,setGithubMain]=useState<WorkMainCandidate|null>(null)
  const [mode,setMode]=useState<'deploy_latest'|'rollback'>('deploy_latest')
  const [loading,setLoading]=useState(true)
  const [refresh,setRefresh]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [windowsPackage,setWindowsPackage]=useState<WindowsPackage|null>(null)
  const [packageError,setPackageError]=useState('')
  const [windowsActionError,setWindowsActionError]=useState('')
  const [checkingPackage,setCheckingPackage]=useState(false)
  const [checkingAutomaticPackage,setCheckingAutomaticPackage]=useState(false)
  const headers=()=>({'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})})
  useEffect(()=>{if(isInitialized&&user?.role!=='admin')router.replace('/dashboard')},[isInitialized,user?.role,router])
  useEffect(()=>{
    if(user?.role!=='admin')return
    let disposed=false
    const stop=visiblePoll(async signal=>{
      try{
        const response=await fetch('/api/admin/release-workshop',{headers:headers(),cache:'no-store',signal})
        const data:Snapshot=await response.json()
        if(!response.ok||!data.success)throw Error(data.error||'Release state unavailable')
        if(disposed||signal.aborted)return
        setState(data)
        const rollbackReleases=data.healthyReleases.filter(sha=>sha!==data.activeRelease?.toLowerCase())
        setSelected(previous=>rollbackReleases.includes(previous)?previous:rollbackReleases[0]||'')
        setError('')
      }catch(err){
        if(!disposed&&!document.hidden)setError(signal.aborted?'The release records did not respond. Retry to check again.':
          err instanceof Error?err.message:'Release state unavailable')
      }finally{if(!disposed&&(!signal.aborted||!document.hidden))setLoading(false)}
    },12000)
    return ()=>{disposed=true;stop()}
  },[user?.id,user?.role,token,refresh])
  const refreshRelease=()=>{
    setLoading(true)
    setRefresh(value=>value+1)
  }
  const windows=state?.executionMode==='windows_manual'
  const inProgress=state?.jobs.find(job=>job.status==='queued'||job.status==='running')
  const activeSha=state?.activeRelease?.toLowerCase()
  const queuedExactLive=Boolean(inProgress?.status==='queued'&&activeSha&&inProgress.target_sha===activeSha&&inProgress.previous_sha!==activeSha)
  const queuedPreviousLive=Boolean(inProgress?.status==='queued'&&activeSha&&inProgress.previous_sha===activeSha&&inProgress.target_sha!==activeSha)
  const queuedMismatch=Boolean(inProgress?.status==='queued'&&!queuedExactLive&&!queuedPreviousLive)
  const checksPassed=githubMain?.check.state==='passed'&&githubMain?.securityCheck?.state==='passed'
  const alreadyLive=Boolean(githubMain?.sha&&state?.activeRelease?.toLowerCase()===githubMain.sha)
  const eligibleSha=windows&&checksPassed&&!alreadyLive&&!inProgress?githubMain?.sha:null
  useEffect(()=>{
    if(!eligibleSha||user?.role!=='admin')return
    const controller=new AbortController()
    setCheckingAutomaticPackage(true);setPackageError('')
    void (async()=>{
      try{
        const response=await fetch('/api/admin/release-workshop',{method:'POST',cache:'no-store',signal:controller.signal,
          headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},
          body:JSON.stringify({action:'inspect_windows_package',targetSha:eligibleSha})})
        const body=await response.json()
        if(!response.ok||body?.candidate?.sha!==eligibleSha)throw Error(body?.error||'Windows package state unavailable')
        if(!controller.signal.aborted)setWindowsPackage(body.candidate)
      }catch(err){
        if(!controller.signal.aborted){setWindowsPackage(null);setPackageError(err instanceof Error?err.message:'Windows package state unavailable')}
      }finally{if(!controller.signal.aborted)setCheckingAutomaticPackage(false)}
    })()
    return ()=>{controller.abort();setCheckingAutomaticPackage(false)}
  },[eligibleSha,token,user?.role,refresh])
  const checkWindowsPackage=async(build=false)=>{
    if(!state||!eligibleSha||checkingPackage||checkingAutomaticPackage)return
    const sha=eligibleSha
    if(build&&(!state.windowsPackageBuildConfigured||!window.confirm('Build the Windows package for '+sha+'? This does not deploy it.')))return
    setCheckingPackage(true);setPackageError('')
    try{
      const response=await fetch('/api/admin/release-workshop',{method:'POST',headers:headers(),
        body:JSON.stringify({action:build?'build_windows_package':'inspect_windows_package',targetSha:sha,...(build?{confirmation:'BUILD'}:{})})})
      const body=await response.json()
      if(!response.ok||body?.candidate?.sha!==sha)throw new Error(body?.error||'Windows package state unavailable')
      setWindowsPackage(body.candidate)
    }catch(error){setWindowsPackage(null);setPackageError(error instanceof Error?error.message:'Windows package state unavailable')}
    finally{setCheckingPackage(false)}
  }
  const submit=async()=>{
    if(!state||state.executionMode==='windows_manual'||busy||loading||error)return
    const phrase=mode==='rollback'?'ROLL BACK':'DEPLOY'
    if(confirmation!==phrase){
      toast.error(`Enter ${phrase} exactly to confirm`)
      return
    }
    if(mode==='rollback'&&!selected){
      toast.error('Select a previously healthy release')
      return
    }
    if(mode==='deploy_latest'&&(githubMain?.check.state!=='passed'||githubMain?.securityCheck?.state!=='passed')){
      toast.error('Wait for both Production and Security checks on exact current GitHub main')
      return
    }
    if(!window.confirm(mode==='rollback'
      ? `Request a verified production rollback to ${selected}? The host must approve this target from its history.`
      : `Deploy the GitHub main release ${githubMain?.sha} to the configured host? The worker will reject a changed commit or failed CI.`)){
      return
    }
    setBusy(true)
    try{
      const res=await fetch('/api/admin/release-workshop',{
        method:'POST',headers:headers(),body:JSON.stringify({
          action:mode,confirmation,targetSha:mode==='rollback'?selected:githubMain?.sha,
        }),
      })
      const body=await res.json()
      if(!res.ok)throw Error(body.error||'Release request not accepted')
      setConfirmation('')
      toast.success('Request queued. No release has been deployed yet.')
      refreshRelease()
    }catch(err:any){toast.error(err.message||'Unable to submit release request')}
    finally{setBusy(false)}
  }
  async function windowsOperation(action:'approve_windows_release'|'begin_windows_cutover'|'verify_windows_cutover'|'reconcile_windows_live'|'cancel_windows_approval'|'record_windows_restore'){
    if(!state?.windowsLedger||busy||loading||error)return
    const phrases={approve_windows_release:'RELEASE',begin_windows_cutover:'BEGIN CUTOVER',
      verify_windows_cutover:'VERIFY',reconcile_windows_live:'RECONCILE LIVE',cancel_windows_approval:'CANCEL',record_windows_restore:'RESTORED'} as const
    const targetSha=action==='reconcile_windows_live'?inProgress?.target_sha:currentWindowsPackage?.sha
    if(action==='approve_windows_release'&&(currentWindowsPackage?.status!=='ready'||!targetSha||targetSha!==eligibleSha||busyInspect))return
    if(action!=='approve_windows_release'&&!inProgress)return
    if(action==='reconcile_windows_live'&&!queuedExactLive)return
    if((action==='begin_windows_cutover'||action==='cancel_windows_approval')&&!queuedPreviousLive)return
    const recordedSha=inProgress?.target_sha||targetSha
    const prompts={
      approve_windows_release:`Approve Windows package ${recordedSha}? This records your approval only; nothing is installed.`,
      begin_windows_cutover:`Start the handoff for ${recordedSha} only after the laptop operator confirms backups, migration review and private staging. Confirm those checks are complete?`,
      verify_windows_cutover:'Check that the approved release is healthy on the public site?',
      reconcile_windows_live:`Record the exact previously approved release ${recordedSha} only if it is already publicly healthy? This does not install software, confirm backup/staging, or invent a handoff time.`,
      cancel_windows_approval:'Cancel this approval before the laptop operator starts?',
      record_windows_restore:'Check that the previous release is healthy again?',
    }
    if(!window.confirm(prompts[action]))return
    setBusy(true)
    setWindowsActionError('')
    try{
      const response=await fetch('/api/admin/release-workshop',{method:'POST',headers:headers(),
        body:JSON.stringify({action,confirmation:phrases[action],targetSha,jobId:inProgress?.id})})
      const result=await response.json()
      if(!response.ok||!result?.job)throw Error(result?.error||'Windows release request not accepted')
      toast.success(action==='verify_windows_cutover'?'Exact Windows release verified healthy.':
        action==='reconcile_windows_live'?'Exact live release reconciled. No host changes made.':
        action==='record_windows_restore'?'Previous application release verified back online.':
        action==='begin_windows_cutover'?'Cutover recorded. Apply the approved package on the laptop.':
        action==='cancel_windows_approval'?'Unused approval cancelled.':'Exact package authorized. No production changes made.')
      refreshRelease()
    }catch(err:unknown){const message=err instanceof Error?err.message:'Windows release request not accepted';setWindowsActionError(message);toast.error(message)}
    finally{setBusy(false)}
  }
  const cancel=async(id:string)=>{
    if(busy||loading||error||!window.confirm('Cancel this queued request before the host claims it? Running deployments cannot be cancelled.'))return
    setBusy(true)
    try{
      const response=await fetch('/api/admin/release-workshop',{
        method:'POST',headers:headers(),body:JSON.stringify({
          action:'cancel_queued',jobId:id,confirmation:'CANCEL',
        }),
      })
      const body=await response.json()
      if(!response.ok)throw Error(body.error||'Unable to cancel this request')
      toast.success('Unclaimed release request cancelled')
      refreshRelease()
    }catch(err:any){toast.error(err.message||'Cancellation rejected')}
    finally{setBusy(false)}
  }
  if(!isInitialized||user?.role!=='admin')return null
  const currentWindowsPackage=eligibleSha&&windowsPackage?.sha===eligibleSha?windowsPackage:null
  const busyInspect=checkingPackage||checkingAutomaticPackage
  const windowsOperationChoice = !inProgress
    ? {action:'approve_windows_release',button:'Approve verified package'} as const
    : queuedExactLive
      ? {action:'reconcile_windows_live',button:'Record verified live release'} as const
    : inProgress.status==='queued'
      ? {action:'begin_windows_cutover',button:'Confirm laptop is ready'} as const
      : {action:'verify_windows_cutover',button:'Verify the live release'} as const
  const windowsCanContinue=state?.windowsLedger&&!busy&&!loading&&!error&&!queuedMismatch
    &&(inProgress||(!busyInspect&&currentWindowsPackage?.status==='ready'))
  const rollbackReleases=state?.healthyReleases.filter(sha=>sha!==state.activeRelease?.toLowerCase())||[]
  return <main className="mx-auto max-w-6xl px-4 py-8 text-white" data-sovereign-release-workshop="protected">
    <Link href="/admin/deployment-records" className="inline-flex items-center gap-2 text-xs text-sky-200"><ArrowLeft className="h-4 w-4"/>Sovereign + Flame Record</Link>
    <header className="mt-5 border-b border-white/10 pb-6">
      <p className="text-[10px] font-black uppercase tracking-widest text-orange-200">Administrations · Production Authority</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">WEAVE Release Workshop</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">Administrations manages verified company releases here. The active host determines how to prepare and apply an update. Neither source code nor host commands are accepted from this page.</p>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">When company code changes, verify the work it supports. A Client must still reach their own systems, a worker must still carry out the right assignment, and customer and company records must carry through the release.</p>
      <Link href="/admin/github-workshop" className="mt-3 mr-3 inline-flex border border-sky-200/30 px-4 py-2 text-xs font-bold text-sky-200">GitHub Workshop · Review and check →</Link>
      <Link href="/admin/code-workshop" className="mt-3 mr-3 inline-flex border border-sky-200/30 px-4 py-2 text-xs font-bold text-sky-200">Company Code Workshop · Write source →</Link>
      <Link href="/admin/file-folder-world-releases" className="mt-3 inline-flex border border-sky-200/30 px-4 py-2 text-xs font-bold text-sky-200">File Folder Update Engine · All four tiers →</Link>
    </header>
    {error&&<div className="mt-4 rounded-xl border border-red-300/20 bg-red-400/10 p-4 text-sm text-red-200">
      <p role="alert">{error}</p>
      <button type="button" onClick={refreshRelease} disabled={loading} className="mt-2 min-h-11 rounded-lg border border-white/20 px-3 font-bold">Retry release status</button>
    </div>}
    {loading&&!state?<p className="py-12 text-sm text-slate-300">Reading the current release authority…</p>:state&&<>
      {windows?<div className="mt-5 grid gap-3 sm:grid-cols-3" data-release-target="windows-laptop">
        <div className="rounded-xl border border-white/10 p-4"><Server className="h-5 w-5 text-sky-300"/><p className="mt-3 text-xs text-slate-400">Production host</p><p className="mt-1 text-sm font-black">{state.hostProvider}</p></div>
        <div className="rounded-xl border border-white/10 p-4"><Activity className="h-5 w-5 text-emerald-300"/><p className="mt-3 text-xs text-slate-400">Active reported release</p><p className="mt-1 break-all font-mono text-sm font-black">{abbreviated(state.activeRelease)}</p></div>
        <div className="rounded-xl border border-white/10 p-4"><ShieldCheck className="h-5 w-5 text-amber-300"/><p className="mt-3 text-xs text-slate-400">Public connection</p><a href="https://weavingsystem.online/api/health/ready" target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-bold text-sky-200 underline">Check Cloudflare HTTPS health</a></div>
      </div>:<div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><Server className="h-5 w-5 text-sky-300"/><p className="mt-3 text-xs text-slate-400">Active reported release</p><p className="mt-1 break-all font-mono text-sm font-black">{abbreviated(state.activeRelease)}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><ShieldCheck className="h-5 w-5 text-emerald-300"/><p className="mt-3 text-xs text-slate-400">Verified releases recorded</p><p className="mt-1 text-xl font-black">{state.healthyReleaseCount}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><Activity className="h-5 w-5 text-orange-300"/><p className="mt-3 text-xs text-slate-400">Independent release worker</p><p className="mt-1 text-sm font-black">{inProgress?.status==='running'?'Executing release':state.workerOnline?'Connected':'Not recently connected'}</p><p className="mt-1 text-xs text-slate-400">{state.workerLastSeen?'Last check '+date(state.workerLastSeen):'Host setup not verified'} · {inProgress?.status||'No active request'}</p></div>
      </div>}
   <Link href="/admin/hosting-continuity" className="inline-flex min-h-11 items-center rounded-xl border border-cyan-200/35 px-4 py-3 text-sm text-cyan-100">Hosting Continuity Workshop</Link>
      {!windows&&<WorkGithubOracleFlow token={token} workerOnline={state.workerOnline} activeRelease={state.activeRelease} onMainChange={setGithubMain}/>}
      {windows?<section className="mt-5 rounded-2xl border border-orange-300/20 bg-[#0c1824] p-5" data-windows-package-handoff="manual">
        <h2 className="text-lg font-black">Release to the Windows laptop</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">Approve the package, hand it to the laptop operator, then verify the live site.</p>
        <div role="status" className="mt-4 rounded-xl border border-orange-300/25 p-4 text-sm text-slate-200">
          <p className="font-black">
            {queuedExactLive?'Approved release already running — record verification':
              queuedMismatch?'Release mismatch — operator review required':
              inProgress?.status==='queued'?'2. Hand off to the laptop operator':
              inProgress?.status==='running'?'3. Verify the live release':
              alreadyLive?'Main is already live':'1. Approve the verified package'}
          </p>
          <p className="mt-2">
            {queuedExactLive?'The laptop reports the exact approved version, but the handoff was not recorded. Verify its public health to reconcile the ledger without reinstalling or claiming that backups or staging occurred. Review those separately.':
              queuedMismatch?'The reported laptop version matches neither the previous nor the approved release. Do not start or cancel this approval; request operator review.':
              inProgress?.status==='queued'?'The approved package is ready for staging. Before confirming readiness, back up PostgreSQL and media, review any migration and rehearse on the laptop. Keep the previous package for rollback.':
              inProgress?.status==='running'?'The operator installs the pinned package on the laptop. After installation, verify that this exact version is healthy on the public site.':
              alreadyLive?'The reported live version matches GitHub main. No update to approve.':
              !checksPassed?'Waiting for Production and Security checks on GitHub main.':
              busyInspect?'Looking up the Windows package…':
              currentWindowsPackage?.status==='ready'?'Checks passed. Approval pins this package and does not install it.':
              currentWindowsPackage?.status==='building'?'GitHub is building the Windows package. Refresh to check again.':
              currentWindowsPackage?.status==='failed'?'The Windows build failed. Open its GitHub run before trying again.':
              currentWindowsPackage?.status==='artifact_missing'?'The package is missing or expired. Build it again.':
              'No Windows package is available yet. The build normally starts after checks pass.'}
          </p>
          {(inProgress?.target_sha||githubMain?.sha)&&<p className="mt-2 break-all font-mono text-xs">Version: {inProgress?.target_sha||githubMain?.sha}</p>}
          {packageError&&eligibleSha&&<p role="alert" className="mt-2 text-rose-200">{packageError}</p>}
          {windowsActionError&&<p role="alert" className="mt-2 text-rose-200">{windowsActionError}</p>}
          {!state.windowsLedger&&<p className="mt-2 text-amber-200">Release approvals are disabled. Ask the laptop operator to enable the release ledger.</p>}
        </div>
        {state.windowsLedger&&!queuedMismatch&&(inProgress||currentWindowsPackage?.status==='ready')&&<button type="button" disabled={!windowsCanContinue}
          onClick={()=>void windowsOperation(windowsOperationChoice.action)}
          className="mt-4 min-h-11 rounded-xl bg-orange-200 px-4 text-sm font-black text-[#09131e] disabled:opacity-35">{busy?'Working…':windowsOperationChoice.button}</button>}
        {eligibleSha&&currentWindowsPackage?.status!=='ready'&&<button type="button" disabled={busyInspect||loading||Boolean(error)}
          onClick={()=>void checkWindowsPackage()} className="mt-4 min-h-11 rounded-xl border border-orange-200/40 px-4 text-sm font-bold disabled:opacity-35">Refresh package status</button>}
        {Number.isSafeInteger(inProgress?.details?.runId)?<a className="ml-3 inline-block text-sm text-cyan-200 underline" target="_blank" rel="noreferrer"
          href={'https://github.com/ecezzstarr/system-bridge-frontend/actions/runs/'+inProgress?.details?.runId}>Open approved package</a>:
          currentWindowsPackage&&<a href={currentWindowsPackage.runUrl||currentWindowsPackage.workflowUrl} target="_blank" rel="noopener noreferrer"
            className="ml-3 inline-block text-sm text-sky-200 underline">Open Windows package in GitHub</a>}
        <details className="mt-5 border-t border-orange-300/20 pt-4 text-sm text-slate-300">
          <summary className="cursor-pointer font-bold">Technical details and recovery</summary>
          {inProgress?.details?.artifactName&&<p className="mt-2 break-all text-xs">Artifact: {inProgress.details.artifactName}</p>}
          {inProgress?.details?.artifactDigest&&<p className="mt-2 break-all text-xs">Digest: {inProgress.details.artifactDigest}</p>}
          {eligibleSha&&currentWindowsPackage&&['missing','failed','artifact_missing'].includes(currentWindowsPackage.status)&&(state.windowsPackageBuildConfigured
            ? <button type="button" disabled={busyInspect||loading||Boolean(error)} onClick={()=>void checkWindowsPackage(true)}
                className="mt-3 block min-h-11 rounded-xl border border-orange-200/50 px-4 text-sm font-bold disabled:opacity-35">Build this exact Windows package</button>
            : <p className="mt-2 text-xs">If the package did not build automatically, open the linked GitHub workflow and use the version above as Expected SHA.</p>)}
          {state.windowsLedger&&queuedPreviousLive&&<button type="button" disabled={!windowsCanContinue}
            onClick={()=>void windowsOperation('cancel_windows_approval')} className="mt-3 min-h-11 rounded-xl border border-orange-200/40 px-4 text-sm disabled:opacity-35">Cancel approval</button>}
          {state.windowsLedger&&inProgress?.status==='running'&&<button type="button" disabled={!windowsCanContinue}
            onClick={()=>void windowsOperation('record_windows_restore')} className="mt-3 min-h-11 rounded-xl border border-orange-200/40 px-4 text-sm disabled:opacity-35">Check previous release after restore</button>}
          {state.windowsLedger&&<>
            <details className="pt-2 text-sm text-slate-300">
              <summary className="font-bold">Windows release history</summary>
              {state.jobs.length===0?<p className="mt-2">No Windows release approvals yet.</p>:state.jobs.map(job=><div key={job.id} className="mt-2 rounded-xl border border-white/15 p-3">
                <p className="font-bold">{job.status==='queued'?(job.target_sha===activeSha?'Authorized, live verification pending':'Authorized, handoff unrecorded'):job.status==='healthy'?'Verified healthy':job.status==='running'?'Cutover pending health':job.status}</p>
                <p className="break-all font-mono text-xs">{job.target_sha}</p>
                <p className="mt-1 text-xs">{job.verification}</p>
              </div>)}
            </details>
          </>}
        </details>
        <details className="mt-5 text-sm text-slate-300">
          <summary className="cursor-pointer font-bold">GitHub checks and review</summary>
          <WorkGithubOracleFlow token={token} workerOnline={state.workerOnline} activeRelease={state.activeRelease} onMainChange={setGithubMain} windowsManual windowsPackageReady={currentWindowsPackage?.status==='ready'}/>
        </details>
      </section>:<><section className="mt-5 rounded-2xl border border-orange-300/20 bg-[#0c1824] p-5">
        <h2 className="text-lg font-black">Control production</h2>
        <p className="mt-2 text-xs leading-5 text-slate-300">One request at a time per server. A new release must be the exact GitHub main commit shown above with a successful Production Check. A rollback must be a release recorded healthy on this server. Both are independently checked by the host.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {([{value:'deploy_latest',title:'Deploy verified update',Icon:CloudUpload},{value:'rollback',title:'Restore previous release',Icon:RotateCcw}] as const).map(item=><button key={item.value} onClick={()=>{setMode(item.value);setConfirmation('')}} className={mode===item.value?'inline-flex items-center gap-2 rounded-xl bg-orange-200 px-4 py-3 text-xs font-black text-[#06121c]':'inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-bold text-white'}><item.Icon className="h-4 w-4"/>{item.title}</button>)}
        </div>
        {mode==='deploy_latest'&&<div className="mt-5 rounded-xl border border-cyan-200/15 bg-cyan-400/[.04] p-3 text-xs text-slate-200">
          <p className="text-[10px] font-black uppercase tracking-wider text-cyan-200">Pinned GitHub main release</p>
          <p className="mt-2 break-all font-mono">{githubMain?.sha||'Unable to verify GitHub main'}</p>
          <p className="mt-1 text-slate-400">Production Check: {githubMain?.check.state||'Unavailable'}. Security Check: {githubMain?.securityCheck?.state||'Unavailable'}. A new merge changes this SHA and requires both checks again.</p>
        </div>}
        {mode==='rollback'&&<label className="mt-5 block text-xs text-slate-200">Healthy release to restore
          <select value={selected} onChange={e=>setSelected(e.target.value)} className="mt-2 block w-full rounded-lg border border-white/20 bg-[#09131e] p-3 font-mono text-xs text-white">
            {rollbackReleases.length===0?<option value="">No previous releases available</option>:rollbackReleases.map(sha=><option key={sha} value={sha}>{sha}</option>)}
          </select>
        </label>}
        <label className="mt-5 block text-xs font-semibold text-slate-200">Type {mode==='rollback'?'ROLL BACK':'DEPLOY'} to authorize this request
          <input value={confirmation} onChange={event=>setConfirmation(event.target.value)} placeholder={mode==='rollback'?'ROLL BACK':'DEPLOY'} autoCapitalize="characters" autoComplete="off" className="mt-2 block w-full rounded-lg border border-white/20 bg-[#09131e] p-3 text-sm font-black text-white"/>
        </label>
        <button disabled={Boolean(inProgress)||busy||loading||Boolean(error)||confirmation!==(mode==='rollback'?'ROLL BACK':'DEPLOY')||(mode==='rollback'&&!selected)||(mode==='deploy_latest'&&(githubMain?.check.state!=='passed'||githubMain?.securityCheck?.state!=='passed'))} onClick={()=>void submit()} className="mt-4 min-h-12 w-full rounded-xl bg-orange-200 px-4 text-sm font-black text-[#09131e] disabled:opacity-35">{busy?'Submitting request…':inProgress?'Release already in progress':mode==='rollback'?'Request verified rollback':'Request verified deployment'}</button>
        {!state.workerOnline&&<p role="status" className="mt-3 rounded-xl border border-amber-300/25 bg-amber-400/[.06] p-3 text-xs leading-5 text-amber-100">No host worker heartbeat within the last minute. A new request can be queued, but it will not deploy until the separate WEAVE release worker is installed and connected.</p>}
        <p className="mt-3 text-[11px] leading-5 text-slate-400">A queued request is not proof of deployment. Successful health verification and an updated Sovereign + Flame Record are required. Configured host: {state.hostProvider} · {state.serverKey}.</p>
      </section>
      <section className="mt-5 rounded-2xl border border-white/10 bg-black/25 p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">Release operation history</h2><button onClick={refreshRelease} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-bold"><RefreshCw className="h-4 w-4"/>Refresh</button></div>
        <div className="mt-4 space-y-3">
          {state.jobs.length===0?<p className="text-sm text-slate-400">No Administrations deployment requests yet. Earlier host deployment events remain in Sovereign + Flame Record.</p>:state.jobs.map(job=><article key={job.id} className="rounded-xl border border-white/10 bg-white/[.025] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs font-bold uppercase text-orange-200">{job.action==='rollback'?'Rollback':'Deploy'} · {job.status.replaceAll('_',' ')}</p><p className="text-xs text-slate-400">{date(job.requested_at)}</p></div>
            <p className="mt-2 break-all font-mono text-xs text-white">{job.resolved_sha||job.target_sha||'Exact GitHub commit pending'}</p>
            {job.previous_sha&&<p className="mt-1 break-all font-mono text-[10px] text-slate-400">Previous: {job.previous_sha}</p>}
            {job.verification&&<p className="mt-2 text-xs leading-5 text-slate-300">{job.verification}</p>}
            {job.status==='queued'&&<button type="button" disabled={busy||loading||Boolean(error)} onClick={()=>void cancel(job.id)} className="mt-3 rounded-lg border border-amber-300/30 px-3 py-2 text-xs font-bold text-amber-100 disabled:opacity-40">Cancel queued request</button>}
            {job.status==='running'&&<p className="mt-2 text-xs text-amber-200">Host executing or verifying. Do not submit another release.</p>}
          </article>)}
        </div>
      </section>
      <footer className="mt-5 text-xs leading-5 text-slate-400"><History className="mr-2 inline h-4 w-4"/>Work commits and reviewed merges enter GitHub main; The independent host executes only the pinned CI-verified SHA through the independent host worker. Database, DNS, persistent media and backup continuity must also be maintained when moving hosts.</footer>
      </>}
    </>}
  </main>
}
