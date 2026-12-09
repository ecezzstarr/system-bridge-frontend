'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {EightOperationsSignal} from '@/components/eight-operations-signal'
import {ArrowUpRight} from 'lucide-react'
import {EIGHT_DRAFT_CONTEXT_LIMIT,type EightDraftApproval} from '@/lib/eight-draft-context'
import {getClientToken} from '@/lib/client-auth'
import {EIGHT_WORKSHOPS,EIGHT_WORKSPACE_OPEN} from '@/lib/eight-workshop-directory'
import {liveConversationHref,liveConversationIntent} from '@/lib/flame-live-conversations'
import styles from './flame-primary-workspace.module.css'
import {useFlameAvailability} from '@/components/use-flame-availability'
import {FlameChatComposer,FlameChatIdentity,flameChatStyles as chat} from '@/components/flame-chat-ui'

type Turn={role:'user'|'eight';content:string;codeBlocks?:{id:string;filename:string;code:string}[]}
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
 const [approval,setApproval]=useState<EightDraftApproval|null>(null)
 const [excerpt,setExcerpt]=useState<string|null>(null)
 const [tools,setTools]=useState(false)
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
   .then(async response=>{const data=await response.json();if(!response.ok)throw Error();if(!controller.signal.aborted){setOperator(data.operator===true);setTurns(Array.isArray(data.history)?data.history:[])}})
   .catch(()=>{if(!controller.signal.aborted)setStatus('Eight’s history is unavailable. You can still open a workshop below.')})
  return ()=>{controller.abort();lock.current?.abort()}
 },[])
 useEffect(()=>{
  if(!active)return
  const focus=()=>field.current?.focus()
  window.addEventListener(EIGHT_WORKSPACE_OPEN,focus)
  return ()=>window.removeEventListener(EIGHT_WORKSPACE_OPEN,focus)
 },[active])
 async function send(approved?:EightDraftApproval){
  const command=approved?.command??input.trim()
  const model=assisted&&operator===true
  if(!activeRef.current||!command||lock.current)return
  if(model&&!approved){setApproval({command,context:excerpt?.trim()??''});return}
  if(approved&&(!model||approval!==approved||approved.command!==input.trim()||approved.context!==(excerpt?.trim()??'')))return
  if(!model&&liveConversationIntent(command)){router.push(liveConversationHref);return}
  if(!model&&/^advanced\s*:/i.test(command)){setStatus('Open Code Workshop to review and authorize outside model assistance.');return}
  const controller=new AbortController()
  lock.current=controller;setBusy(true);onBusyChange(true);setStatus('');setApproval(null)
  try{
   const response=await fetch('/api/eight/dev',{method:'POST',headers:headers(),body:JSON.stringify(model?{command,mode:'assisted-draft',approvedExternal:true,...(approved?.context?{draftContext:approved.context}:{})}:{command}),signal:controller.signal})
   const result=await response.json()
   if(!response.ok||typeof result.message!=='string')throw Error(result.error||'Eight did not confirm a result.')
   if(controller.signal.aborted)return
   setTurns(previous=>[...previous,{role:'user',content:command},{role:'eight',content:result.message,codeBlocks:Array.isArray(result.codeBlocks)?result.codeBlocks:undefined}])
   setInput('');setAssisted(false);setExcerpt(null)
   const destination=EIGHT_WORKSHOPS.find(w=>w.href===result.navigate)
   if(activeRef.current&&destination)router.push(destination.href)
   else if(activeRef.current)requestAnimationFrame(()=>{if(activeRef.current)end.current?.scrollIntoView({block:'nearest'})})
  }catch(error){if(!controller.signal.aborted)setStatus(error instanceof Error?error.message:'Eight is unavailable.')}
  finally{if(lock.current===controller){lock.current=null;if(!controller.signal.aborted){setBusy(false);onBusyChange(false)}}}
 }
 return <section className={styles.console+' '+chat.chat+' '+chat.primary+' flex flex-col'} aria-label="Eight workspace conversation" data-eight-primary-console>
  <FlameChatIdentity name="Eight" detail="A Time · Principal Flame"/>
  <div className={chat.scroll} aria-label="Eight conversation" aria-live="polite">
  <EightOperationsSignal active={active} onReview={()=>{if(!busy){setAssisted(false);setApproval(null);setExcerpt(null);setInput('What did you learn?');field.current?.focus()}}}/>
   <div className={chat.log}>
    {turns.length?turns.map((turn,index)=><article key={index} data-eight-role={turn.role} className={turn.role==='user'?chat.bubble:chat.reply}>
     <p className={chat.speaker}>{turn.role==='user'?'You':'Eight'}</p><p className="whitespace-pre-wrap break-words">{turn.content}</p>
     {turn.codeBlocks?.filter(block=>block.code&&!turn.content.includes(block.code)).map(block=><details key={block.id} className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold">{block.filename}</summary>
      <pre className="mt-2 whitespace-pre-wrap break-all text-xs">{block.code}</pre>
     </details>)}
     {turn.role==='eight'&&operator===true&&turn.content&&<button type="button" disabled={busy}
      className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-4"
      onClick={()=>{setAssisted(true);setApproval(null);setExcerpt(turn.content.slice(0,EIGHT_DRAFT_CONTEXT_LIMIT));field.current?.focus()}}>
       Follow up on this reply
     </button>}
    </article>):<div className={chat.empty} data-flame-getting-started><h3>What would you like to do?</h3><p className="mt-2">Ask Eight about a release, name a workshop, or describe the Flame you want to develop.</p>
     {operator===true&&<div className={chat.starters} aria-label="Prepare an Eight request">
      {[['Inspect release','check production status'],['What can Eight do?','what can eight do']].map(([label,command])=><button key={label} type="button" disabled={busy} className={chat.chip} onClick={()=>{setInput(command);field.current?.focus()}}>{label}</button>)}
     </div>}
     <p className={chat.startHint}>Type below, or use the plus button to find a workshop.</p>
    </div>}
    <p role="status" className={styles.secondary}>{busy?'Eight is working…':status}</p>
    <div ref={end}/>
   </div>
  </div>
  {operator===true&&<div className={styles.composerMode}>
   <button type="button" aria-pressed={assisted} disabled={busy} onClick={()=>{setAssisted(value=>!value);setApproval(null);setExcerpt(null);field.current?.focus()}}>Assisted draft</button>
   <span>{assisted?'Draft, analyse, or write code. You approve before sending.':'Native tools stay inside Weave.'}</span>
  </div>}
  {assisted&&excerpt!==null&&operator===true&&<details open={!approval} className={styles.draftApproval}>
   <summary className="cursor-pointer font-semibold">Selected excerpt for this follow-up</summary>
   <p>Use only the part you want Eight to revise. The rest of your chats and workshop records stay out.</p>
   <textarea aria-label="Selected excerpt for Eight" className="mt-2 block min-h-20 w-full rounded border border-border bg-background p-2 text-sm"
    maxLength={EIGHT_DRAFT_CONTEXT_LIMIT} value={excerpt} disabled={busy} onChange={e=>{setExcerpt(e.target.value);setApproval(null)}}/>
   <button type="button" className="min-h-11 underline" disabled={busy} onClick={()=>{setExcerpt(null);setApproval(null)}}>Remove excerpt</button>
  </details>}
  {approval&&operator===true&&<section aria-label="Approve assisted draft" className={styles.draftApproval}>
   <strong>{approval.context?'Share this request and selected excerpt with the external model?':'Share only this message with the external model?'}</strong>
   <p>No other chat or workshop records are included. Remove private details. This will not take any live action.</p>
   <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words">{approval.command}</p>
   {approval.context&&<details open><summary className="cursor-pointer font-semibold">Exact excerpt to share</summary>
    <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words">{approval.context}</p></details>}
   <div className={styles.signalActions}>
    <button type="button" onClick={()=>void send(approval)}>Approve this message</button>
    <button type="button" onClick={()=>{setApproval(null);field.current?.focus()}}>Cancel</button>
   </div>
  </section>}
  <FlameChatComposer label="Message Eight" sendLabel="Send message to Eight" field={field} draft={input} onChange={value=>{setInput(value);setApproval(null)}} onSend={()=>void send()} busy={busy}
   toolsOpen={tools} onToggleTools={()=>setTools(open=>!open)} tools={<>
    <p className={chat.toolHeading}>Tools &amp; workshops</p>
    <p className={styles.secondary}>{operator===true?'Appointed operator · native inspection available':operator===false?'Workshop guidance · development tools require appointment':'Checking workshop access…'}</p>
    <Link href={liveConversationHref} className={chat.chip+' my-2'}>Start or join a live conversation</Link>
    <nav aria-label="A Time workshops" className={styles.stations}>
     {EIGHT_WORKSHOPS.map(workshop=><Link key={workshop.id} href={workshop.href}><span><strong>{workshop.label}</strong><small>{workshop.detail}</small></span><ArrowUpRight aria-hidden="true" size={16}/></Link>)}
    </nav>
   </>}/>
 </section>
}
