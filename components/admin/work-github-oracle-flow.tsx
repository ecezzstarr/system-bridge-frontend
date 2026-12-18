'use client'

import {useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {visiblePoll} from '@/lib/visible-poll'
import {ArrowUpRight,CheckCircle2,GitMerge,GitPullRequest,RefreshCw,ShieldCheck,Server} from 'lucide-react'
import type {weaveWorkAreaFromReview} from '@/lib/weave-workshop-purpose'

export type WorkMainCandidate={
  sha:string
  check:{state:'passed'|'pending'|'failed'|'missing'|'unavailable';runUrl:string|null;sha:string}
  securityCheck?:WorkMainCandidate['check']
}
type WorkPull={
  number:number;title:string;url:string;headSha:string;branch:string;draft:boolean;author:string
  check:WorkMainCandidate['check'];securityCheck:WorkMainCandidate['check'];mergeReady:boolean
  workArea?:ReturnType<typeof weaveWorkAreaFromReview>
}
type Board={
  repository:string;repositoryUrl:string;main:WorkMainCandidate|null;pulls:WorkPull[]
  issues:string[];pullsAvailable:boolean
  promotions:Array<{id:string;pr_number:number;head_sha:string;result_sha:string|null;status:string;created_at:string}>
  promotionConfigured:boolean;sourceWritingConfigured:boolean;sourceAuditReady:boolean;fetchedAt:string;mainCheckedAt:string
}
const short=(sha:string)=>sha.slice(0,12)
const stateLabel=(value:WorkMainCandidate['check']['state'])=>({
  passed:'Passed',pending:'Running',failed:'Failed',missing:'No recent run',unavailable:'Unavailable',
})[value]

const fullSha=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{40}$/i.test(value)
const githubUrl=(value:unknown):value is string=>typeof value==='string'&&/^https:\/\/github\.com\//i.test(value)
const validCheck=(check:any,sha:string)=>Boolean(check&&typeof check.state==='string'&&
  ['passed','pending','failed','missing','unavailable'].includes(check.state)&&fullSha(check.sha)&&
  check.sha.toLowerCase()===sha.toLowerCase()&&(check.runUrl===null||githubUrl(check.runUrl)))
function isReleaseBoard(value:any):value is Board{
  return Boolean(value&&githubUrl(value.repositoryUrl)&&
    typeof value.pullsAvailable==='boolean'&&typeof value.promotionConfigured==='boolean'&&
    typeof value.sourceWritingConfigured==='boolean'&&typeof value.sourceAuditReady==='boolean'&&
    typeof value.mainCheckedAt==='string'&&typeof value.fetchedAt==='string'&&
    Array.isArray(value.issues)&&value.issues.every((issue:unknown)=>typeof issue==='string')&&
    (value.main===null||(fullSha(value.main?.sha)&&validCheck(value.main.check,value.main.sha)&&validCheck(value.main.securityCheck,value.main.sha)))&&
    Array.isArray(value.pulls)&&value.pulls.every((pull:any)=>pull&&Number.isSafeInteger(pull.number)&&
      typeof pull.title==='string'&&typeof pull.branch==='string'&&typeof pull.author==='string'&&
      githubUrl(pull.url)&&typeof pull.draft==='boolean'&&typeof pull.mergeReady==='boolean'&&
      fullSha(pull.headSha)&&validCheck(pull.check,pull.headSha)&&validCheck(pull.securityCheck,pull.headSha)&&
      (!pull.workArea||(typeof pull.workArea.label==='string'&&typeof pull.workArea.review==='string')))&&
    Array.isArray(value.promotions)&&value.promotions.every((p:any)=>p&&
      typeof p.id==='string'&&typeof p.pr_number==='number'&&typeof p.status==='string'&&
      typeof p.created_at==='string'&&typeof p.head_sha==='string'&&(p.result_sha===null||typeof p.result_sha==='string')))
}

export default function WorkGithubOracleFlow({
  token,onMainChange,workerOnline,activeRelease,windowsManual=false,windowsPackageReady=false,githubWorkshop=false,
}:{
  token:string|null
  onMainChange:(main:WorkMainCandidate|null)=>void
  workerOnline:boolean
  activeRelease:string|null
  githubWorkshop?:boolean
  windowsManual?:boolean
  windowsPackageReady?:boolean
}){
  const [board,setBoard]=useState<Board|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [selectedPr,setSelectedPr]=useState<{number:number;headSha:string}|null>(null)
  const [mergePhrase,setMergePhrase]=useState('')
  const [notice,setNotice]=useState('')
  const [refreshVersion,setRefreshVersion]=useState(0)
  const refreshMainRequested=useRef(false)
  const refresh=()=>{
    refreshMainRequested.current=true
    setSelectedPr(null)
    setMergePhrase('')
    onMainChange(null)
    setLoading(true)
    setRefreshVersion(previous=>previous+1)
  }
  useEffect(()=>{
    if(!token){setBoard(null);onMainChange(null);setLoading(false);return}
    let disposed=false
    const stop=visiblePoll(async signal=>{
      const refreshMain=refreshMainRequested.current
      refreshMainRequested.current=false
      try{
        const response=await fetch('/api/admin/work-github-release'+(refreshMain?'?refresh=main':''),{
          headers:{Authorization:'Bearer '+token},cache:'no-store',signal,
        })
        const body=await response.json()
        if(!response.ok||!body?.success)throw new Error(body?.error||'GitHub status unavailable')
        if(!isReleaseBoard(body))throw new Error('GitHub returned an incomplete release report. Retry to verify the current checks.')
        if(disposed||signal.aborted)return
        setBoard(body)
        setError('')
        onMainChange(body.main)
      }catch(reason){
        if(disposed||document.hidden)return
        setBoard(null)
        onMainChange(null) // fail closed: cannot authorize a release with stale CI evidence
        setError(signal.aborted?'GitHub status did not respond in time. Retry to verify the current checks.':
          reason instanceof Error?reason.message:'GitHub status unavailable')
      }finally{if(!disposed&&(!signal.aborted||!document.hidden))setLoading(false)}
    },20000)
    return ()=>{disposed=true;stop()}
  },[token,onMainChange,refreshVersion])

  const merge=async(pull:WorkPull)=>{
    if(busy||loading||!board?.promotionConfigured||!canRequestMerge(pull)||
      selectedPr?.number!==pull.number||selectedPr.headSha!==pull.headSha)return
    if(mergePhrase!=='MERGE #'+pull.number){setError('Type MERGE #'+pull.number+' exactly');return}
    if(!window.confirm('Merge PR #'+pull.number+' at '+short(pull.headSha)+' into GitHub main? Production will not deploy until new main checks pass and you separately confirm deployment.'))return
    setBusy(true);setError('')
    try{
      const response=await fetch('/api/admin/work-github-release',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({
          action:'merge_work_pr',number:pull.number,headSha:pull.headSha,
          confirmation:mergePhrase,
        }),
      })
      const body=await response.json()
      if(!response.ok||!body.success)throw new Error(body.error||'Merge refused')
      onMainChange(null)
      setNotice('GitHub accepted PR #'+pull.number+' into main. Await a new successful Production Check before preparing the host release.'+(body.result?.auditRecorded===false?' The WEAVE merge audit update needs reconciliation.':''))
      setMergePhrase('');setSelectedPr(null)
      refresh()
    }catch(reason){setError(reason instanceof Error?reason.message:'GitHub merge refused')}
    finally{setBusy(false)}
  }
  const main=board?.main
  const mainPassed=main?.check.state==='passed'&&main.securityCheck?.state==='passed'
  const current=Boolean(mainPassed&&activeRelease?.toLowerCase()===main?.sha.toLowerCase())
  const process=[
    ['1','Eight Code Workshop','Prepare, review and commit a draft',Boolean(board?.sourceWritingConfigured&&board?.sourceAuditReady)],
    ['2','GitHub review','Review, approve and merge the requested PR',Boolean(board?.pullsAvailable&&board.pulls.length===0)],
    ['3','Main checks','Production and Security checks pass on the exact main SHA',Boolean(mainPassed)],
    ['4',windowsManual?'Windows package':'Independent release worker',windowsManual?'Prepare the verified package for the laptop handoff':'Available to execute an Administrations-approved SHA',windowsManual?windowsPackageReady:workerOnline],
    ['5','Production health','Deployed SHA matches verified main',current],
  ] as const
  return <section className="mt-5 rounded-2xl border border-sky-300/20 bg-[#081825] p-5" data-work-github-oracle-flow="admin">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-[10px] font-black uppercase tracking-[.18em] text-sky-200">Administrations · Work → GitHub → {windowsManual?'Windows laptop':'Production host'}</p>
        <h2 className="mt-2 text-lg font-black text-white">{githubWorkshop?'Repository and pull requests':'Complete deployment movement'}</h2>
        <p className="mt-2 max-w-3xl text-xs leading-6 text-slate-300">
          Review pull requests from Eight’s Code Workshop or GitHub here. A reviewed merge produces a new main commit.
          GitHub checks that exact commit. {githubWorkshop?' Deployment and rollback are handled separately in Release Workshop.':windowsManual?'Administrations prepares a Windows package for the laptop operator.':'Administrations then authorizes the independent host worker to deploy it.'}
          Successful production health, not the GitHub merge, closes the movement.
        </p>
      </div>
      <button type="button" disabled={!token||loading||busy} onClick={refresh}
        className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-black text-sky-100 disabled:opacity-50">
        <RefreshCw className={loading?'h-4 w-4 animate-spin':'h-4 w-4'}/> Refresh GitHub
      </button>
    </div>
    {!githubWorkshop&&<div className="mt-4 grid gap-2 sm:grid-cols-5">
      {process.map(([order,label,detail,ready])=><div key={order} className="rounded-xl border border-white/10 bg-white/[.025] px-3 py-4">
        <div className="flex items-center gap-2"><span className="text-sm font-black text-sky-200">{order}</span>
          {ready?<CheckCircle2 className="h-3.5 w-3.5 text-emerald-300"/>:<span className="text-[10px] text-amber-200">Check</span>}</div>
        <p className="mt-2 text-xs font-bold text-white">{label}</p>
        <p className="mt-1 text-[10px] leading-4 text-slate-400">{detail}</p>
      </div>)}
    </div>}
    {error&&<p role="alert" className="mt-4 rounded-lg border border-rose-300/20 bg-rose-400/5 p-3 text-xs text-rose-200">{error}</p>}
    {Boolean(board?.issues.length)&&<ul role="status" className="mt-4 space-y-1 rounded-lg border border-amber-300/25 p-3 text-xs text-amber-100">
      {board?.issues.map(issue=><li key={issue}>{issue}</li>)}
    </ul>}
    {notice&&<p role="status" className="mt-4 rounded-lg border border-emerald-300/20 p-3 text-xs text-emerald-200">{notice}</p>}
    {loading&&!board?<p className="mt-4 text-sm text-slate-300">Reading GitHub release state…</p>:board&&<>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center gap-2 text-xs font-black text-sky-200"><GitPullRequest className="h-4 w-4"/> Canonical GitHub main</div>
          <p className="mt-3 break-all font-mono text-xs text-white">{main?.sha||'GitHub main unavailable'}</p>
          <p className="mt-2 text-xs text-slate-300">Production Check: <strong>{main?stateLabel(main.check.state):'Unavailable'}</strong></p>
          <p className="mt-2 text-xs text-slate-300">Security Check: <strong>{main?.securityCheck?stateLabel(main.securityCheck.state):'Unavailable'}</strong></p>
          <p className="mt-1 text-[10px] text-slate-400">Main checked {new Date(board.mainCheckedAt).toLocaleString()}.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <a href={board.repositoryUrl+'/commits/main'} target="_blank" rel="noreferrer noopener" className="text-xs text-sky-200 underline">View commits</a>
            {githubWorkshop&&<a href={board.repositoryUrl+'/branches'} target="_blank" rel="noreferrer noopener" className="text-xs text-sky-200 underline">View branches</a>}
            {main?.securityCheck?.runUrl&&<a href={main.securityCheck.runUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-sky-200 underline">Security run</a>}
            {main?.check.runUrl&&<a href={main.check.runUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-sky-200 underline">View CI</a>}
          </div>
        </div>
        {githubWorkshop?<div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-xs font-black text-amber-200">Workshop access</p>
          <p className="mt-3 text-sm text-white">{!board.sourceAuditReady?'Database-owner audit setup needed':board.sourceWritingConfigured?'Source writing configured':'Read-only: repository draft and pull-request credential is not configured'}</p>
          <p className="mt-2 text-xs text-slate-300">GitHub evidence uses a separate repository read credential. Protected merge: {board.promotionConfigured?'Configured, with human approval and passing checks':'Not available; check private credential and audit setup'}</p>
          <Link href="/admin/code-workshop" className="mt-3 inline-block text-xs font-bold text-sky-200 underline">Open Eight’s code and drafts</Link>
        </div>:<div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center gap-2 text-xs font-black text-amber-200"><Server className="h-4 w-4"/> {windowsManual?'Windows release handoff':'Host execution readiness'}</div>
          <p className="mt-3 text-sm font-bold text-white">{windowsManual?'Manual laptop staging':workerOnline?'Host worker connected':'Host worker not reporting'}</p>
          <p className="mt-2 text-xs text-slate-300">
            {mainPassed?current?'The reported live release matches this main SHA.':windowsManual?'Check the Windows package available for this commit.':'This main SHA can be selected below for an explicit deploy request.':'Production and Security checks must pass on the exact main commit before release.'}
          </p>
        </div>}
      </div>
      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white">GitHub changes awaiting review · {board.pulls.length}</h3>
          <p className="text-[10px] text-slate-400">Only open pull requests against main are shown</p>
        </div>
        {!board.pullsAvailable?<a href={board.repositoryUrl+'/pulls'} target="_blank" rel="noreferrer noopener" className="mt-3 inline-block text-xs text-sky-200 underline">View open changes on GitHub</a>:
        board.pulls.length===0?<p className="mt-3 text-xs text-slate-400">No open pull requests. If Work committed directly to main, wait for the main Production Check above.</p>:
          <div className="mt-3 space-y-3">
            {board.pulls.map(pr=><article key={pr.number} className="rounded-xl border border-white/10 bg-black/15 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">#{pr.number} · {pr.title}</p>
                  <p className="mt-2 break-all text-[10px] text-slate-400">{pr.author} · {pr.branch} · {short(pr.headSha)} · {pr.draft?'Draft':'Reviewable'}</p>
                  <p className="mt-2 text-xs text-slate-300">Production: {stateLabel(pr.check.state)} · Security: {stateLabel(pr.securityCheck.state)}</p>
                  {pr.workArea&&<div className="mt-3 border-l border-sky-200/30 pl-3 text-xs leading-5 text-slate-300">
                    <p className="font-semibold text-sky-100">{pr.workArea.label}</p>
                    <p>{pr.workArea.review}</p>
                  </div>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a target="_blank" rel="noreferrer noopener" href={pr.url} className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-2 text-xs text-sky-200">Review code <ArrowUpRight className="h-3.5 w-3.5"/></a>
                  {pr.securityCheck.runUrl&&<a target="_blank" rel="noreferrer noopener" href={pr.securityCheck.runUrl} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200">Security run</a>}
                  {pr.check.runUrl&&<a target="_blank" rel="noreferrer noopener" href={pr.check.runUrl} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200">Checks</a>}
                </div>
              </div>
              {canRequestMerge(pr)&&board.promotionConfigured?
                <div className="mt-3 border-t border-white/10 pt-3">
                  {selectedPr?.number===pr.number&&selectedPr.headSha===pr.headSha?<>
                    <p className="text-xs text-amber-100">After reviewing the exact code and required GitHub approvals, type <strong>MERGE #{pr.number}</strong>. The server checks this exact commit before requesting the merge.</p>
                    <input value={mergePhrase} onChange={e=>setMergePhrase(e.target.value)} autoComplete="off"
                      aria-label={'Confirm merge of PR '+pr.number}
                      className="mt-2 w-full max-w-sm rounded-lg border border-white/20 bg-[#0a1a25] px-3 py-3 text-xs text-white"
                      placeholder={'MERGE #'+pr.number}/>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" disabled={busy||loading||mergePhrase!=='MERGE #'+pr.number}
                        onClick={()=>void merge(pr)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-sky-200 px-3 text-xs font-black text-[#0c1924] disabled:opacity-40"><GitMerge className="h-4 w-4"/> Authorize protected merge</button>
                      <button type="button" onClick={()=>{setSelectedPr(null);setMergePhrase('')}} className="px-3 text-xs text-slate-300">Cancel</button>
                    </div>
                  </>:<button type="button" onClick={()=>{setSelectedPr({number:pr.number,headSha:pr.headSha});setMergePhrase('')}} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-200/30 px-3 text-xs font-bold text-emerald-200"><ShieldCheck className="h-4 w-4"/> Review merge authorization</button>}
                </div>:<p className="mt-3 text-xs leading-5 text-amber-100">{pr.draft?'Work has not marked the pull request ready for review.':(pr.check.state!=='passed'||pr.securityCheck.state!=='passed')?'Successful Production and Security checks are required on this exact pull request commit.':!board.promotionConfigured?'In-app merge is unavailable until WEAVE_GITHUB_PROMOTION_TOKEN is configured on the server. Review and merge in GitHub instead.':'Merge is unavailable.'}</p>}
            </article>)}
          </div>}
      </div>
      {board.promotions?.length>0&&<details className="mt-5 border-t border-white/10 pt-4" data-github-promotion-audit="persistent">
        <summary className="cursor-pointer text-xs font-black text-white">GitHub merge authorization history · {board.promotions.length}</summary>
        <div className="mt-3 space-y-2">
          {board.promotions.map(item=><div key={item.id} className="rounded-lg border border-white/10 bg-black/15 p-3">
            <p className="text-xs font-bold text-slate-100">PR #{item.pr_number} · {item.status}</p>
            <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{item.result_sha||item.head_sha}</p>
            <p className="mt-1 text-[10px] text-slate-500">{new Date(item.created_at).toLocaleString()}</p>
          </div>)}
        </div>
      </details>}
      <p className="mt-4 text-[10px] leading-5 text-slate-500">
        GitHub may still reject a merge for branch protection, missing human reviews, conflicts or token permissions. Production deployment has its own authorization. Pull requests checked {new Date(board.fetchedAt).toLocaleString()}.
      </p>
    </>}
  </section>
}

function canRequestMerge(pull:WorkPull){
  return !pull.draft&&pull.mergeReady&&pull.check.state==='passed'&&pull.securityCheck.state==='passed'
}
