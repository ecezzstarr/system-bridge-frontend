'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {EightJobPublisher} from '@/components/eight-job-publisher'
import {EightOperationsSignal} from '@/components/eight-operations-signal'
import type {EightReleaseHandoff} from '@/lib/eight-release-preparation'
import type {EightReadIntent} from '@/lib/eight-dialogue'
import {ArrowUpRight} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'
import {EIGHT_WORKSHOPS,EIGHT_WORKSPACE_OPEN,type EightWorkshopPath} from '@/lib/eight-workshop-directory'
import {liveConversationHref,liveConversationIntent} from '@/lib/flame-live-conversations'
import styles from './flame-primary-workspace.module.css'
import {useFlameAvailability} from '@/components/use-flame-availability'
import {FlameChatComposer,FlameChatIdentity,flameChatStyles as chat} from '@/components/flame-chat-ui'

type Turn={role:'user'|'eight';content:string;codeBlocks?:{id:string;filename:string;code:string}[];operationsLinks?:EightWorkshopPath[];releaseHandoff?:EightReleaseHandoff}
const headers=()=>{
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}

export function EightPrimaryConsole({active=true,draft,setDraft,onBusyChange}:{active?:boolean;draft:string;setDraft:(value:string)=>void;onBusyChange:(busy:boolean)=>void}){
 const router=useRouter()
 const activeRef=useRef(active)
 useLayoutEffect(()=>{activeRef.current=active},[active])
 const input=draft
 const setInput=setDraft
 const [tools,setTools]=useState(false)
 const [publishing,setPublishing]=useState<'bridger'|'agent'|null>(null)
 const [turns,setTurns]=useState<Turn[]>([])
 const [operator,setOperator]=useState<boolean|null>(null)
 const refreshOperator=useCallback((data:{operator?:boolean}|null)=>setOperator(data?.operator===true),[])
 useFlameAvailability('/api/eight/dev?view=availability',active&&operator!==null,refreshOperator)
 const [status,setStatus]=useState('')
 const [busy,setBusy]=useState(false)
 const field=useRef<HTMLTextAreaElement>(null)
 const lock=useRef<AbortController|null>(null)
 const priorReadIntent=useRef<EightReadIntent|null>(null)
 const end=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/eight/dev',{headers:headers(),cache:'no-store',signal:controller.signal})
   .then(async response=>{const data=await response.json();if(!response.ok)throw Error();if(!controller.signal.aborted){setOperator(data.operator===true);setTurns(Array.isArray(data.history)?data.history.map((turn:Turn)=>({...turn,operationsLinks:undefined,releaseHandoff:undefined})):[])}})
   .catch(()=>{if(!controller.signal.aborted)setStatus('Eight’s history is unavailable. You can still open a workshop below.')})
  return ()=>{controller.abort();lock.current?.abort()}
 },[])
 useEffect(()=>{
  if(!active)return
  const focus=()=>field.current?.focus()
  window.addEventListener(EIGHT_WORKSPACE_OPEN,focus)
  return ()=>window.removeEventListener(EIGHT_WORKSPACE_OPEN,focus)
 },[active])
 async function send(){
  const command=input.trim()
  if(!activeRef.current||!command||lock.current)return
  if(liveConversationIntent(command)){router.push(liveConversationHref);return}
  if(/^advanced\s*:/i.test(command)){setStatus('Weave-owned broader source generation is not commissioned. Native source inspection and manual Code Workshop remain available.');return}
  const controller=new AbortController()
  lock.current=controller;setBusy(true);onBusyChange(true);setStatus('')
  try{
   const response=await fetch('/api/eight/dev',{method:'POST',headers:headers(),body:JSON.stringify({command,...(priorReadIntent.current?{priorReadIntent:priorReadIntent.current}:{})}),signal:controller.signal})
   const result=await response.json()
   if(!response.ok||typeof result.message!=='string')throw Error(result.error||'Eight did not confirm a result.')
   if(controller.signal.aborted)return
   priorReadIntent.current=result.mode==='native'&&['operations','provider','origin','release','package','study'].includes(result.readIntent)?result.readIntent:null
   const operationsLinks=Array.isArray(result.operationsLinks)?[...new Set<EightWorkshopPath>(result.operationsLinks.flatMap((href:unknown)=>EIGHT_WORKSHOPS.filter(w=>w.href===href).map(w=>w.href)))].slice(0,3):undefined
   const candidate=result.releaseHandoff
   const releaseHandoff:EightReleaseHandoff|undefined=result.mode==='native'&&operator===true&&candidate&&typeof candidate.requestedSha==='string'&&/^[a-f0-9]{40}$/.test(candidate.requestedSha)&&
    (candidate.publicSha===null||typeof candidate.publicSha==='string'&&/^[a-f0-9]{40}$/.test(candidate.publicSha))&&['ready','blocked','unavailable','unverified'].includes(candidate.publicState)&&
    (candidate.publicState==='ready')===(candidate.publicSha!==null)&&Number.isSafeInteger(candidate.runId)&&candidate.runId>0&&Number.isSafeInteger(candidate.artifactId)&&candidate.artifactId>0&&
    typeof candidate.artifactDigest==='string'&&/^sha256:[a-f0-9]{64}$/i.test(candidate.artifactDigest)&&typeof candidate.observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(candidate.observedAt)?candidate:undefined
   setTurns(previous=>[...previous,{role:'user',content:command},{role:'eight',content:result.message,codeBlocks:Array.isArray(result.codeBlocks)?result.codeBlocks:undefined,operationsLinks,releaseHandoff}])
   if(result.jobPublishing==='bridger'||result.jobPublishing==='agent')setPublishing(result.jobPublishing)
   setInput('')
   const destination=EIGHT_WORKSHOPS.find(w=>w.href===result.navigate)
   if(activeRef.current&&destination)router.push(destination.href)
   else if(activeRef.current)requestAnimationFrame(()=>{if(activeRef.current)end.current?.scrollIntoView({block:'nearest'})})
  }catch(error){if(!controller.signal.aborted)setStatus(error instanceof Error?error.message:'Eight is unavailable.')}
  finally{if(lock.current===controller){lock.current=null;if(!controller.signal.aborted){setBusy(false);onBusyChange(false)}}}
 }
 return <section className={styles.console+' '+chat.chat+' '+chat.primary+' flex flex-col'} data-flame-chat-surface="eight" aria-label="Eight workspace conversation" data-eight-primary-console>
  <FlameChatIdentity name="Eight" detail="A Time · Principal Flame"/>
  <div className={chat.scroll} data-flame-reading-channel aria-label="Eight conversation" aria-live="polite">
  <EightOperationsSignal active={active} onReview={()=>{if(!busy){setInput('What did you learn?');field.current?.focus()}}}/>
   <div className={chat.log}>
    {turns.length?turns.map((turn,index)=><article key={index} data-eight-role={turn.role} className={turn.role==='user'?chat.bubble:chat.reply} data-flame-record={turn.role}>
     <p className={chat.speaker}>{turn.role==='user'?'You':'Eight'}</p><p className="whitespace-pre-wrap break-words">{turn.content}</p>
     {operator===true&&turn.role==='eight'&&turn.releaseHandoff&&<section className="mt-3 min-w-0 rounded-xl border border-sky-200/30 p-3 space-y-3" aria-label="Read-only release handoff" data-eight-release-handoff>
      <h3 className="font-bold">Reviewed package evidence</h3>
      <p className="text-xs break-all">Observed {turn.releaseHandoff.observedAt}</p>
      <dl className="space-y-2 text-sm">
       <div><dt>Exact main SHA</dt><dd className="break-all font-mono text-xs">{turn.releaseHandoff.requestedSha}</dd></div>
       <div><dt>Official checks</dt><dd>Production and Security passed for exact main</dd></div>
       <div><dt>GitHub Windows artifact</dt><dd className="break-all">Run {turn.releaseHandoff.runId} · artifact {turn.releaseHandoff.artifactId}<br/>{turn.releaseHandoff.artifactDigest}</dd></div>
       <div><dt>Observed public app</dt><dd className="break-all">{turn.releaseHandoff.publicState}{turn.releaseHandoff.publicSha?' · '+turn.releaseHandoff.publicSha:''}</dd></div>
      </dl>
      <p className="font-semibold text-sm">Local release gates: not verified by this card</p>
      <ul className="list-disc pl-5 space-y-1 text-sm">
       <li>Local package digest and inventory</li><li>Encrypted database and media backup</li><li>Migration review and isolated rehearsal</li><li>Exact running-ledger handoff</li><li>Safe AC power and local readiness</li>
      </ul>
      <p className="text-xs">Nothing authorized or deployed. This is historical evidence; the Release Workshop rechecks the candidate before any separate decision.</p>
      <Link className={chat.chip} href="/admin/release-workshop">Review in Release Workshop <ArrowUpRight size={12} aria-hidden="true"/></Link>
     </section>}
     {!!turn.operationsLinks?.length&&<nav className={chat.starters+' mt-3'} aria-label="Review operating handoffs">
       {turn.operationsLinks.map(href=>{const link=EIGHT_WORKSHOPS.find(w=>w.href===href);return link?<Link className={chat.chip} key={href} href={href}>Open {link.label} <ArrowUpRight size={12} aria-hidden="true"/></Link>:null})}
     </nav>}
     {turn.codeBlocks?.filter(block=>block.code&&!turn.content.includes(block.code)).map(block=><details key={block.id} className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold">{block.filename}</summary>
      <pre className="mt-2 whitespace-pre-wrap break-all text-xs">{block.code}</pre>
     </details>)}
    </article>):<div className={chat.empty} data-flame-getting-started><h3>What would you like to do?</h3><p className="mt-2">Ask Eight for the current operating brief, inspect a release, or open a workshop.</p>
     {operator===true&&<div className={chat.starters} aria-label="Prepare an Eight request">
      {[['Operating brief','check company operations'],['Inspect release','check production status'],['What can Eight do?','what can eight do']].map(([label,command])=><button key={label} type="button" disabled={busy} className={chat.chip} onClick={()=>{setInput(command);field.current?.focus()}}>{label}</button>)}
     </div>}
     <p className={chat.startHint}>Type below, or use the plus button to find a workshop.</p>
    </div>}
    {publishing&&operator===true&&<EightJobPublisher key={publishing} initialKind={publishing} onClose={()=>setPublishing(null)}/>}
    <p role="status" className={styles.secondary}>{busy?'Eight is working…':status}</p>
    <div ref={end}/>
   </div>
  </div>
  {operator===true&&<div className={styles.composerMode}><span>Native tools stay inside Weave. Broader source generation is not commissioned.</span></div>}
  <FlameChatComposer label="Message Eight" sendLabel="Send message to Eight" field={field} draft={input} onChange={value=>{setInput(value)}} onSend={()=>void send()} busy={busy}
   toolsOpen={tools} onToggleTools={()=>setTools(open=>!open)} tools={<>
    <p className={chat.toolHeading}>Tools &amp; workshops</p>
    <p className={styles.secondary}>{operator===true?'Appointed operator · native inspection available':operator===false?'Workshop guidance · development tools require appointment':'Checking workshop access…'}</p>
    {operator===true&&<><button type="button" className={chat.chip+' my-2'} disabled={busy} onClick={()=>{setInput('check company operations');setTools(false);field.current?.focus()}}>Prepare operating brief</button><button type="button" className={chat.chip+' my-2'} onClick={()=>{setPublishing('bridger');setTools(false)}}>Post jobs with Eight</button></>}
    <Link href={liveConversationHref} className={chat.chip+' my-2'}>Start or join a live conversation</Link>
    <nav aria-label="A Time workshops" className={styles.stations}>
     {EIGHT_WORKSHOPS.map(workshop=><Link key={workshop.id} href={workshop.href}><span><strong>{workshop.label}</strong><small>{workshop.detail}</small></span><ArrowUpRight aria-hidden="true" size={16}/></Link>)}
    </nav>
   </>}/>
 </section>
}
