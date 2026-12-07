'use client'
import { useEffect,useId,useRef,useState } from 'react'
import { FlameInfrastructureCore } from '@/components/flame-infrastructure-core'
import { Flame,MessageSquare,BookOpen,Activity,Wallet,ArrowUp,ArrowUpRight,FlaskConical,Play,Pause,Volume2 } from 'lucide-react'
import {FlameSubscriptionPanel,notifyFlameUsage} from '@/components/flame-subscription'
import {FlameModelPilot} from '@/components/flame-model-pilot'
import {usePathname,useRouter} from 'next/navigation'
import {useEnvironmentOrganizer} from '@/components/world/environment-organizer-provider'
import {useAuth} from '@/lib/auth-provider'
import {flameOperationIntent,type FlameMovement} from '@/lib/flame-environment'
import {echoWalletTool,echoWalletSecretMention,type EchoWalletTool} from '@/lib/echo-wallet-intent'
import {EchoWalletWorkspace} from '@/components/echo-wallet-workspace'
import {ECHO_WORKSPACE_OPEN} from '@/lib/echo-workspace'
import {flameHandoffOwner,prepareHandoff,getFlameDraft,setFlameDraft} from '@/lib/flame-workshop-handoff'
import { getClientToken } from '@/lib/client-auth'
import type { FlameCapabilities } from '@/lib/flame-capabilities'
import type { PersonalFlameMessage } from '@/lib/personal-flame'
import type {EchoWorkReceipt,EchoWorkReview} from '@/lib/echo-work-receipt'

// Only the existing authenticated free-claim adapter may execute a write
// directly here. All other mutations still go through the original workshop.
function canConfirmInline(role:string|undefined,message:string){
  return role==='bridger'&&flameOperationIntent(message)?.kind==='claim_daily_prospect'
}

function headers():Record<string,string>{
  const token=getClientToken()
  return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
import { WORKSHOP_DOCUMENTATION, workshopDocumentationForTopic } from '@/lib/flame-teaching'

export function PersonalFlame({compact=false,primary=false}:{compact?:boolean;primary?:boolean}={}){
  const router=useRouter()
  const pathname=usePathname()
  const {user}=useAuth()
  const {isVisible}=useEnvironmentOrganizer()
  const [walletTool,setWalletTool]=useState<Exclude<EchoWalletTool,'usage'>|null>(null)
  const [section,setSection]=useState<'conversation'|'activity'|'words'|'usage'|'model'>('conversation')
  const [movement,setMovement]=useState<FlameMovement|null>(null)
  const [destination,setDestination]=useState('')
  const executionRef=useRef(false)
  const pendingReference=useRef<{message:string;id:string;hopeFocus:string|null;departmentFocus:string|null}|null>(null)
  function navigate(href:string){
    if(!/^\/(?!\/)[a-zA-Z0-9_/#:.?=&-]*$/.test(href))return
    if(!isVisible(href)){setError('That page is no longer available from your workspace.');return}
    setDestination(href);router.push(href)
  }
  const [departmentWork,setDepartmentWork]=useState<{focus:string|null}|null>(null)
  const [hope,setHope]=useState<{due:number;focus:string|null}|null>(null)
  const [messages,setMessages]=useState<PersonalFlameMessage[]>([])
  const [taskNotice,setTaskNotice]=useState<{owner:string;text:string}|null>(null)
  const owner=user?.id?flameHandoffOwner(user.id,user.role||''):''
  const [input,setInput]=useState(()=>getFlameDraft(owner))
  function updateInput(value:string){
    setInput(value)
    if(echoWalletTool(value)||echoWalletSecretMention(value))setFlameDraft(owner,'')
    else setFlameDraft(owner,value)
  }
  function openWalletTool(tool:EchoWalletTool){
    setError('')
    if(tool==='usage'){setWalletTool(null);setSection('usage');return}
    setSection('conversation');setWalletTool(tool)
  }
  const [learningTopic,setLearningTopic]=useState('')
  useEffect(()=>{
    if(compact||pathname!=='/flame')return
    const topic=new URLSearchParams(window.location.search).get('learn')||''
    if(workshopDocumentationForTopic(topic))setLearningTopic(topic)
  },[compact,pathname])
  const [advanced,setAdvanced]=useState(false)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [usageRequired,setUsageRequired]=useState(false)
  const [pendingMessage,setPendingMessage]=useState('')
  const [connected,setConnected]=useState(false)
  const [connectionAttempt,setConnectionAttempt]=useState(0)
  const [capabilities,setCapabilities]=useState<FlameCapabilities|null>(null)
  const [operationReview,setOperationReview]=useState<EchoWorkReview|null>(null)
  const [operationNotice,setOperationNotice]=useState('')
  const [operationReceipts,setOperationReceipts]=useState<EchoWorkReceipt[]>([])
  const [preview,setPreview]=useState<{message:string;movement:FlameMovement}|null>(null)
  const [stage,setStage]=useState('')
  const end=useRef<HTMLDivElement>(null)
  const field=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{
    if(!primary)return
    const focus=()=>{setSection('conversation');window.requestAnimationFrame(()=>field.current?.focus())}
    window.addEventListener(ECHO_WORKSPACE_OPEN,focus)
    return ()=>window.removeEventListener(ECHO_WORKSPACE_OPEN,focus)
  },[primary])
  useEffect(()=>{
    const controller=new AbortController()
    let active=true
    setBusy(true);setError('');setConnected(false);setMessages([]);setOperationReview(null);setOperationNotice('');setOperationReceipts([]);setHope(null);setDepartmentWork(null);pendingReference.current=null
    const timer=window.setTimeout(()=>{
      if(!active)return
      controller.abort()
      setError('Account interaction could not be retrieved in time. Retry the connection.')
      setBusy(false)
    },20000)
    fetch('/api/personal-flame',{headers:headers(),cache:'no-store',signal:controller.signal})
      .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error);if(active&&!controller.signal.aborted){setMessages(b.messages||[]);setCapabilities(b.capabilities||null);setHope(b.hope||null);setDepartmentWork(b.departmentWork||null);setOperationReceipts(b.operationReceipts||[]);setConnected(true)}})
      .catch(e=>{if(active&&!controller.signal.aborted)setError(e.message||'Unable to open Echo.')})
      .finally(()=>{window.clearTimeout(timer);if(active&&!controller.signal.aborted)setBusy(false)})
    return ()=>{active=false;window.clearTimeout(timer);controller.abort()}
  },[connectionAttempt,owner])
  useEffect(()=>{
    let active=true
    const refresh=()=>{if(executionRef.current)return;fetch('/api/personal-flame',{headers:headers(),cache:'no-store'}).then(async r=>{if(!r.ok)return;const b=await r.json();if(active&&!executionRef.current){setMessages(b.messages||[]);setCapabilities(b.capabilities||null);setHope(b.hope||null);setDepartmentWork(b.departmentWork||null)}}).catch(()=>{})}
    const restored=()=>{const value=getFlameDraft(owner);if(value){setInput(value);setUsageRequired(true);setSection('conversation')}}
    window.addEventListener('weave:flame-workshop-confirmed',refresh)
    window.addEventListener('weave:flame-draft-restored',restored)
    return()=>{active=false;window.removeEventListener('weave:flame-workshop-confirmed',refresh);window.removeEventListener('weave:flame-draft-restored',restored)}
  },[owner])
  const conversationScroll=useRef<HTMLDivElement>(null)
  useEffect(()=>{const el=conversationScroll.current;if(el)el.scrollTop=el.scrollHeight},[messages,pendingMessage,section,taskNotice])
  async function execute(value:string){
    try{
      const context=pendingReference.current?.message===value?pendingReference.current:
        {message:value,id:crypto.randomUUID(),hopeFocus:hope?.focus??null,departmentFocus:departmentWork?.focus??null}
      pendingReference.current=context
      const r=await fetch('/api/personal-flame',{method:'POST',headers:headers(),body:JSON.stringify({message:value,allowExternal:advanced,requestId:context.id,hopeFocus:context.hopeFocus,departmentFocus:context.departmentFocus})})
      const b=await r.json();if(!r.ok){if(r.status===402){setUsageRequired(true);updateInput(value);return}throw Error(b.error)}
      pendingReference.current=null
      if(Object.hasOwn(b,'departmentWork'))setDepartmentWork(b.departmentWork||null)
      if(typeof b.taskResult==='string'){
        setTaskNotice({owner,text:b.taskResult});setUsageRequired(false);setConnected(true);updateInput('');return
      }
      if(Object.hasOwn(b,'hope'))setHope(b.hope||null)
      setUsageRequired(false);setConnected(true);if(b.capabilities)setCapabilities(b.capabilities);setMessages(b.messages||[]);updateInput('');setMovement(b.movement||null)
      if(b.movement?.state==='verified')window.dispatchEvent(new Event('weave:flame-workshop-confirmed'))
      if(b.movement?.kind==='navigation'&&b.movement.navigate)navigate(b.movement.navigate)
    }catch(e){setError(e instanceof Error?e.message:'Interaction unavailable.')}
    finally{setBusy(false);setStage('');setPendingMessage('');executionRef.current=false;notifyFlameUsage()}
  }
  async function send(value:string){
    if(!value.trim())return
    const tool=echoWalletTool(value)
    if(tool){updateInput('');openWalletTool(tool);return}
    if(echoWalletSecretMention(value)){
      setError('Use the protected wallet form. Do not enter a password, card number, PIN, or one-time code in chat.')
      updateInput('');return
    }
    if(busy||executionRef.current)return
    executionRef.current=true;setBusy(true);setError('');setMovement(null);setTaskNotice(null);updateInput(value);setPendingMessage(value.trim())
    setPreview(null);setOperationReview(null);setOperationNotice('');setStage('Checking instruction and authorized workshop')
    try{
      const r=await fetch('/api/personal-flame',{method:'POST',headers:headers(),body:JSON.stringify({message:value,previewOnly:true})})
      const b=await r.json();if(!r.ok)throw Error(b.error||'Unable to preview instruction.')
      if(b.operationReview||typeof b.operationNotice==='string'){
        setOperationReview(b.operationReview||null)
        setOperationNotice(b.operationNotice||'')
        setBusy(false);setStage('');setPendingMessage('');executionRef.current=false
        updateInput('')
        return
      }
      const nativeKind=flameOperationIntent(value)?.kind
      const inlineRead=(user?.role==='bridger'&&nativeKind==='check_daily_prospect')||
        (user?.role==='agent'&&nativeKind==='check_distribution')||
        (user?.role==='client'&&nativeKind==='check_file_folder')
      if(b.movement?.state==='ready'&&(b.movement.kind==='execution'||(b.movement.kind==='inspection'&&!inlineRead&&b.movement.navigate&&b.movement.navigate!==pathname))){
        setPreview({message:value,movement:b.movement});setBusy(false);setStage('');setPendingMessage('');executionRef.current=false;return
      }
      setStage(b.movement?.kind==='inspection'?'Inspecting original workshop records':'Preparing response')
      await execute(value)
    }catch(e){setError(e instanceof Error?e.message:'Unable to preview instruction.');setBusy(false);setStage('');setPendingMessage('');executionRef.current=false}
  }
  async function confirmOperation(){
    if(!operationReview||busy||executionRef.current)return
    executionRef.current=true;setBusy(true);setError('');setStage('Confirming workshop record')
    try{
      const r=await fetch('/api/personal-flame',{method:'POST',headers:headers(),body:JSON.stringify({confirmWorkReview:operationReview.id})})
      const b=await r.json()
      if(r.status===402){setUsageRequired(true);setError(b.error);return}
      if(!r.ok){
        if(r.status===409)setOperationReview(null)
        throw Error(b.error||'The operation result could not be retrieved.')
      }
      if(!b.operationReceipt)throw Error('The workshop result could not be verified.')
      const receipt=b.operationReceipt as EchoWorkReceipt
      setMessages(b.messages||[])
      setOperationReceipts(previous=>[receipt,...previous.filter(r=>r.id!==receipt.id)].slice(0,10))
      setOperationReview(null);setUsageRequired(false);setOperationNotice('')
      window.dispatchEvent(new Event('weave:flame-workshop-confirmed'))
    }catch(e){setError(e instanceof Error?e.message:'Check the same review before retrying.')}
    finally{setBusy(false);setStage('');executionRef.current=false;notifyFlameUsage()}
  }
  function confirmPreview(){
    if(!preview||busy||executionRef.current)return
    const value=preview.message
    if(!user?.id)return
    if(canConfirmInline(user.role,value)&&preview.movement.kind==='execution'&&preview.movement.state==='ready'){
      executionRef.current=true;setBusy(true);setPreview(null);setError('')
      setStage('Checking the workshop result');setPendingMessage(value.trim())
      void execute(value)
      return
    }
    const handoff=prepareHandoff(flameHandoffOwner(user.id,user.role||''),value,preview.movement)
    if(!handoff){setError('Unable to prepare this workshop. No operation was submitted.');return}
    setPreview(null);updateInput('');navigate(handoff.href)
  }
  async function clear(){
    if(busy||!window.confirm('Clear all Echo conversation records and notes from WEAVE? This does not clear your saved department work, tracked tasks, external provider records or backups.'))return
    setBusy(true);setError('')
    try{const r=await fetch('/api/personal-flame',{method:'DELETE',headers:headers()});const b=await r.json();if(!r.ok)throw Error(b.error);setMessages([]);setTaskNotice(null);setMovement(null);setDestination('');updateInput('')}
    catch(e){setError(e instanceof Error?e.message:'Unable to clear conversation.')}
    finally{setBusy(false)}
  }
  const tabs = [
    {id:'conversation',label:'Talk',icon:MessageSquare},
    {id:'activity',label:'Activity',icon:Activity},
    {id:'words',label:'Words',icon:BookOpen},
    {id:'usage',label:'Usage',icon:Wallet},
    ...(user?.role==='admin'?[{id:'model' as const,label:'Lab',icon:FlaskConical}]:[]),
  ] as const
  const visibleTabs=primary?tabs.filter(tab=>['conversation','activity','usage'].includes(tab.id)):tabs
  const department=user?.role==='admin'?'A Time · Administrations':user?.role==='bridger'?'Hope · Bridger':user?.role==='agent'?'Stability · Agent':user?.role==='client'?'Dream Lovely · Client':'Personal presence'
  const roleAction=user?.role==='admin'?{label:'Inspect production',value:'check production status'}:user?.role==='bridger'?{label:'Check prospect',value:'check daily free prospect'}:user?.role==='agent'?{label:'Inspect distribution',value:'check distribution status'}:user?.role==='client'?{label:'Inspect File Folder',value:'check file folder status'}:{label:'Find my work',value:'find my work'}
  const departmentAction=user?.role==='agent'?{start:'Show my outlets',startLabel:'Check my outlets',resume:'Resume my Stability work',resumeLabel:'Resume Stability work'}:
    user?.role==='client'?{start:'Review my File Folder builds',startLabel:'Review File Folder builds',resume:'Resume my File Folder work',resumeLabel:'Resume File Folder work'}:
    user?.role==='admin'?{start:'Show release status',startLabel:'Check release status',resume:'Resume my release review',resumeLabel:'Resume release review'}:null
  const workStarter=user?.role==='bridger'?{label:'Prepare a social draft',prefix:'Save a Hope social draft titled '}:
    user?.role==='agent'?{label:'Record an outlet receipt',prefix:'Record that '}:
    user?.role==='client'?{label:'Draft a Customer Door offer',prefix:'Save Customer Door draft: '}:
    user?.role==='admin'?{label:'Start an entry-loan review',prefix:'Mark entry loan '}:null
  const inlineClaim=Boolean(preview&&canConfirmInline(user?.role,preview.message)&&preview.movement.kind==='execution')
  const activity=messages.filter(m=>m.role==='assistant'&&m.movement)
  return <section className={"mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground "+(primary?"min-h-[calc(100dvh-10rem)]":compact?"min-h-0":"min-h-[65dvh]")} aria-label="Echo workspace conversation">
    <header className="shrink-0 border-b border-border p-3 sm:p-4">
      <FlameInfrastructureCore compact={compact||primary} identity="Echo" state={busy?'processing':error||movement?.state==='blocked'?'blocked':connected?'ready':'unverified'} detail={busy?(stage||'Retrieving account interaction') : preview?'Review the original workshop before submitting an operation':department}/>
      {!busy&&!connected&&<button type="button" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3 text-sm font-medium" onClick={()=>setConnectionAttempt(n=>n+1)}>Retry Echo connection</button>}
    </header>
    <nav data-weave-flame-tabs className={'grid shrink-0 gap-1 border-b border-border px-2 py-2 sm:px-6 '+(primary?'grid-cols-3':user?.role==='admin'?'grid-cols-5':'grid-cols-4')} aria-label="Echo workspace sections">
      {visibleTabs.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={section===id} onClick={()=>setSection(id)} className={'flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium sm:flex-row sm:gap-2 sm:text-sm '+(section===id?'bg-muted text-foreground':'text-muted-foreground hover:bg-muted/50')}><Icon className="h-4 w-4 shrink-0"/><span>{label}</span></button>)}
    </nav>
    {error&&<div role="alert" className="mx-4 mt-2 shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">{error}</div>}
    {section==='conversation'&&<>
      {!compact&&!primary&&<details className="mx-4 mt-3 rounded-xl border border-border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">How to use Echo</summary>
        <p className="mt-2 text-xs text-muted-foreground">Read the company's guidance, then ask Echo to explain or guide your next movement. Preparing a question does not submit it.</p><div className="mt-3 flex flex-wrap gap-2" aria-label="Personal learning and reflection"><button type="button" disabled={busy} onClick={()=>{updateInput('reflect: ');field.current?.focus()}} className="rounded-lg border border-border px-3 py-2 text-xs">Reflect on an experience</button><button type="button" disabled={busy} onClick={()=>void send('practice')} className="rounded-lg border border-border px-3 py-2 text-xs">Practise a skill</button><button type="button" disabled={busy} onClick={()=>void send('describe me')} className="rounded-lg border border-border px-3 py-2 text-xs">Describe me</button></div>
        <div className="mt-2 flex flex-wrap gap-2">{WORKSHOP_DOCUMENTATION.map(doc=><button key={doc.key} type="button" disabled={busy} onClick={()=>{setLearningTopic(doc.key);updateInput('Explain '+doc.key);field.current?.focus()}} className={'rounded-lg border border-border px-3 py-2 text-xs '+(learningTopic===doc.key?'bg-muted font-semibold':'')}>{doc.title}</button>)}</div>
      </details>}
      {!compact&&learningTopic&&<div className="mx-4 mt-2 rounded-xl border border-border p-3 text-sm"><p className="font-medium">{workshopDocumentationForTopic(learningTopic)?.title}</p><p className="mt-1">{workshopDocumentationForTopic(learningTopic)?.purpose}</p><button type="button" disabled={busy} onClick={()=>{updateInput('Explain '+learningTopic);field.current?.focus()}} className="mt-2 min-h-11 rounded-lg border border-border px-3 font-medium">Prepare question for Echo</button></div>}
      {user?.role==='bridger'&&hope&&<div className="mx-4 mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Return to Hope work">
        <button type="button" disabled={busy} className="min-h-10 text-left underline underline-offset-4 disabled:opacity-50" onClick={()=>hope.focus?void send('Resume my Hope work'):(updateInput('Work on '),field.current?.focus())}>{hope.focus?'Resume Hope work':'Work on a prospect'}</button>
        {hope.due>0&&<button type="button" disabled={busy} className="min-h-10 text-left underline underline-offset-4 disabled:opacity-50" onClick={()=>void send('Show my due follow-ups')}>{hope.due} Hope {hope.due===1?'follow-up':'follow-ups'} due</button>}
      </div>}
      {departmentWork&&departmentAction&&<div className="mx-4 mt-3 text-sm" aria-label="Return to department work">
        <button type="button" disabled={busy} className="min-h-10 text-left underline underline-offset-4 disabled:opacity-50" onClick={()=>void send(departmentWork.focus?departmentAction.resume:departmentAction.start)}>{departmentWork.focus?departmentAction.resumeLabel:departmentAction.startLabel}</button>
      </div>}
      {usageRequired&&<div role="status" className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"><span>Usage units needed. Your message is kept below.</span><button type="button" onClick={()=>setSection('usage')} className="rounded-lg border border-amber-500/50 px-3 py-2 font-medium">Refill usage</button></div>}
      {preview&&<div className="mx-4 mt-3 rounded-xl border border-amber-500/50 p-4" role="region" aria-label="Confirm Echo operation"><p className="font-semibold text-sm">Review workshop movement</p><p className="mt-1 text-sm">{preview.message}</p><p className="mt-1 text-xs text-muted-foreground">{inlineClaim?'This claims one free daily prospect without sending a message. Standard Echo usage may apply. Nothing has been claimed yet.':preview.movement.summary+' No operation has been submitted. The original workshop checks authorization and applicable charges.'}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={confirmPreview} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black">{inlineClaim?'Confirm free prospect claim':'Open workshop'}</button><button type="button" onClick={()=>setPreview(null)} className="rounded-lg border border-border px-4 py-2 text-sm">Cancel</button></div></div>}
      {capabilities&&!primary&&<details className="mx-4 mt-3 rounded-xl border border-border px-3 py-2"><summary className="cursor-pointer text-sm font-medium">What Echo can do</summary><div className="mt-2 grid gap-2 sm:grid-cols-2">{capabilities.actions.map(a=><button key={a.id} type="button" disabled={busy||!a.available} onClick={()=>a.href?navigate(a.href):a.compose?updateInput(a.command||''):void send(a.command||'')} className="rounded-lg border border-border p-3 text-left disabled:opacity-50"><span className="block text-sm font-medium">{a.title}</span><span className="block text-xs text-muted-foreground">{a.detail}</span><span className="mt-1 block text-xs">{a.available?'Available to request':'Not configured'}</span></button>)}</div><p className="mt-2 text-xs text-muted-foreground">{capabilities.modelStatus}. Provider configuration is not proof of live service health.</p></details>}
      {operationReview&&<aside className="mx-4 mt-3 rounded-xl border border-amber-500/60 p-4 text-sm" aria-label="Review workshop operation">
        <p className="font-semibold">{operationReview.title}</p><p className="mt-1 whitespace-pre-wrap">{operationReview.summary}</p>
        <p className="mt-2 text-xs text-muted-foreground">Review is free. {operationReview.units===0?'This operation uses 0 units.':'Confirming a successful record uses '+operationReview.units+' prepaid units.'}</p>
        <div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={()=>void confirmOperation()} className="min-h-11 rounded-lg bg-amber-500 px-4 font-semibold text-black">Confirm work</button>
        <button type="button" disabled={busy} onClick={()=>setOperationReview(null)} className="min-h-11 rounded-lg border border-border px-4">Cancel</button></div>
      </aside>}
      {operationNotice&&<p role="status" className="mx-4 mt-3 rounded-xl border border-border p-4 text-sm">{operationNotice}</p>}
      <div ref={conversationScroll} className="min-h-[24dvh] max-h-[48dvh] flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:max-h-[62dvh] sm:px-8" aria-live="polite">
        {!messages.length&&!pendingMessage&&!busy&&<div className="mx-auto max-w-lg py-5"><h3 className="text-xl font-semibold tracking-tight">What shall we work on?</h3><p className="mt-2 text-sm text-muted-foreground">Ask for the work you need or name the workshop you want to open.</p><div className="mt-4 flex flex-wrap gap-2">{primary&&workStarter?<><button type="button" onClick={()=>{updateInput(workStarter.prefix);field.current?.focus()}} className="min-h-11 rounded-xl border border-border px-3 text-sm">{workStarter.label}</button><button type="button" onClick={()=>{updateInput('Explain my department');field.current?.focus()}} className="min-h-11 rounded-xl border border-border px-3 text-sm">Understand my work</button></>: [roleAction,{label:'Find my work',value:'find my work'}].map(v=><button key={v.value} type="button" onClick={()=>void send(v.value)} className="rounded-lg border border-border px-3 py-2 text-sm">{v.label}</button>)}</div></div>}
        <div className="mx-auto max-w-3xl space-y-6">{messages.map((m,i)=><article key={i} className={m.role==='user'?'ml-auto max-w-[88%] rounded-2xl bg-muted px-4 py-3':'mr-auto w-full max-w-[95%] py-2'}><p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">{m.role==='user'?'You':<><Flame className="h-4 w-4 text-amber-600 dark:text-amber-300"/>Echo{m.mode==='model'?' · Model-assisted':''}</>}</p>{!m.movement?.receipt&&<p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>}{m.movement?.receipt?<WorkReceipt receipt={m.movement.receipt} navigate={navigate}/>:m.movement&&<div className="mt-3 rounded-xl border border-border p-3"><p className="text-xs font-semibold">{m.movement.guidanceSources?'Weave guidance':m.movement.state==='verified'?'Workshop confirmed':m.movement.state==='blocked'?'Not confirmed':'Direction ready'}</p>{m.movement.guidanceSources&&<details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Sources</summary><ul className="mt-1 list-inside list-disc">{m.movement.guidanceSources.map(source=><li key={source.id}>{source.title}</li>)}</ul></details>}{m.movement.directions.map(d=><div key={d.href} className="mt-2 border-t border-border pt-2"><button type="button" disabled={busy} onClick={()=>navigate(d.href)} className="flex items-center gap-1 text-left text-sm font-medium underline underline-offset-4 disabled:opacity-40">{d.title}<ArrowUpRight className="h-4 w-4"/></button><p className="mt-1 text-xs text-muted-foreground">{d.detail}</p><p className="text-xs text-muted-foreground">{d.requirements}</p></div>)}</div>}</article>)}</div>
        {owner&&taskNotice&&taskNotice.owner===owner&&<article className="mx-auto mt-4 max-w-3xl rounded-xl border border-border px-4 py-3"><p className="mb-1 text-xs font-medium text-muted-foreground">Echo · Private task record</p><p className="whitespace-pre-wrap break-words text-sm">{taskNotice.text}</p></article>}
        {pendingMessage&&<article className="ml-auto mt-3 max-w-[88%] rounded-2xl bg-muted px-4 py-3 text-sm whitespace-pre-wrap break-words"><p className="mb-1 text-xs text-muted-foreground">You · processing</p>{pendingMessage}</article>}
        {busy&&<p className="mx-auto mt-4 max-w-3xl text-sm text-muted-foreground" role="status">{stage||'Retrieving your interaction…'}</p>}
        <div ref={end}/>
      </div>
      {walletTool&&<EchoWalletWorkspace key={owner+walletTool} mode={walletTool} close={()=>setWalletTool(null)}/>}
      <footer className="shrink-0 border-t border-border px-4 pb-4 pt-3 sm:px-8">
        <div className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-2" aria-label="Wallet and prepaid usage">
          {user?.role&&['agent','bridger','admin','client'].includes(user.role)&&([{id:'deposit',label:'Deposit'},{id:'withdraw',label:'Withdraw'},{id:'history',label:'Wallet status'}] as const).map(({id,label})=><button key={id} type="button" onClick={()=>openWalletTool(id)} className="min-h-11 rounded-lg border border-border px-3 text-xs font-medium">{label}</button>)}
          <button type="button" onClick={()=>openWalletTool('usage')} className="min-h-11 rounded-lg border border-border px-3 text-xs font-medium">Prepaid usage</button>
        </div>

        <details className="mx-auto mb-2 max-w-3xl text-sm">
          <summary className="cursor-pointer">Plan around a commitment</summary>
          <p className="mt-2">Save a local arrival time in your private tasks. Edit either example before sending.</p>
          {['Remember I need to be at evening class by 18:00', 'Can I make evening class if I leave at 17:30 and travel takes 40 minutes?'].map(example =>
            <button key={example} type="button" disabled={busy} onClick={()=>{updateInput(example);field.current?.focus()}} className="block min-h-11 text-left underline">{example}</button>)}
        </details>
        <form onSubmit={e=>{e.preventDefault();void send(input)}} className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-border bg-muted/30 p-2 focus-within:ring-2 focus-within:ring-amber-500/30"><textarea ref={field} aria-label="Message Echo" disabled={busy} value={input} onChange={e=>updateInput(e.target.value)} maxLength={4000} rows={2} placeholder="Message Echo…" className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-background p-2 text-base outline-none"/><button type="submit" aria-label="Send message" disabled={busy||!input.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500 text-slate-950 disabled:opacity-40"><ArrowUp className="h-5 w-5"/></button></form>
        <div className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{user?.role==='admin'?'Company access':'Usage metered'}</span>{primary?<details className="text-right"><summary className="cursor-pointer">Conversation options</summary><label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={advanced} disabled={busy} onChange={e=>setAdvanced(e.target.checked)}/>External model assistance</label></details>:<label className="flex items-center gap-2"><input type="checkbox" checked={advanced} disabled={busy} onChange={e=>setAdvanced(e.target.checked)}/>External model assistance</label>}</div>
        {advanced&&<p className="mx-auto mt-2 max-w-3xl text-xs text-muted-foreground">Your current message and recent model-assisted turns may be sent to configured external model providers. Native notes are not automatically included. Avoid passwords and confidential information.</p>}
      </footer>
    </>}
    {section==='activity'&&<div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8"><h3 className="text-xl font-semibold">Movement and operations</h3><p className="mt-2 text-sm text-muted-foreground">Results from registered workshops. An opened route alone is not proof of a completed operation.</p>{destination&&<p className="mt-3 break-all text-sm">Requested environment: {destination}</p>}{movement&&<div className="mt-4 rounded-xl border border-border p-4"><p className="text-xs font-medium uppercase text-muted-foreground">Current movement · {movement.state}</p><p className="mt-2 text-sm">{movement.summary}</p>{movement.directions.map(d=><button key={d.href} type="button" disabled={busy} onClick={()=>navigate(d.href)} className="mt-3 block text-left text-sm underline disabled:opacity-40">{d.title} — {d.detail}</button>)}</div>}<div className="mt-6 space-y-3">{operationReceipts.map(receipt=><WorkReceipt key={receipt.id} receipt={receipt} navigate={navigate}/>)}{[...activity].reverse().filter(m=>!m.movement?.receipt).map((m,i)=><article key={i} className="rounded-xl border border-border p-4"><p className="text-xs font-medium uppercase text-muted-foreground">{m.movement?.kind} · {m.movement?.state}</p><p className="mt-2 whitespace-pre-wrap text-sm">{m.content}</p></article>)}</div>{!activity.length&&!movement&&!operationReceipts.length&&<p className="mt-5 text-sm text-muted-foreground">No workshop movements in the retrieved conversation.</p>}</div>}
    {section==='words'&&<div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8"><h3 className="text-xl font-semibold">Conversation notes</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Your interaction history and notes. Current release stores these records in your WEAVE account; device-first memory is not yet enabled.</p><div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><p className="text-sm font-medium">Retrieved conversation</p><p className="text-xs text-muted-foreground">{messages.filter(m=>m.role==='user').length} recent interactions loaded</p></div><button type="button" disabled={busy} onClick={()=>void clear()} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">Clear history</button></div><div className="mt-5 space-y-3">{messages.filter(m=>m.role==='user'&&/^note:\s*\S/i.test(m.content)).map((m,i)=><div key={i} className="rounded-xl border border-border p-4 text-sm whitespace-pre-wrap">{m.content.replace(/^note:\s*/i,'')}</div>)}</div><button type="button" onClick={()=>{setSection('conversation');updateInput('note: ')}} className="mt-5 rounded-lg border border-border px-4 py-2 text-sm">Write a note</button></div>}
    {section==='model'&&user?.role==='admin'&&<div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8"><FlameModelPilot/></div>}
    {section==='usage'&&<div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl font-semibold">Echo usage</h3><button type="button" onClick={()=>setSection('conversation')} className="rounded-lg border border-border px-3 py-2 text-sm">Return to conversation</button></div><p className="mt-2 text-sm text-muted-foreground">Manage prepaid access and view actual remaining units.</p><div className="mt-3"><FlameSubscriptionPanel onFund={()=>openWalletTool('deposit')} onPurchased={()=>{setUsageRequired(false);setError('')}}/></div></div>}
  </section>
}

function WorkReceipt({receipt,navigate}:{receipt:EchoWorkReceipt;navigate:(href:string)=>void}){
  return <aside className="mt-3 rounded-xl border border-border p-3 text-sm" aria-label="Verified work receipt">
    <p className="text-xs font-semibold">{receipt.department} · {receipt.units} units used</p>
    <p className="mt-1">{receipt.summary}</p><p className="mt-2 break-all text-xs text-muted-foreground">Record: {receipt.sourceId}</p>
    <p className="mt-2">Next: {receipt.nextStep}</p>
    <button type="button" onClick={()=>navigate(receipt.href)} className="mt-1 min-h-11 underline underline-offset-4">{receipt.linkLabel}</button>
  </aside>
}

/** Dedicated authenticated page; never mounts a global overlay. */
export function PersonalFlameBuilding(){
 const {user,isAuthenticated}=useAuth()
 return isAuthenticated&&user?.id?<PersonalFlame key={flameHandoffOwner(user.id,user.role||'')}/>:null
}

/** Explicit, in-flow workshop access: no modal, floating ad or automatic interruption. */
export function FlameWorkshopConsole(){
 const {user,isAuthenticated}=useAuth()
 const pathname=usePathname()
 // Department dashboards already mount the primary conversation.
 if(pathname&&/^\/(?:agent|bridger|admin|client)\/dashboard\/?$/.test(pathname))return null
 if(!isAuthenticated||!user?.id||!pathname||pathname==='/flame'||!['admin','bridger','agent','client','legion'].includes(user.role||''))return null
 return <FlameWorkshopConsoleAccount key={flameHandoffOwner(user.id,user.role||'')}/>
}
function InlineLiveSound(){
 const [available,setAvailable]=useState(false)
 const [playing,setPlaying]=useState(false)
 useEffect(()=>{
  const availability=(event:Event)=>setAvailable(Boolean((event as CustomEvent).detail?.available))
  const playback=(event:Event)=>setPlaying(Boolean((event as CustomEvent).detail?.playing))
  window.addEventListener('weave:live-sound-availability',availability)
  window.addEventListener('weave:dj-audio-state',playback)
  window.dispatchEvent(new Event('weave:request-live-sound-state'))
  return()=>{window.removeEventListener('weave:live-sound-availability',availability);window.removeEventListener('weave:dj-audio-state',playback)}
 },[])
 if(!available)return null
 return <button type="button" data-weave-inline-live-sound="true" aria-label={playing?'Pause live sound':'Play live sound'} aria-pressed={playing} onClick={()=>window.dispatchEvent(new Event('weave:toggle-live-sound'))} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 text-primary hover:bg-muted/50"><Volume2 className="h-4 w-4"/>{playing?<Pause className="h-4 w-4"/>:<Play className="h-4 w-4"/>}</button>
}
function FlameWorkshopConsoleAccount(){
 const [opened,setOpened]=useState(false)
 const [mounted,setMounted]=useState(false)
 const [openRequest,setOpenRequest]=useState(0)
 const panelId=useId()
 const root=useRef<HTMLElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  const show=()=>{setMounted(true);setOpened(true);setOpenRequest(value=>value+1)}
  window.addEventListener(ECHO_WORKSPACE_OPEN,show)
  return ()=>window.removeEventListener(ECHO_WORKSPACE_OPEN,show)
 },[])
 useEffect(()=>{
  if(!opened||!openRequest)return
  const frame=window.requestAnimationFrame(()=>{
   root.current?.scrollIntoView({block:'nearest'})
   trigger.current?.focus({preventScroll:true})
  })
  return ()=>window.cancelAnimationFrame(frame)
 },[opened,openRequest])
 return <section ref={root} className="mx-2 my-2 rounded-xl border border-border bg-background text-foreground sm:mx-3 md:mx-5" aria-label="Echo in your workspace" data-weave-echo-workspace="inline" data-flame-workshop-console="inline">
  <div className="flex min-w-0 flex-wrap items-center gap-2 px-2 py-1.5 sm:px-3">
   <div className="flex min-w-0 flex-1 items-center gap-2"><MessageSquare className="h-4 w-4 shrink-0 text-primary" aria-hidden="true"/><span className="text-sm font-medium">Echo</span></div>
   <button ref={trigger} type="button" aria-controls={panelId} aria-expanded={opened} onClick={()=>{setMounted(true);setOpened(v=>!v)}} className="min-h-11 rounded-full border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground sm:px-4">{opened?'Minimize Echo':'Talk to Echo'}</button>
   <InlineLiveSound/>
  </div>
  <div id={panelId} hidden={!opened} className="px-2 pb-2">{mounted&&<PersonalFlame compact/>}</div>
 </section>
}
