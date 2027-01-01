'use client'

import {useEffect,useRef,useState} from 'react'
import {riverNativeReply} from '@/lib/river-native-dialogue'
import {getClientToken} from '@/lib/client-auth'
import {notifyFlameUsage} from '@/components/flame-subscription'
import {FlameChatComposer,FlameChatIdentity,flameChatStyles as chat} from '@/components/flame-chat-ui'
import styles from './flame-primary-workspace.module.css'

type Turn={role:'user'|'assistant';content:string}
const headers=()=>{
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}

export function RiverModelBoard({draft,setDraft,onBusyChange}:{draft:string;setDraft:(value:string)=>void;onBusyChange:(busy:boolean)=>void}){
 const [turns,setTurns]=useState<Turn[]>([])
 const [ready,setReady]=useState<boolean|null>(null)
 const [nativeUnits,setNativeUnits]=useState<number|null>(null)
 const [units,setUnits]=useState(0)
 const [status,setStatus]=useState('')
 const [approval,setApproval]=useState<string|null>(null)
 const native=Boolean(approval&&riverNativeReply(approval))
 const available=ready===true||nativeUnits!==null
 const [busy,setBusy]=useState(false)
 const field=useRef<HTMLTextAreaElement>(null)
 const end=useRef<HTMLDivElement>(null)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>{
  const controller=new AbortController()
  fetch('/api/flame/river-board',{headers:headers(),cache:'no-store',signal:controller.signal})
   .then(async r=>{
    const data=await r.json()
    if(!r.ok)throw Error(data.error)
    if(!controller.signal.aborted){
     setTurns(data.messages||[])
     setReady(data.ready===true&&Number.isSafeInteger(data.units))
     setUnits(data.units)
     if(Number.isSafeInteger(data.nativeUnits))setNativeUnits(data.nativeUnits)
    }
   }).catch(e=>{if(!controller.signal.aborted){setReady(false);setStatus(e.message)}})
  return()=>{controller.abort();request.current?.abort()}
 },[])
 useEffect(()=>{end.current?.scrollIntoView({block:'nearest'})},[turns,approval])
 async function approve(){
  if(!approval||request.current||(native?nativeUnits===null:ready!==true))return
  const controller=new AbortController()
  request.current=controller;setBusy(true);onBusyChange(true);setStatus('')
  try{
   const r=await fetch('/api/flame/river-board',{method:'POST',headers:headers(),signal:controller.signal,
    body:JSON.stringify(native?{message:approval,mode:'procedure',allowProvider:false,units:nativeUnits}:{message:approval,allowProvider:true,units})})
   const data=await r.json()
   if(!r.ok||!Array.isArray(data.messages))throw Error(data.error||'River could not confirm a reply.')
   setTurns(data.messages);setDraft('');setApproval(null)
  }catch(e){if(!controller.signal.aborted)setStatus(e instanceof Error?e.message:'River could not reply.')}
  finally{
   request.current=null
   if(!controller.signal.aborted){setBusy(false);onBusyChange(false);notifyFlameUsage()}
  }
 }
 return <section className={styles.console+' '+chat.chat+' '+chat.primary+' flex flex-col'} data-flame-chat-surface="river" aria-label="River workspace conversation">
  <FlameChatIdentity name="River" detail="Flame · Company guidance"/>
  <div className={chat.scroll} data-flame-reading-channel aria-label="River conversation" aria-live="polite">
   <div className={chat.log}>
    {turns.length?turns.map((turn,i)=><article key={i} className={turn.role==='user'?chat.bubble:chat.reply} data-flame-record={turn.role}>
     <p className={chat.speaker}>{turn.role==='user'?'You':'River'}</p>
     <p className="whitespace-pre-wrap break-words">{turn.content}</p>
    </article>):<div className={chat.empty}><h3>What would you like to understand?</h3>
     <p className="mt-2">Talk with River about everyday questions or how a Weave service fits together. River explains; it does not make account changes.</p>
    </div>}
    {approval&&<section aria-label="Review River request" className={styles.draftApproval}>
     {native?<p>Use a native Flame reply and save this exchange in River history? This uses {nativeUnits} prepaid units and sends nothing to a model provider.</p>:
     <p>Send this message and recent River turns to its model provider? Echo and Eight chats are not shared. A successful reply uses {units} prepaid units.</p>}
     <p className="mt-1 whitespace-pre-wrap break-words">{approval}</p>
     <div className={styles.signalActions}>
      <button type="button" disabled={busy} onClick={()=>void approve()}>Send to River</button>
      <button type="button" disabled={busy} onClick={()=>setApproval(null)}>Cancel</button>
     </div>
    </section>}
    <p role="status" className={styles.secondary}>{busy?'River is preparing a reply…':status||(ready===null?'Opening River’s databoard…':ready?'':nativeUnits!==null?'The model provider is unavailable. River can still discuss everyday topics and explain supported Weave guidance.':'River is unavailable.')}</p>
    <div ref={end}/>
   </div>
  </div>
  <FlameChatComposer label="Message River" sendLabel="Review River message" draft={draft} field={field} busy={busy||!available}
   onChange={value=>{setDraft(value);setApproval(null);setStatus('')}} onSend={()=>{
    const message=draft.trim()
    if(riverNativeReply(message)?nativeUnits!==null:ready)setApproval(message)
    else setStatus('This question needs a model provider. No message was sent. Try a simpler question, such as “How can I organize my day?” or ask about a Weave role.')
   }}/>
 </section>
}
