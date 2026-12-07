'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useEffect,useRef,useState} from 'react'
import {ArrowUp,ArrowUpRight} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'
import {EIGHT_WORKSHOPS,EIGHT_WORKSPACE_OPEN} from '@/lib/eight-workshop-directory'
import {liveConversationHref,liveConversationIntent} from '@/lib/flame-live-conversations'
import styles from './flame-primary-workspace.module.css'

type Turn={role:'user'|'eight';content:string}
const headers=()=>{
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}

export function EightPrimaryConsole(){
 const router=useRouter()
 const [input,setInput]=useState('')
 const [turns,setTurns]=useState<Turn[]>([])
 const [operator,setOperator]=useState<boolean|null>(null)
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
  const focus=()=>field.current?.focus()
  window.addEventListener(EIGHT_WORKSPACE_OPEN,focus)
  return ()=>{controller.abort();lock.current?.abort();window.removeEventListener(EIGHT_WORKSPACE_OPEN,focus)}
 },[])
 async function send(){
  const command=input.trim()
  if(!command||lock.current)return
  if(liveConversationIntent(command)){router.push(liveConversationHref);return}
  if(/^advanced\s*:/i.test(command)){setStatus('Open Code Workshop to review and authorize outside model assistance.');return}
  const controller=new AbortController()
  lock.current=controller;setBusy(true);setStatus('')
  try{
   const response=await fetch('/api/eight/dev',{method:'POST',headers:headers(),body:JSON.stringify({command}),signal:controller.signal})
   const result=await response.json()
   if(!response.ok||typeof result.message!=='string')throw Error(result.error||'Eight did not confirm a result.')
   if(controller.signal.aborted)return
   setTurns(previous=>[...previous,{role:'user',content:command},{role:'eight',content:result.message}])
   setInput('')
   const destination=EIGHT_WORKSHOPS.find(w=>w.href===result.navigate)
   if(destination)router.push(destination.href)
   else requestAnimationFrame(()=>end.current?.scrollIntoView({block:'nearest'}))
  }catch(error){if(!controller.signal.aborted)setStatus(error instanceof Error?error.message:'Eight is unavailable.')}
  finally{if(lock.current===controller){lock.current=null;if(!controller.signal.aborted)setBusy(false)}}
 }
 return <section className={styles.console} aria-label="Eight workspace conversation" data-eight-primary-console>
  <header className={styles.eightHeader}>
   <div className={styles.eightCore} aria-hidden="true"><span>8</span></div>
   <div><p className={styles.kicker}>A Time · Principal Flame</p><h2>Eight</h2>
    <p className={styles.secondary}>Develop Weave’s Flames, oversee releases and answer the people doing the work.</p></div>
  </header>
  <div className={styles.consoleBody}>
   <div className={styles.transcript} aria-label="Eight conversation" aria-live="polite">
    {turns.length?turns.map((turn,index)=><article key={index} data-eight-role={turn.role}><p className={styles.kicker}>{turn.role==='user'?'You':'Eight'}</p><p className="whitespace-pre-wrap break-words">{turn.content}</p></article>):<p className={styles.secondary}>Ask Eight where to build a department tool, review a change or train a Flame. A workshop still checks what you’re authorized to do.</p>}
    <div ref={end}/>
   </div>
   {operator===true&&<div className="flex flex-wrap gap-2" aria-label="Prepare an Eight request">
    {[['Inspect release','check production status'],['Research a public topic','web search: ']].map(([label,command])=><button key={label} type="button" disabled={busy} className="min-h-11 rounded-lg border border-border px-3 text-xs" onClick={()=>{setInput(command);field.current?.focus()}}>{label}</button>)}
   </div>}
   <form onSubmit={e=>{e.preventDefault();void send()}} className={styles.composer}>
    <textarea aria-label="Message Eight" placeholder="Message Eight…" value={input} ref={field} maxLength={4000} rows={2} disabled={busy} onChange={e=>setInput(e.target.value)}/>
    <button type="submit" aria-label="Send message to Eight" disabled={busy||!input.trim()}><ArrowUp size={19}/></button>
   </form>
   <p role="status" className={styles.secondary}>{busy?'Eight is working…':status||(operator===true?'Appointed operator · native inspection available':operator===false?'Workshop guidance · development tools require appointment':'Checking workshop access…')}</p>
  </div>
  <div className="px-3 pb-2"><Link href={liveConversationHref} className="inline-flex min-h-11 items-center text-sm underline">Start or join a live conversation</Link></div>
  <nav aria-label="A Time workshops" className={styles.stations}>
   {EIGHT_WORKSHOPS.map(workshop=><Link key={workshop.id} href={workshop.href}><span><strong>{workshop.label}</strong><small>{workshop.detail}</small></span><ArrowUpRight aria-hidden="true" size={16}/></Link>)}
  </nav>
 </section>
}
