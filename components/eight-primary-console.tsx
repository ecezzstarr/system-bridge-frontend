'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {EightJobPublisher} from '@/components/eight-job-publisher'
import {EightOperationsSignal} from '@/components/eight-operations-signal'
import {ArrowUpRight} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'
import {EIGHT_WORKSHOPS,EIGHT_WORKSPACE_OPEN,type EightWorkshopPath} from '@/lib/eight-workshop-directory'
import {liveConversationHref,liveConversationIntent} from '@/lib/flame-live-conversations'
import styles from './flame-primary-workspace.module.css'
import {useFlameAvailability} from '@/components/use-flame-availability'
import {FlameChatComposer,FlameChatIdentity,flameChatStyles as chat} from '@/components/flame-chat-ui'

type Turn={role:'user'|'eight';content:string;codeBlocks?:{id:string;filename:string;code:string}[];operationsLinks?:EightWorkshopPath[]}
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
 const [assisted,setAssisted]=useState(false)
 const [approval,setApproval]=useState<string|null>(null)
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
 const end=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/eight/dev',{headers:headers(),cache:'no-store',signal:controller.signal})
   .then(async response=>{const data=await response.json();if(!response.ok)throw Error();if(!controller.signal.aborted){setOperator(data.operator===true);setTurns(Array.isArray(data.history)?data.history.map((turn:Turn)=>({...turn,operationsLinks:undefined})):[])}})
   .catch(()=>{if(!controller.signal.aborted)setStatus('Eight’s history is unavailable. You can still open a workshop below.')})
  return ()=>{controller.abort();lock.current?.abort()}
 },[])
 useEffect(()=>{
  if(!active)return
  const focus=()=>field.current?.focus()
  window.addEventListener(EIGHT_WORKSPACE_OPEN,focus)
  return ()=>window.removeEventListener(EIGHT_WORKSPACE_OPEN,focus)
 },[active])
 async function send(approvedCommand?:string){
  const command=approvedCommand??input.trim()
  const model=assisted&&operator===true
  if(model&&approvedCommand===undefined){if(command)setApproval(command);return}
  if(approvedCommand!==undefined&&(!model||approval!==approvedCommand))return
  if(!activeRef.current||!command||lock.current)return
  if(!model&&liveConversationIntent(command)){router.push(liveConversationHref);return}
  if(!model&&/^advanced\s*:/i.test(command)){setStatus('Open Code Workshop to review and authorize outside model assistance.');return}
  const controller=new AbortController()
  lock.current=controller;setBusy(true);onBusyChange(true);setStatus('');setApproval(null)
  try{
   const response=await fetch('/api/eight/dev',{method:'POST',headers:headers(),body:JSON.stringify(model?{command,mode:'assisted-draft',approvedExternal:true}:{command}),signal:controller.signal})
   const result=await response.json()
   if(!response.ok||typeof result.message!=='string')throw Error(result.error||'Eight did not confirm a result.')
   if(controller.signal.aborted)return
   const operationsLinks=Array.isArray(result.operationsLinks)?[...new Set<EightWorkshopPath>(result.operationsLinks.flatMap((href:unknown)=>EIGHT_WORKSHOPS.filter(w=>w.href===href).map(w=>w.href)))].slice(0,3):undefined
   setTurns(previous=>[...previous,{role:'user',content:command},{role:'eight',content:result.message,codeBlocks:Array.isArray(result.codeBlocks)?result.codeBlocks:undefined,operationsLinks}])
   if(result.jobPublishing==='bridger'||result.jobPublishing==='agent')setPublishing(result.jobPublishing)
   setInput('');setAssisted(false)
   const destination=EIGHT_WORKSHOPS.find(w=>w.href===result.navigate)
   if(activeRef.current&&destination)router.push(destination.href)
   else if(activeRef.current)requestAnimationFrame(()=>{if(activeRef.current)end.current?.scrollIntoView({block:'nearest'})})
  }catch(error){if(!controller.signal.aborted)setStatus(error instanceof Error?error.message:'Eight is unavailable.')}
  finally{if(lock.current===controller){lock.current=null;if(!controller.signal.aborted){setBusy(false);onBusyChange(false)}}}
 }
 return <section className={styles.console+' '+chat.chat+' '+chat.primary+' flex flex-col'} data-flame-chat-surface="eight" aria-label="Eight workspace conversation" data-eight-primary-console>
  <FlameChatIdentity name="Eight" detail="A Time · Principal Flame"/>
  <div className={chat.scroll} data-flame-reading-channel aria-label="Eight conversation" aria-live="polite">
  <EightOperationsSignal active={active} onReview={()=>{if(!busy){setAssisted(false);setApproval(null);setInput('What did you learn?');field.current?.focus()}}}/>
   <div className={chat.log}>
    {turns.length?turns.map((turn,index)=><article key={index} data-eight-role={turn.role} className={turn.role==='user'?chat.bubble:chat.reply} data-flame-record={turn.role}>
     <p className={chat.speaker}>{turn.role==='user'?'You':'Eight'}</p><p className="whitespace-pre-wrap break-words">{turn.content}</p>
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
  {operator===true&&<div className={styles.composerMode}>
   <button type="button" aria-pressed={assisted} disabled={busy} onClick={()=>{setAssisted(value=>!value);setApproval(null);field.current?.focus()}}>Assisted draft</button>
   <span>{assisted?'Draft, analyse, or write code. You approve before sending.':'Native tools stay inside Weave.'}</span>
  </div>}
  {approval&&operator===true&&<section aria-label="Approve assisted draft" className={styles.draftApproval}>
   <strong>Share only this message with the external model?</strong>
   <p>Eight sends no previous chat or workshop records. Remove passwords and private client details. The result is a draft, not a live action.</p>
   <p className="line-clamp-3 whitespace-pre-wrap break-words">{approval}</p>
   <div className={styles.signalActions}>
    <button type="button" onClick={()=>void send(approval)}>Approve this message</button>
    <button type="button" onClick={()=>{setApproval(null);field.current?.focus()}}>Cancel</button>
   </div>
  </section>}
  <FlameChatComposer label="Message Eight" sendLabel="Send message to Eight" field={field} draft={input} onChange={value=>{setInput(value);setApproval(null)}} onSend={()=>void send()} busy={busy}
   toolsOpen={tools} onToggleTools={()=>setTools(open=>!open)} tools={<>
    <p className={chat.toolHeading}>Tools &amp; workshops</p>
    <p className={styles.secondary}>{operator===true?'Appointed operator · native inspection available':operator===false?'Workshop guidance · development tools require appointment':'Checking workshop access…'}</p>
    {operator===true&&<><button type="button" className={chat.chip+' my-2'} disabled={busy} onClick={()=>{setAssisted(false);setApproval(null);setInput('check company operations');setTools(false);field.current?.focus()}}>Prepare operating brief</button><button type="button" className={chat.chip+' my-2'} onClick={()=>{setPublishing('bridger');setTools(false)}}>Post jobs with Eight</button></>}
    <Link href={liveConversationHref} className={chat.chip+' my-2'}>Start or join a live conversation</Link>
    <nav aria-label="A Time workshops" className={styles.stations}>
     {EIGHT_WORKSHOPS.map(workshop=><Link key={workshop.id} href={workshop.href}><span><strong>{workshop.label}</strong><small>{workshop.detail}</small></span><ArrowUpRight aria-hidden="true" size={16}/></Link>)}
    </nav>
   </>}/>
 </section>
}
