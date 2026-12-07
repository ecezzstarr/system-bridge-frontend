'use client'

import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {getClientToken} from '@/lib/client-auth'
import type {FlameHumanContact} from '@/lib/flame-human-contact'

type Message={id:string;userId?:string;sender_type?:string;content:string}
function headers(){
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
export function FlameContactThread({contact,ownerId}:{contact:FlameHumanContact&{thread:NonNullable<FlameHumanContact['thread']>};ownerId:string}){
 const [messages,setMessages]=useState<Message[]>([])
 const [draft,setDraft]=useState('')
 const [status,setStatus]=useState('Loading human conversation…')
 const [busy,setBusy]=useState(false)
 const lock=useRef(false)
 const {endpoint,position}=contact.thread
 useEffect(()=>{
  const controller=new AbortController()
  let reading=false
  async function refresh(){
   if(reading||lock.current||document.visibilityState!=='visible')return
   reading=true
   try{
    const r=await fetch(`${endpoint}?position=${encodeURIComponent(position)}`,{headers:headers(),cache:'no-store',signal:controller.signal})
    const b=await r.json()
    if(!r.ok||!Array.isArray(b.messages))throw Error()
    if(!controller.signal.aborted&&!lock.current){setMessages(b.messages);setStatus(previous=>previous==='Loading human conversation…'||previous==='The human conversation could not be loaded.'?'':previous)}
   }catch{if(!controller.signal.aborted)setStatus('The human conversation could not be loaded.')}
   finally{reading=false}
  }
  void refresh()
  const timer=setInterval(()=>void refresh(),8000)
  return()=>{controller.abort();clearInterval(timer)}
 },[endpoint,position])
 async function send(){
  const content=draft.trim()
  if(!content||lock.current)return
  lock.current=true;setBusy(true);setStatus('')
  try{
   const r=await fetch(endpoint,{method:'POST',headers:headers(),body:JSON.stringify({position,content})})
   const b=await r.json()
   if(!r.ok||!b.success||!b.message?.id)throw Error(b.error||'Message was not confirmed.')
   setMessages(previous=>previous.some(m=>m.id===b.message.id)?previous:[...previous,b.message]);setDraft('');setStatus('Message sent to the human thread.')
  }catch{setStatus('Send not confirmed. Check the thread before trying again. Your draft is still here.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <>
  <p className="text-xs text-muted-foreground">Messages here go to people on this authorized thread, not to Echo. Nothing from your Flame chat is copied.</p>
  <div className="max-h-52 space-y-2 overflow-auto py-2" aria-label="Human conversation" aria-live="polite">
   {messages.map(m=><p className="whitespace-pre-wrap break-words rounded-lg border border-border p-2 text-sm" key={m.id}><strong>{m.userId===ownerId||m.sender_type==='client'?'You':'Weave staff'}: </strong>{m.content}</p>)}
  </div>
  <form onSubmit={e=>{e.preventDefault();void send()}} className="flex flex-wrap items-end gap-2">
   <textarea aria-label="Message for Weave staff" rows={2} maxLength={4000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)} className="min-w-[12rem] flex-1 rounded-lg border border-border bg-background p-2 text-base"/>
   <button type="submit" disabled={busy||!draft.trim()} className="min-h-11 rounded-lg border border-border px-3 text-sm">Send to Weave staff</button>
  </form>
  <p role="status" className="mt-1 text-xs text-muted-foreground">{status}</p>
  <Link href={contact.href} className="mt-2 inline-block text-xs underline">Open full human thread</Link>
 </>
}
