'use client'
import {useLayoutEffect,type FormEvent,type ReactNode,type RefObject} from 'react'
import {ArrowUp,Flame,Plus,UserRound} from 'lucide-react'
import {FlamePlaceSuggestions} from '@/components/flame-place-suggestions'
import {usePathname} from 'next/navigation'
import styles from './flame-chat-ui.module.css'

export function FlameChatIdentity({name,detail,tools,human=false,state}:{name:string;detail:string;tools?:ReactNode;human?:boolean;state?:'processing'|'blocked'|'ready'|'unverified'}){
 return <header className={styles.identity} data-flame-chat-state={state}>
  <span className={styles.mark} aria-hidden="true">{human?<UserRound size={17}/>:name==='Eight'?'8':<Flame size={17}/>}</span>
  <div><h2>{name}</h2><p>{detail}{state&&state!=='ready'?' · '+(state==='processing'?'Working':state==='blocked'?'Needs attention':'Connecting'):''}</p></div>
  {tools&&<div className={styles.identityTools}>{tools}</div>}
 </header>
}

export function FlameChatComposer({label,sendLabel='Send message',draft,onChange,onSend,busy,field,tools,toolsOpen=false,onToggleTools,maxLength=4000,placeSuggestions=false}:{
 label:string;sendLabel?:string;draft:string;onChange:(draft:string)=>void;onSend:()=>void;busy:boolean
 field:RefObject<HTMLTextAreaElement|null>;tools?:ReactNode;toolsOpen?:boolean;onToggleTools?:()=>void;maxLength?:number;placeSuggestions?:boolean
}){
 const pathname=usePathname()
 useLayoutEffect(()=>{
  const element=field.current
  if(!element)return
  element.style.height='0'
  element.style.height=Math.min(128,Math.max(44,element.scrollHeight))+'px'
 },[draft,field])
 function submit(event:FormEvent){
  event.preventDefault()
  if(!busy&&draft.trim())onSend()
 }
 return <div className={styles.composerDock} data-flame-chat-dock>
  {toolsOpen&&tools&&<div className={styles.toolTray} aria-label="Conversation tools">{tools}</div>}
  <form onSubmit={submit} className={styles.composer} data-flame-chat-composer>
   {onToggleTools&&<button type="button" className={styles.toolsButton} aria-label="Conversation tools" aria-expanded={toolsOpen} onClick={onToggleTools}><Plus size={20}/></button>}
   <textarea data-flame-composer-input rows={1} aria-label={label} placeholder={label+'…'} value={draft} onChange={e=>onChange(e.target.value)} disabled={busy} ref={field} maxLength={maxLength}/>
   <button type="submit" className={styles.send} aria-label={sendLabel} disabled={busy||!draft.trim()}><ArrowUp size={20}/></button>
  </form>
  {placeSuggestions&&<FlamePlaceSuggestions currentPath={pathname} draft={draft} disabled={busy||toolsOpen} onOpen={()=>onChange('')}/>}
 </div>
}

export const flameChatStyles=styles
