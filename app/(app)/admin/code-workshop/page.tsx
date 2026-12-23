'use client'
import {useCallback,useEffect,useState} from 'react'
import Link from 'next/link'
import {
 ArrowRight,BookOpen,CheckCircle2,Code2,FileCode2,Folder,GitBranch,
 GitMerge,GitPullRequest,RefreshCw,Save,ShieldCheck,TerminalSquare
} from 'lucide-react'
import {useAuth} from '@/lib/auth-provider'
import WeaveFormationComposer from '@/components/admin/weave-formation-composer'
import type {WeaveFormationDraft} from '@/lib/weave-workshop-formation'
import {isWeaveWorkArea,WEAVE_INDUSTRY_PURPOSE,WEAVE_WORK_AREAS} from '@/lib/weave-workshop-purpose'

type Entry={name:string;path:string;type:'file'|'dir';size:number}
type DraftBranch={branch:string;created_at:string;updated_at:string;commits:number;last_file_path:string|null}
type Activity={event:string;branch:string;file_path:string|null;commit_sha:string|null;
 pull_request:number|null;message:string;created_at:string}
type Source={kind:'file'|'directory';branch:string;path?:string;directory?:string;
 sha?:string|null;content?:string;entries?:Entry[];exists?:boolean}
const defaultPath='app/page.tsx'
const reviewChecks=[
 'The change respects each department’s duties, permissions and company position.',
 'Customer information, company money, employment agreements and ledger integrity are protected.',
 'No secret, host command, private key or production bypass is included in the source.',
 'The change requires independent review, passing tests and a separate authorized deployment.',
] as const

export default function CodeWorkshopPage(){
 const {token,user,isInitialized}=useAuth()
 const [branch,setBranch]=useState('main')
 const [file,setFile]=useState(defaultPath)
 const [directory,setDirectory]=useState('app')
 const [source,setSource]=useState('')
 const [baseline,setBaseline]=useState('')
 const [sha,setSha]=useState<string|null>(null)
 const [entries,setEntries]=useState<Entry[]>([])
 const [activity,setActivity]=useState<Activity[]>([])
 const [drafts,setDrafts]=useState<DraftBranch[]>([])
 const [ready,setReady]=useState(false)
 const [loadedSource,setLoadedSource]=useState<{path:string;branch:string}|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [writeConfigured,setWriteConfigured]=useState(false)
 const [output,setOutput]=useState<string[]>([
  'WEAVE / ADMINISTRATIONS / A TIME',
  'Safe source terminal · GitHub draft editing only',
  'Type help for supported commands. No shell commands run on the production host.',
 ])
 const [command,setCommand]=useState('')
 const [commitMessage,setCommitMessage]=useState('')
 const [confirmation,setConfirmation]=useState('')
 const [reviewTitle,setReviewTitle]=useState('')
 const [reviewSummary,setReviewSummary]=useState('')
 const [workArea,setWorkArea]=useState('')
 const [reviewChecksState,setReviewChecksState]=useState<boolean[]>([false,false,false,false])
 const [prUrl,setPrUrl]=useState('')
 const [prNumber,setPrNumber]=useState<number|null>(null)
 const [prHead,setPrHead]=useState('')
 const [eightInstruction,setEightInstruction]=useState('')
 const [eightConsent,setEightConsent]=useState(false)
 const [eightSummary,setEightSummary]=useState('')
 const [eightMerged,setEightMerged]=useState('')
 const [dialogue,setDialogue]=useState<{role:'user'|'eight';content:string}[]>([])
 const [dialogueInput,setDialogueInput]=useState('')
 const [dialogueRevision,setDialogueRevision]=useState<number|null>(null)
 const [sourceSearch,setSourceSearch]=useState('')
 const [batchPathsText,setBatchPathsText]=useState('')
 const [batchInstruction,setBatchInstruction]=useState('')
 const [batch,setBatch]=useState<{branch:string;head:string;reviewProof:string;expiresAt:number;summary:string;files:{path:string;expectedSha:string;before:string;content:string}[]}|null>(null)
 const [batchReviewed,setBatchReviewed]=useState<string[]>([])
 const [sourceMatches,setSourceMatches]=useState<{branch:string;paths:string[];truncated:boolean}|null>(null)
 const [understood,setUnderstood]=useState<{instruction:string;path:string;branch:string;sha:string|null}|null>(null)

 const sourceReady=ready&&loadedSource?.path===file&&loadedSource?.branch===branch
 const batchPending=batch!==null&&batch.branch===branch
 const print=(message:string)=>setOutput(current=>[...current.slice(-55),message])
 const headers=useCallback((json=false)=>({
  Authorization:'Bearer '+token,...(json?{'Content-Type':'application/json'}:{}),
 }),[token])

 const query=useCallback(async(mode:'file'|'directory'|'activity'|'drafts'|'eight_conversation',path?:string,ref?:string)=>{
  if(!token)throw Error('Administrator login is required')
  const qs=new URLSearchParams({mode,branch:ref||branch})
  if(path)qs.set('path',path)
  const res=await fetch('/api/admin/code-workshop?'+qs,{
   headers:headers(),cache:'no-store',
  })
  const body=await res.json().catch(()=>({error:'Code Workshop did not return valid data'}))
  if(!res.ok||!body.success)throw Error(body.error||'Source request unavailable')
  setWriteConfigured(Boolean(body.writingConfigured))
  return body
 },[token,headers,branch])

 const openFile=useCallback(async(path:string,ref?:string)=>{
  setBusy(true);setError('');setReady(false);setLoadedSource(null);setEightSummary('');setUnderstood(null)
  try{
   const result:Source=await query('file',path,ref)
   setFile(path);setSource(result.content||'');setBaseline(result.content||'')
   setSha(result.sha||null);setLoadedSource({path,branch:ref||branch});setReady(true)
   print('READ '+path+' @ '+(ref||branch).split('/').slice(-1)[0]+(result.exists?'':' (new file)'))
  }catch(e){setError(e instanceof Error?e.message:'Unable to read source')}
  finally{setBusy(false)}
 },[query,branch])

 const browse=useCallback(async(path:string,ref?:string)=>{
  setBusy(true);setError('')
  try{
   const result:Source=await query('directory',path,ref)
   setEntries(result.entries||[]);setDirectory(path)
   print('LIST '+path+' · '+(result.entries||[]).length+' entries')
  }catch(e){setError(e instanceof Error?e.message:'Source directory unavailable')}
  finally{setBusy(false)}
 },[query])

 const reloadActivity=useCallback(async()=>{
  const [data,history]=await Promise.all([query('activity'),query('drafts')])
  setActivity(data.entries||[])
  setDrafts(history.drafts||[])
 },[query])

 const reloadConversation=useCallback(async()=>{
  const data=await query('eight_conversation')
  setDialogue(data.turns||[]);setDialogueRevision(data.revision);setUnderstood(null)
 },[query])

 useEffect(()=>{
  setDialogue([]);setDialogueRevision(null);setUnderstood(null);setEightConsent(false);setSourceMatches(null);setDialogueInput('');setBatch(null);setBatchReviewed([]);setBatchPathsText('');setBatchInstruction('')
  if(!isInitialized||!token||user?.role!=='admin')return
  void (async()=>{
   try{
    await Promise.all([openFile(defaultPath,'main'),browse('app','main'),reloadActivity(),reloadConversation()])
   }catch{}
  })()
 // Initial load is deliberate; branch change is handled explicitly.
 },[isInitialized,token,user?.role])

 const post=async(action:string,extras:Record<string,unknown>)=>{
  if(!token)throw Error('Administrator login required')
  const response=await fetch('/api/admin/code-workshop',{
   method:'POST',headers:headers(true),body:JSON.stringify({action,...extras}),
  })
  const body=await response.json().catch(()=>({error:'Invalid Code Workshop response'}))
  if(!response.ok||!body.success)throw Error(body.error||'Code Workshop action was not accepted')
  return body.result
 }
 async function createDraft(){
  if(confirmation!=='CREATE DRAFT'||source!==baseline||batchPending)return
  setBusy(true);setError('')
  try{
   const data=await post('create_branch',{confirmation})
   setBranch(data.branch);setPrNumber(null);setPrUrl('');setReviewChecksState([false,false,false,false])
   setWorkArea('')
   setConfirmation('');setCommitMessage('')
   print('DRAFT '+data.branch+' from '+data.baseSha.slice(0,12)+' · main unchanged')
   await openFile(file,data.branch)
   await browse(directory,data.branch)
   await reloadActivity()
  }catch(e){setError(e instanceof Error?e.message:'Cannot create draft')}
  finally{setBusy(false)}
 }
 async function save(){
  if(branch==='main'||confirmation!=='SAVE DRAFT'||!sourceReady||batchPending)return
  setBusy(true);setError('')
  try{
   const data=await post('save_file',{
    branch,path:file,content:source,expectedSha:sha,message:commitMessage,confirmation,
   })
   setSha(data.sha);setBaseline(source);setConfirmation('');setCommitMessage('')
   setPrHead('');setPrNumber(null);setPrUrl('');setEightMerged('');setReviewChecksState([false,false,false,false])
   print('SAVED '+file+' · commit '+data.commit.slice(0,12)+' on draft only')
   await reloadActivity()
  }catch(e){setError(e instanceof Error?e.message:'Cannot commit source')}
  finally{setBusy(false)}
 }
 async function openReview(){
  if(branch==='main'||confirmation!=='OPEN REVIEW'||source!==baseline||batchPending)return
  setBusy(true);setError('')
  try{
   const data=await post('open_review',{
    branch,title:reviewTitle,summary:reviewSummary,workArea,
    confirmation,attestations:reviewChecksState,
   })
   setPrNumber(data.number);setPrUrl(data.url);setPrHead(data.headSha||'');setEightMerged('');setConfirmation('')
   print('PR #'+data.number+' opened. GitHub review and Production Check are required.')
   await reloadActivity()
  }catch(e){setError(e instanceof Error?e.message:'Cannot open review')}
  finally{setBusy(false)}
 }
 async function speakWithEight(){
  const message=dialogueInput.trim()
  if(busy||!sourceReady||source!==baseline||!eightConsent||!message||dialogueRevision===null)return
  setBusy(true);setError('');setUnderstood(null)
  try{
   const result=await post('eight_discuss',{branch,path:file,expectedSha:sha,message,revision:dialogueRevision,allowProvider:true})
   if(result.path!==file||result.branch!==branch||result.sha!==sha)throw Error('Eight returned a different source context; read the file again')
   setDialogue(result.turns);setDialogueRevision(result.revision)
   setDialogueInput('')
   if(typeof result.instruction==='string')setUnderstood({instruction:result.instruction,path:file,branch,sha})
  }catch(e){setError(e instanceof Error?e.message:'Eight conversation unavailable')}
  finally{setBusy(false)}
 }
 async function newEightConversation(){
  if(busy||dialogueRevision===null)return
  if(!window.confirm('Clear your saved Eight workshop conversation on all devices?'))return
  setBusy(true);setError('')
  try{
   const result=await post('eight_clear',{revision:dialogueRevision,confirmation:'NEW CONVERSATION'})
   setDialogue(result.turns);setDialogueRevision(result.revision);setUnderstood(null);setDialogueInput('')
  }catch(e){setError(e instanceof Error?e.message:'Unable to clear conversation')}
  finally{setBusy(false)}
 }
 async function findEightSource(){
  const topic=sourceSearch.trim()||dialogueInput.trim()
  if(busy||source!==baseline||topic.length<2)return
  setBusy(true);setError('');setSourceMatches(null)
  try{setSourceMatches(await post('eight_discover',{branch,query:topic}))}
  catch(e){setError(e instanceof Error?e.message:'Source discovery unavailable')}
  finally{setBusy(false)}
 }
 async function prepareBatch(){
  if(busy||branch==='main'||source!==baseline||!eightConsent||batchPending)return
  const paths=batchPathsText.split('\n').map(p=>p.trim()).filter(Boolean)
  if(paths.length<2||paths.length>4||new Set(paths).size!==paths.length||batchInstruction.trim().length<12)return
  setBusy(true);setError('');setBatchReviewed([])
  try{
   const data=await post('eight_batch_propose',{branch,paths,instruction:batchInstruction,allowProvider:true})
   setBatch(data);setConfirmation('');setCommitMessage('Eight: '+batchInstruction.trim().replace(/\s+/g,' ').slice(0,130))
   print('EIGHT BATCH · '+data.files.length+' files · review every file before SAVE BATCH')
  }catch(e){setError(e instanceof Error?e.message:'Coordinated proposal unavailable')}
  finally{setBusy(false)}
 }
 async function saveBatch(){
  if(busy||!batch||!batchPending||source!==baseline||confirmation!=='SAVE BATCH'||batch.files.some(f=>!batchReviewed.includes(f.path)))return
  setBusy(true);setError('')
  try{
   const data=await post('eight_batch_save',{branch,head:batch.head,files:batch.files.map(({path,expectedSha,content})=>({path,expectedSha,content})),reviewProof:batch.reviewProof,reviewedPaths:batchReviewed,message:commitMessage,confirmation})
   setBatch(null);setBatchReviewed([]);setConfirmation('');setCommitMessage('');setUnderstood(null)
   setPrNumber(null);setPrHead('');setPrUrl('');setEightMerged('');setReviewChecksState([false,false,false,false])
   print('SAVED BATCH · '+data.commit+' · '+data.paths.length+' files in one draft commit')
   await openFile(file,branch);await reloadActivity()
  }catch(e){setError(e instanceof Error?e.message:'Unable to save coordinated proposal')}
  finally{setBusy(false)}
 }
 async function askEightToCode(instruction=eightInstruction){
  if(busy||batchPending||!writeConfigured||!sourceReady||source!==baseline||!eightConsent||instruction.trim().length<12)return
  if(branch==='main'&&confirmation!=='CREATE DRAFT')return
  setBusy(true);setError('');setEightSummary('')
  let targetBranch=branch
  let targetSha=sha
  try{
   if(branch==='main'){
    const draft=await post('create_branch',{confirmation})
    targetBranch=draft.branch
    setBranch(targetBranch);setConfirmation('');setReady(false);setLoadedSource(null)
    setPrHead('');setPrNumber(null);setPrUrl('');setEightMerged('');setReviewChecksState([false,false,false,false])
    print('EIGHT DRAFT '+targetBranch+' · main unchanged')
    const selected:Source=await query('file',file,targetBranch)
    targetSha=selected.sha||null
    setSource(selected.content||'');setBaseline(selected.content||'');setSha(targetSha)
    setLoadedSource({path:file,branch:targetBranch});setReady(true)
    if(targetSha!==sha)throw Error('Main changed before the draft was created. Review the loaded draft source and ask Eight again.')
   }
   const data=await post('eight_propose',{branch:targetBranch,path:file,expectedSha:targetSha,instruction,allowProvider:true})
   setSource(data.content);setEightSummary(data.summary+' · '+data.notice);setCommitMessage('Eight: '+instruction.trim().replace(/\s+/g,' ').slice(0,130));setConfirmation('');setReviewChecksState([false,false,false,false]);setPrHead('');setPrNumber(null);setPrUrl('');setEightMerged('')
   setUnderstood(null)
   print('EIGHT PROPOSAL · '+file+' · review before SAVE DRAFT')
  }catch(e){setError(e instanceof Error?e.message:'Eight proposal unavailable')}
  finally{setBusy(false);void reloadActivity().catch(()=>{})}
 }
 async function mergeWithEight(){
  if(!prNumber||!prHead||source!==baseline||batchPending||confirmation!=='MERGE #'+prNumber)return
  setBusy(true);setError('')
  try{
   const data=await post('eight_merge_review',{branch,number:prNumber,headSha:prHead,confirmation})
   setEightMerged(data.mergedSha);setConfirmation('');print('MERGED #'+prNumber+' · '+data.mergedSha+' · separate main Production Check required')
  }catch(e){setError(e instanceof Error?e.message:'Eight merge refused')}
  finally{setBusy(false)}
 }
 async function resumeDraft(target:string,lastFile:string|null){
  if(source!==baseline||batchPending)throw Error('Save or discard your current source edits and coordinated proposal before changing branches.')
  if(branch===target)return
  setBranch(target);setConfirmation('');setPrUrl('');setPrNumber(null);setPrHead('');setEightMerged('');setReviewChecksState([false,false,false,false])
  await Promise.all([openFile(lastFile||file,target),browse(directory,target)])
  print('RESUMED '+target+' · source history belongs to this administrator')
 }

 async function loadFormation(draft:WeaveFormationDraft){
  if(branch==='main'||!writeConfigured)throw Error('Create a writable private GitHub draft first.')
  if(source!==baseline||batchPending)throw Error('Save or discard your current source changes before opening a formation.')
  const result:Source=await query('file',draft.path,branch)
  if(result.exists)throw Error('This workshop file already exists. Choose another formation name to protect existing work.')
  setFile(draft.path)
  setSource(draft.content)
  setBaseline('')
  setSha(null)
  setLoadedSource({path:draft.path,branch});setReady(true)
  setCommitMessage('Create '+draft.title+' '+draft.kind+' prototype')
  setConfirmation('')
  print('FORM '+draft.kind+' · '+draft.path+' · review generated TSX before saving')
 }

 async function runCommand(){
  const input=command.trim()
  if(!input||busy)return
  if(input.startsWith('open ')&&source!==baseline){setError('Save your current source changes before opening another file.');return}
  setCommand('')
  print('> '+input.slice(0,200))
  if(input==='help'){
   print('COMMANDS: help · status · ls [directory] · open <file path> · clear')
   print('To write: CREATE DRAFT → edit source → SAVE DRAFT → OPEN REVIEW → Release Workshop')
  }else if(input==='status'){
   print('Repository: ecezzstarr/system-bridge-frontend · '+branch)
   print('File: '+file+' · '+(source===baseline?'no unsaved edits':'unsaved edits')+
    ' · GitHub writing: '+(writeConfigured?'configured':'not configured'))
  }else if(input==='clear')setOutput([])
  else if(input==='ls'||input.startsWith('ls '))await browse(input.slice(3).trim()||directory)
  else if(input.startsWith('open ')&&input.slice(5).trim())await openFile(input.slice(5).trim())
  else print('Blocked: only source navigation commands are supported. Production shell and secrets are never available.')
 }

 if(!isInitialized)return <main className="p-6">Opening Administrations…</main>
 if(user?.role!=='admin')return <main className="p-6">Administrations access required.</main>
 const modified=source!==baseline
 const understoodReady=understood!==null&&understood.path===file&&understood.branch===branch&&understood.sha===sha&&sourceReady&&!modified
 return <main className="min-h-dvh bg-[#071625] px-3 py-7 text-slate-100 sm:px-6" data-admin-code-workshop="guarded" data-code-workshop-no-shell="true">
  <div className="mx-auto max-w-7xl space-y-6">
   <nav className="flex flex-wrap items-center gap-4 text-xs font-semibold text-sky-200">
    <Link href="/admin/control-center" className="underline">Administrations Control Center</Link>
    <Link href="/admin/github-workshop" className="underline">GitHub Workshop · Review and check</Link>
    <Link href="/admin/release-workshop" className="underline">Release Workshop</Link>
    <Link href="/admin/sovereign-server" className="underline">Computer Workshop · Rehearse approved local source</Link>
    <Link href="/admin/native-foundry" className="underline">WEAVE Native Formation · Publish without rebuild</Link>
    <Link href="/admin/deployment-records" className="underline">Sovereign + Flame release records</Link>
    <Link href="/policies" className="underline">Company operating policies</Link>
   </nav>
   <header className="rounded-3xl border border-sky-300/25 bg-[radial-gradient(circle_at_78%_0%,rgba(101,194,248,.18),transparent_45%),linear-gradient(116deg,#092a4b,#0b1e31)] p-6 sm:p-9">
    <div className="flex items-center gap-3 text-sky-200"><TerminalSquare size={23}/>
     <span className="text-xs font-bold uppercase tracking-[.19em]">Weave of Presence · Administrations · A Time</span>
    </div>
    <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Eight · Company Code Workshop</h1>
    <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-200">Eight is the principal development Flame of A Time. Give Eight a platform coding instruction against the selected source, create a draft, inspect and save its proposal, then open an independent review and merge the exact verified PR. Administrations retains authorization; deployment remains separate.</p>
    <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
     {['Eight · principal development Flame','GitHub source drafts','Review & CI before main','Separate production release','Audited Administrations actions'].map(x=>
      <span key={x} className="rounded-full border border-sky-200/25 bg-sky-300/[.08] px-3 py-2 text-sky-100">{x}</span>)}
    </div>
   </header>

   {error&&<section role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/[.07] px-4 py-3 text-sm text-rose-100">
    {error}
    {error.includes('Unauthorized')&&<p className="mt-2 text-xs">Source control requires a designated Administrations operator. Configure WEAVE_WORKSHOP_ADMIN_IDS privately; ordinary admin membership alone cannot edit or merge company code.</p>}
   </section>}

   <section className="rounded-3xl border border-amber-200/35 bg-[linear-gradient(115deg,#1e3547,#101f32)] p-5 sm:p-7" data-admin-native-workshop-entrance="no-server-rebuild">
    <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-200">WEAVE Methods · Native Creation</p>
    <h2 className="mt-3 text-2xl font-bold text-white">Publish departments, pages and working systems inside WEAVE</h2>
    <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-200">Create responsive pages, real 3D glass worlds and recordable operational systems without GitHub source commits. Select a department, build with installed capabilities, preview, save, publish and restore versions. The app reads the new version from the database; Oracle does not rebuild for each publication.</p>
    <Link href="/admin/sovereign-server" className="mt-5 mr-3 inline-flex min-h-12 items-center rounded-xl border border-cyan-200/35 px-5 py-3 text-sm font-bold text-cyan-100">Weave-owned server readiness</Link>
    <Link href="/admin/native-foundry" className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-[#f2dfbc] px-5 py-3 text-sm font-bold text-[#142739]">Open native visual workshop</Link>
    <p className="mt-3 text-xs text-slate-400">For capabilities not yet installed, use the protected Source Workshop below. Core engine changes still require independently verified code releases.</p>
   </section>
   <WeaveFormationComposer draftReady={branch!=='main'&&writeConfigured&&!busy} onUse={loadFormation}/>
   <div className="grid gap-5 lg:grid-cols-[minmax(230px,.72fr)_minmax(0,2fr)]">
    <aside className="space-y-5">
     <section className="rounded-2xl border border-cyan-200/20 bg-white/[.025] p-4">
      <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Continue your drafts</p>
      <p className="mt-2 text-xs leading-5 text-slate-400">Your GitHub drafts remain available after logout and across devices. Select one to keep coding from its saved files.</p>
      {drafts.length===0?<p className="mt-3 text-xs text-slate-400">No saved draft branches yet.</p>
       :<div className="mt-3 max-h-52 space-y-2 overflow-auto">{drafts.map(draft=>
        <button key={draft.branch} type="button" disabled={busy||source!==baseline} onClick={()=>void resumeDraft(draft.branch,draft.last_file_path).catch(e=>setError(e.message))}
         className={'w-full rounded-xl border p-3 text-left text-xs disabled:opacity-40 '+(draft.branch===branch?'border-cyan-300/60 bg-cyan-300/[.09]':'border-white/15 hover:border-cyan-300/40')}>
         <span className="block break-all font-mono text-slate-200">{draft.branch.split('/').slice(-1)[0]}</span>
         <span className="mt-1 block text-slate-400">{draft.commits} source commits · {new Date(draft.updated_at).toLocaleDateString()}{draft.last_file_path&&<span className="mt-1 block break-all text-cyan-100/70">{draft.last_file_path}</span>}</span>
        </button>)}</div>}
      <button type="button" disabled={busy} onClick={()=>void reloadActivity().catch(e=>setError(e.message))}
       className="mt-3 text-xs font-semibold text-cyan-200 underline disabled:opacity-40">Refresh my drafts</button>
     </section>
     <section className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-200"><Folder size={15}/> Repository files</p>
      <div className="mt-4 flex flex-wrap gap-2">{['app','components','lib','tests','docs','public'].map(root=>
       <button key={root} type="button" disabled={busy} onClick={()=>void browse(root)} className="rounded-lg border border-sky-200/20 px-3 py-2 text-xs text-slate-200 disabled:opacity-40">{root}</button>)}</div>
      <label className="mt-4 block text-xs text-slate-300">Source directory
       <input value={directory} onChange={e=>setDirectory(e.target.value)} className="mt-2 w-full rounded-lg border border-white/20 bg-[#081929] p-3 font-mono text-xs"/>
      </label>
      <button onClick={()=>void browse(directory)} disabled={busy} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-sky-300/30 px-3 py-2 text-xs font-semibold text-sky-200 disabled:opacity-40"><RefreshCw size={14}/>Browse directory</button>
      <div className="mt-4 max-h-[290px] space-y-1 overflow-auto">
       {entries.map(entry=><button type="button" key={entry.path} onClick={()=>void (entry.type==='dir'?browse(entry.path):openFile(entry.path))}
        disabled={busy||(entry.type==='file'&&modified)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-200 hover:bg-white/[.07] disabled:opacity-40">
        {entry.type==='dir'?<Folder size={15} className="shrink-0 text-sky-300"/>:<FileCode2 size={15} className="shrink-0 text-slate-400"/>}
        <span className="min-w-0 break-all">{entry.name}</span></button>)}
      </div>
     </section>
     <section className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-200"><ShieldCheck size={15}/> Source boundaries</p>
      <p className="mt-3 text-xs leading-6 text-slate-300">Only designated Administrators may write code. Authentication, wallet, payment, release, security and workshop-authority files require an independent engineering process. No host shell, arbitrary commands, direct main edits or secret files are exposed.</p>
      <p className="mt-3 text-xs text-slate-400">Source credential: <strong className={writeConfigured?'text-emerald-200':'text-amber-200'}>{writeConfigured?'Configured':'Not configured'}</strong></p>
     </section>
    </aside>

    <div className="min-w-0 space-y-5">
     <section className="rounded-2xl border border-sky-300/20 bg-[#081d32] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
       <p className="flex items-center gap-2 text-sm font-bold"><Code2 size={17} className="text-sky-200"/> Source editor</p>
       <span className="rounded-full border border-white/10 px-3 py-1.5 font-mono text-[10px] text-sky-200">
        {branch==='main'?'MAIN · READ ONLY':'DRAFT · EDITABLE'}</span>
      </div>
      <p className="mt-3 break-all text-xs text-slate-400">{branch}</p>
      <label className="mt-4 block text-xs text-slate-300">Repository file path
       <input value={file} disabled={busy||modified} onChange={e=>{setFile(e.target.value);setReady(false);setLoadedSource(null);setEightSummary('');setUnderstood(null)}} spellCheck={false}
        className="mt-2 w-full rounded-xl border border-sky-300/20 bg-[#061524] p-3 font-mono text-sm text-white"/>
      </label>
      <button onClick={()=>void openFile(file)} disabled={busy||modified} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-sky-300/25 px-3 py-2 text-xs font-bold text-sky-100 disabled:opacity-40"><RefreshCw size={14}/>Read source</button>
      <div className="mt-4 space-y-2 rounded-xl border border-amber-300/25 p-3" data-eight-code-workshop="proposal">
       <h3 className="text-sm font-bold text-amber-200">Eight · Principal development Flame</h3>
       <p className="text-xs text-slate-300">Eight leads platform coding. Read a source file, enter the instruction and approve provider access. From main, authorize CREATE DRAFT below to begin a new isolated task; existing drafts can be continued directly. Eight prepares the exact source proposal for review, not an automatic merge or deployment.</p>
       <div className="space-y-3 rounded-xl border border-amber-200/15 bg-[#061524] p-3" data-eight-workshop-conversation="live">
        <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold text-amber-100">Speak with Eight</h4><button type="button" disabled={busy} onClick={()=>void newEightConversation()} className="text-xs text-slate-400 underline">New conversation</button></div>
        <p className="text-xs leading-5 text-slate-400">Describe the outcome in ordinary language. Eight reads the selected source, discusses what you mean and forms a coding instruction when the work is understood. Your recent workshop conversation is saved to your Administrations account and restored across devices. Only the latest eight turns are shared with the configured model when you authorize it.</p>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
         <span>{dialogueRevision===null?'Saved conversation not loaded':'Conversation restored · '+dialogue.length+' recent messages'}</span>
         <button type="button" disabled={busy} onClick={()=>void reloadConversation().catch(e=>setError(e.message))} className="underline">Refresh conversation</button>
        </div>
        <div className="space-y-2 rounded-lg border border-sky-300/20 p-3">
         <label className="block text-xs font-semibold text-sky-100">Find source for the movement</label>
         <div className="flex gap-2"><input value={sourceSearch} maxLength={3000} onChange={e=>setSourceSearch(e.target.value)} placeholder="e.g. File Folder construction" aria-label="Source search" className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#081929] p-2 text-xs"/><button type="button" disabled={busy||modified||(sourceSearch.trim()||dialogueInput.trim()).length<2} onClick={()=>void findEightSource()} className="rounded-lg border border-sky-300/30 px-3 text-xs text-sky-100 disabled:opacity-40">Find files</button></div>
         {sourceMatches?.branch===branch&&<div className="space-y-1">{sourceMatches.paths.length===0?<p className="text-xs text-slate-400">No matching permitted source paths. Try a more specific term.</p>:sourceMatches.paths.map(path=><button key={path} type="button" disabled={busy||modified} onClick={()=>void openFile(path)} className="block w-full break-all rounded p-2 text-left font-mono text-xs text-sky-200 hover:bg-white/5">{path}</button>)}{sourceMatches.truncated&&<p className="text-xs text-amber-200">GitHub returned a partial source index.</p>}</div>}
        </div>
        <div role="log" aria-live="polite" className="max-h-80 space-y-3 overflow-y-auto">
         {dialogue.map((turn,i)=><div key={i} className={'rounded-lg p-3 text-xs leading-6 whitespace-pre-wrap break-words '+(turn.role==='eight'?'bg-amber-200/[.08] text-amber-50':'bg-sky-300/[.08] text-slate-100')}><p className="mb-1 font-bold">{turn.role==='eight'?'Eight':'Administrations'}</p>{turn.content}</div>)}
        </div>
        <form className="space-y-2" onSubmit={e=>{e.preventDefault();void speakWithEight()}}>
         <textarea aria-label="Message to Eight" rows={3} maxLength={3000} value={dialogueInput} onChange={e=>setDialogueInput(e.target.value)} placeholder="Eight, I want this part of the company to work differently…" className="w-full rounded-lg border border-white/15 bg-[#081929] p-3 text-sm"/>
         <button type="submit" disabled={busy||!sourceReady||modified||!eightConsent||dialogueRevision===null||!dialogueInput.trim()} className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Send to Eight</button>
        </form>
        {understoodReady&&understood&&<div className="space-y-2 rounded-lg border border-emerald-300/25 p-3">
         <p className="text-xs font-bold text-emerald-200">Eight's understood task · review before authorizing</p>
         <p className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-200">{understood.instruction}</p>
         {branch==='main'&&<p className="text-xs text-slate-400">Type CREATE DRAFT in the confirmation field below to authorize an isolated branch.</p>}
         <button type="button" disabled={busy||batchPending||!writeConfigured||!eightConsent||Boolean(dialogueInput.trim())||(branch==='main'&&confirmation!=='CREATE DRAFT')} onClick={()=>void askEightToCode(understood.instruction)} className="rounded-lg border border-emerald-300/35 px-3 py-2 text-xs font-bold text-emerald-100 disabled:opacity-40">Prepare understood change</button>
        </div>}
       </div>
       <section className="space-y-3 rounded-xl border border-sky-300/25 p-3" data-eight-coordinated-development="live">
        <h4 className="text-sm font-bold text-sky-100">Coordinated system development</h4>
        <p className="text-xs leading-5 text-slate-300">Select two to four existing permitted text files on one draft. Eight reads them together and prepares a coordinated patch. Review each file before saving one atomic commit. Combined source and proposal limits: 48 KiB each.</p>
        {branch==='main'&&<p className="text-xs text-amber-200">Create a draft using CREATE DRAFT below before preparing a batch.</p>}
        <label className="block text-xs">Source paths (one per line)
         <textarea rows={4} maxLength={900} disabled={busy||batchPending} value={batchPathsText} onChange={e=>setBatchPathsText(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#061524] p-2 font-mono text-xs"/>
        </label>
        <button type="button" disabled={busy||batchPending||!sourceReady} onClick={()=>setBatchPathsText(old=>[...new Set([...old.split('\n').map(p=>p.trim()).filter(Boolean),file])].slice(0,4).join('\n'))} className="text-xs text-sky-200 underline">Add selected file</button>
        <label className="block text-xs">Intended system behavior
         <textarea rows={3} maxLength={3000} disabled={busy||batchPending} value={batchInstruction} onChange={e=>setBatchInstruction(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#061524] p-2 text-sm"/>
        </label>
        {understoodReady&&understood&&<button type="button" disabled={busy||batchPending} onClick={()=>setBatchInstruction(understood.instruction)} className="text-xs text-sky-200 underline">Use Eight's understood instruction</button>}
        <button type="button" disabled={busy||modified||branch==='main'||!eightConsent||batchPending||batchInstruction.trim().length<12||batchPathsText.split('\n').filter(p=>p.trim()).length<2} onClick={()=>void prepareBatch()} className="rounded-lg bg-sky-200 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Prepare coordinated changes</button>
        {batchPending&&batch&&<div className="space-y-3">
         <p className="whitespace-pre-wrap break-words text-xs text-sky-100">{batch.summary}</p>
         <p className="break-all font-mono text-[10px] text-slate-400">Exact draft head: {batch.head}</p>
         {batch.files.map(f=><details key={f.path} className="rounded-lg border border-white/15 p-2">
          <summary className="cursor-pointer break-all font-mono text-xs text-slate-200">{f.path}</summary>
          <label className="mt-2 block text-xs text-slate-400">Original source<textarea readOnly rows={8} value={f.before} className="mt-1 w-full rounded bg-[#040f1c] p-2 font-mono text-xs"/></label>
          <label className="mt-2 block text-xs text-slate-400">Proposed source<textarea readOnly rows={8} value={f.content} className="mt-1 w-full rounded bg-[#040f1c] p-2 font-mono text-xs"/></label>
          <label className="mt-2 flex gap-2 text-xs"><input type="checkbox" disabled={busy} checked={batchReviewed.includes(f.path)} onChange={e=>setBatchReviewed(old=>e.target.checked?[...old,f.path]:old.filter(p=>p!==f.path))}/>I reviewed this change</label>
         </details>)}
         <p className="text-xs text-amber-100">Review every file, enter a commit reason and type SAVE BATCH in the confirmation field below. This proposal expires at {new Date(batch.expiresAt).toLocaleTimeString()}. No tests have run.</p>
         <div className="flex flex-wrap gap-3"><button type="button" disabled={busy||modified||!writeConfigured||confirmation!=='SAVE BATCH'||commitMessage.trim().length<12||batch.files.some(f=>!batchReviewed.includes(f.path))} onClick={()=>void saveBatch()} className="rounded-lg border border-emerald-300/35 px-3 py-2 text-xs font-bold text-emerald-100 disabled:opacity-40">Save reviewed batch</button><button type="button" disabled={busy} onClick={()=>{setBatch(null);setBatchReviewed([]);setConfirmation('')}} className="text-xs text-slate-400 underline">Discard proposal</button></div>
        </div>}
       </section>
       <details className="space-y-2"><summary className="cursor-pointer text-xs font-semibold text-slate-300">Direct coding instruction (optional)</summary>
       <textarea value={eightInstruction} onChange={e=>setEightInstruction(e.target.value)} rows={3} maxLength={3000} placeholder="Describe the work Eight should carry out in this file…" className="w-full rounded-lg border border-white/15 bg-[#061524] p-3 text-sm"/>

       <button type="button" onClick={()=>void askEightToCode()} disabled={busy||batchPending||!writeConfigured||!sourceReady||modified||!eightConsent||eightInstruction.trim().length<12||(branch==='main'&&confirmation!=='CREATE DRAFT')} className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">{branch==='main'?'Start Eight coding task':'Ask Eight to code'}</button>
       </details>
       <label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={eightConsent} disabled={busy} onChange={e=>{setEightConsent(e.target.checked);setUnderstood(null)}}/>Allow Eight's configured model provider to process the selected source, instruction and recent workshop conversation. Do not include confidential data or credentials.</label>
       {eightSummary&&<p className="whitespace-pre-wrap text-xs text-amber-100">{eightSummary}</p>}
      </div>
      <textarea value={source} onChange={e=>setSource(e.target.value)} disabled={branch==='main'||busy||batchPending||!sourceReady}
       spellCheck={false} aria-label="GitHub source code editor" rows={21}
       className="mt-4 block min-h-[470px] w-full resize-y rounded-xl border border-sky-300/20 bg-[#040f1c] p-4 font-mono text-[12px] leading-6 text-sky-50 outline-none focus:border-sky-300/60 disabled:opacity-75"/>
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-slate-400">
       <span>{source.split('\n').length} lines · {new TextEncoder().encode(source).length.toLocaleString()} bytes</span>
       <span>{modified?'Unsaved draft changes':'Source matches last read/commit'}</span>
      </div>
     </section>

     <section className="rounded-2xl border border-white/10 bg-[#06111d] p-4" data-workshop-command-palette="allowlisted">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-200"><TerminalSquare size={16}/> Code terminal · safe commands</div>
      <div role="log" aria-live="polite" className="mt-3 max-h-[215px] min-h-[145px] space-y-1 overflow-y-auto rounded-lg border border-white/[.08] bg-black/30 p-3 font-mono text-[11px] leading-5 text-sky-100">
       {output.map((line,index)=><p key={index} className="whitespace-pre-wrap break-all">{line}</p>)}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={e=>{e.preventDefault();void runCommand()}}>
       <span className="self-center font-mono text-sky-300">&gt;</span>
       <input value={command} onChange={e=>setCommand(e.target.value)} spellCheck={false}
        placeholder="help · ls app · open components/example.tsx · status"
        className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#091b2d] p-3 font-mono text-xs"/>
       <button type="submit" className="rounded-lg border border-sky-300/25 px-4 text-xs font-bold text-sky-100">Run</button>
      </form>
      <p className="mt-2 text-[11px] text-slate-400">This is a repository command interface, not Linux, SSH or a production shell.</p>
     </section>

     <section className="space-y-4 rounded-2xl border border-sky-300/20 bg-[#0a2135] p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><GitBranch className="text-sky-200"/> Source → Draft → Review</h2>
      <p className="text-xs leading-6 text-slate-300">Create an isolated branch from canonical main. Save reviewed files with a clear commit reason. Open a pull request only after checking company safeguards; the separate GitHub merge workshop then enforces CI and review.</p>
      <label className="block text-xs">Commit reason
       <input value={commitMessage} onChange={e=>setCommitMessage(e.target.value)}
        placeholder="Explain the change and its expected behavior"
        className="mt-2 w-full rounded-lg border border-white/20 bg-[#071625] p-3 text-sm"/>
      </label>
      <label className="block text-xs">Confirmation phrase for the next action
       <input value={confirmation} onChange={e=>setConfirmation(e.target.value)}
        placeholder={branch==='main'?'CREATE DRAFT':'SAVE DRAFT or OPEN REVIEW'}
        className="mt-2 w-full rounded-lg border border-white/20 bg-[#071625] p-3 font-mono text-sm"/>
      </label>
      <div className="flex flex-wrap gap-2">
       <button type="button" onClick={()=>void createDraft()} disabled={busy||modified||batchPending||confirmation!=='CREATE DRAFT'||!writeConfigured}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-200 px-4 text-sm font-bold text-[#102c45] disabled:opacity-35">
        <GitBranch size={16}/>Create draft</button>
       <button type="button" onClick={()=>void save()} disabled={busy||branch==='main'||batchPending||!writeConfigured||!sourceReady||!modified||confirmation!=='SAVE DRAFT'||commitMessage.trim().length<12}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-300/35 px-4 text-sm font-bold text-sky-100 disabled:opacity-35">
        <Save size={16}/>Save draft commit</button>
      </div>
      <div className="border-t border-white/10 pt-4">
       <h3 className="flex items-center gap-2 font-bold"><GitPullRequest size={17}/>Open independent code review</h3>
       <p className="mt-2 text-xs leading-6 text-slate-300">{WEAVE_INDUSTRY_PURPOSE}</p>
       <label className="mt-4 block text-xs">Review title
        <input value={reviewTitle} onChange={e=>setReviewTitle(e.target.value)}
         className="mt-2 w-full rounded-lg border border-white/20 bg-[#071625] p-3 text-sm"/>
       </label>
       <label className="mt-3 block text-xs">Weave work affected
        <select value={workArea} onChange={e=>setWorkArea(e.target.value)}
         className="mt-2 w-full rounded-lg border border-white/20 bg-[#071625] p-3 text-sm">
         <option value="">Choose the main area, if applicable</option>
         {Object.entries(WEAVE_WORK_AREAS).map(([key,area])=><option key={key} value={key}>{area.label}</option>)}
        </select>
       </label>
       {isWeaveWorkArea(workArea)&&<p className="mt-2 text-xs leading-6 text-sky-100">{WEAVE_WORK_AREAS[workArea].review}</p>}
       <label className="mt-3 block text-xs">Who participates, what changes, and how you tested it
        <textarea value={reviewSummary} onChange={e=>setReviewSummary(e.target.value)} rows={4}
         className="mt-2 w-full rounded-lg border border-white/20 bg-[#071625] p-3 text-sm"/>
       </label>
       <div className="mt-4 space-y-3">
        {reviewChecks.map((label,index)=><label key={label} className="flex items-start gap-3 text-xs leading-5 text-slate-200">
         <input type="checkbox" checked={reviewChecksState[index]} onChange={e=>setReviewChecksState(current=>current.map((x,i)=>i===index?e.target.checked:x))}
          className="mt-1 h-4 w-4 accent-sky-300"/>{label}</label>)}
       </div>
       <button type="button" onClick={()=>void openReview()}
        disabled={busy||branch==='main'||batchPending||!writeConfigured||modified||confirmation!=='OPEN REVIEW'||reviewTitle.trim().length<12||reviewSummary.trim().length<60||reviewChecksState.some(v=>!v)}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-200 px-4 text-sm font-bold text-[#102c45] disabled:opacity-35">
        <GitPullRequest size={16}/>Create GitHub review PR</button>
       {prUrl&&<p className="mt-3 text-xs text-emerald-200">PR #{prNumber} created: <a href={prUrl} target="_blank" rel="noreferrer" className="underline">Review exact changes in GitHub</a></p>}
       {prNumber&&prHead&&!eightMerged&&<div className="mt-4 rounded-xl border border-amber-300/25 p-3"><p className="text-xs text-slate-300">Eight can merge this exact reviewed PR after GitHub Production Check and required reviews pass. Type MERGE #{prNumber} in the confirmation field above.</p><p className="mt-2 break-all font-mono text-[10px] text-amber-100">{prHead}</p><button type="button" onClick={()=>void mergeWithEight()} disabled={busy||modified||batchPending||confirmation!=='MERGE #'+prNumber} className="mt-2 rounded-lg border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-100 disabled:opacity-40">Merge with Eight</button></div>}
       {eightMerged&&<p className="mt-3 break-all text-xs text-emerald-200">Merged: {eightMerged}. Administrations may deploy from Release Workshop only after the new main Production Check passes.</p>}
       <Link href="/admin/release-workshop" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-sky-200 underline"><GitMerge size={15}/>Continue to GitHub merge and verified deployment <ArrowRight size={14}/></Link>
      </div>
     </section>
    </div>
   </div>
   <section className="rounded-2xl border border-white/10 bg-white/[.02] p-5">
    <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen size={19} className="text-sky-200"/>Administrations change records</h2>
    <p className="mt-2 text-xs leading-6 text-slate-300">Each branch, commit and pull request is associated with its author. Activity is not a deployment record; Sovereign + Flame tracks verified production movement separately.</p>
    <button onClick={()=>void reloadActivity().catch(e=>setError(e.message))} className="mt-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-sky-200">Refresh activity</button>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">{activity.map((entry,index)=><article key={entry.created_at+index} className="rounded-xl border border-white/[.09] p-3">
     <p className="text-xs font-bold text-sky-100">{entry.event.replaceAll('_',' ')}</p>
     <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{entry.file_path||entry.branch}</p>
     <p className="mt-1 text-xs text-slate-300">{entry.message}</p>
     <p className="mt-2 text-[10px] text-slate-500">{new Date(entry.created_at).toLocaleString()}</p>
    </article>)}</div>
   </section>
   <p className="pb-4 text-xs text-slate-400"><CheckCircle2 size={14} className="mr-1 inline text-sky-200"/> Code authored here is never automatically merged, executed on the host, or deployed merely by saving it.</p>
  </div>
 </main>
}
