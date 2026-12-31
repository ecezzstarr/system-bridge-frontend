'use client'

import Link from 'next/link'
import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {EightPrimaryConsole} from '@/components/eight-primary-console'
import {RiverModelBoard} from '@/components/river-model-board'
import {FLAME_MODEL_BOARD,FLAME_BOARD_OPEN,allowedFlameModels,defaultFlameModel,type FlameModel} from '@/lib/flame-model-board'
import {EIGHT_WORKSPACE_OPEN} from '@/lib/eight-workshop-directory'
import {ECHO_WORKSPACE_OPEN} from '@/lib/echo-workspace'
import styles from './flame-primary-workspace.module.css'
import {LayoutGrid,ChevronDown,Boxes} from 'lucide-react'
import {FlameMachineRack} from '@/components/flame-machine-rack'
import {PersonalFlame} from '@/components/personal-flame'

type WorkspaceRole='agent'|'bridger'|'admin'|'client'
const departments:Record<string,string>={
 agent:'Stability · Agent',bridger:'Hope · Bridger',admin:'A Time · Administrations',client:'Dream Lovely · Client',
}
const hints:Record<FlameModel,string>={
 eight:'Review release evidence, study records or prepare work in A Time.',
 echo:'Talk through an idea or use the tools of your department.',
 river:'Understand a Weave service, role or operating procedure.',
}

/** Only one operator is mounted. Each model keeps its own databoard. */
export function FlamePrimaryWorkspace({role,children}:{role?:WorkspaceRole;children?:ReactNode}){
 const {user,isAuthenticated}=useAuth()
 if(!isAuthenticated||!user?.id||(role&&user.role!==role))return null
 const position=user.role||'member'
 return <PrimarySession key={user.id+':'+position} role={position} owner={user.id} standalone={!role}>{children}</PrimarySession>
}

function PrimarySession({role,owner,children,standalone}:{role:string;owner:string;children:ReactNode;standalone:boolean}){
 const [view,setView]=useState<'conversation'|'instruments'|'workshops'>('conversation')
 const showTools=view==='workshops'
 const showInstruments=view==='instruments'
 const [selected,setSelected]=useState<FlameModel|null>(null)
 const [busy,setBusy]=useState(false)
 const [eightDraft,setEightDraft]=useState('')
 const [riverDraft,setRiverDraft]=useState('')
 const [echoTalk,setEchoTalk]=useState(false)
 const [echoTalkDraft,setEchoTalkDraft]=useState('')
 const allowed=allowedFlameModels(role)
 const pref='weave.flame-model:'+owner+':'+role
 const activeFlame=selected??defaultFlameModel(role)
 const isAdmin=role==='admin'
 const toolsId=useId(),pickerId=useId(),modelDetail=useId(),instrumentsId=useId()
 const root=useRef<HTMLDivElement>(null)
 // The reading area uses the real space left by account chrome, not a
 // guessed subtraction for the decorative model rack. Keep the composer
 // reachable on short screens and allow ordinary scrolling when necessary.
 useEffect(()=>{
  const element=root.current
  if(!element)return
  let frame=0
  const measure=()=>{
   cancelAnimationFrame(frame)
   frame=requestAnimationFrame(()=>{
    const top=element.getBoundingClientRect().top+window.scrollY
    const height=Math.max(320,Math.floor((window.visualViewport?.height??window.innerHeight)-top-8))
    element.style.setProperty('--flame-workbench-height',height+'px')
   })
  }
  measure()
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
  const header=document.querySelector('.weave-header')
  if(header)observer?.observe(header)
  observer?.observe(element)
  window.addEventListener('resize',measure)
  window.visualViewport?.addEventListener('resize',measure)
  return()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('resize',measure)}
 },[])
 useEffect(()=>{
  try{
   const requested=standalone?new URLSearchParams(window.location.search).get('model'):null
   const saved=allowedFlameModels(role).includes(requested as FlameModel)?requested:sessionStorage.getItem(pref)
   setSelected(allowedFlameModels(role).includes(saved as FlameModel)?saved as FlameModel:defaultFlameModel(role))
  }catch{setSelected(defaultFlameModel(role))}
 },[pref,role,standalone])
 function selectFlame(flame:FlameModel){
  if(busy||!allowed.includes(flame))return
  setSelected(flame)
  try{sessionStorage.setItem(pref,flame)}catch{/* The current board still changes. */}
 }
 useEffect(()=>{
  const focus=()=>{
   setView('conversation')
   requestAnimationFrame(()=>{
    if(activeFlame==='echo'){window.dispatchEvent(new Event(ECHO_WORKSPACE_OPEN));return}
    if(activeFlame==='eight'){window.dispatchEvent(new Event(EIGHT_WORKSPACE_OPEN));return}
    root.current?.querySelector<HTMLTextAreaElement>('[data-flame-composer-input]')?.focus()
   })
  }
  window.addEventListener(FLAME_BOARD_OPEN,focus)
  return()=>window.removeEventListener(FLAME_BOARD_OPEN,focus)
 },[activeFlame])
 return <div className={styles.workbench}>
  <div ref={root} data-flame-primary-workspace={role} data-active-flame={activeFlame} data-weave-machine-processing={busy?'true':'false'} data-flame-spatial-active={showInstruments?'true':'false'} data-flame-view={view} data-weave-workspace-standard="department" className={styles.workspace+(isAdmin?' '+styles.operations:'')}>
   <div className={styles.commandRail}>
    <header className={styles.frontage}>
     <span className={styles.signalBar} aria-hidden="true"/>
     <div className={styles.frontageText}><p className={styles.kicker}>{departments[role]??'Weave of Presence'}</p>
      <h1>{isAdmin?'Operations console':'Work with Flame'}</h1>
     </div>
    </header>
    <div className={styles.modelBar}>
     <label htmlFor={pickerId}>Flame model</label>
     <select id={pickerId} aria-describedby={modelDetail} value={activeFlame} disabled={busy}
      onChange={event=>selectFlame(event.target.value as FlameModel)}>
      {allowed.map(model=><option key={model} value={model}>{FLAME_MODEL_BOARD[model].name}</option>)}
     </select>
     <p id={modelDetail} className="sr-only">{hints[activeFlame]} Each model keeps its previous chats.</p>
    </div>
    <nav className={styles.workspaceTools} aria-label="Flame workspace instruments and workshops">
     {role==='agent'&&!standalone&&!busy&&<Link className={styles.secondaryAction} href="/agent/work#food" prefetch={false}><span>Food</span></Link>}
     <button type="button" aria-expanded={showInstruments} aria-controls={instrumentsId} disabled={busy}
      onClick={()=>setView(showInstruments?'conversation':'instruments')} className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
      <Boxes size={17} aria-hidden="true"/><span>{showInstruments?'Back to chat':'Flame instruments'}</span>
     </button>
     {children&&<button data-weave-machine-dock type="button" aria-expanded={showTools} aria-controls={toolsId} disabled={busy}
      onClick={()=>setView(showTools?'conversation':'workshops')} className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
      <LayoutGrid size={17} aria-hidden="true"/><span>{showTools?'Hide workshop tools':isAdmin?'Open workshop directory':'Other workshop tools'}</span><ChevronDown size={17} aria-hidden="true"/>
     </button>}
     {!standalone&&!busy&&(role==='agent'||role==='bridger')&&<Link className={styles.secondaryAction} href="/weave/lifestyles/sunshine/presence#sunshine-entry-debt" data-returning-staff-entry="true" prefetch={false}><span>Returning staff package</span></Link>}
    </nav>
   </div>
   <div id={instrumentsId} className={styles.instrumentPanel} hidden={!showInstruments}>
    {showInstruments&&<FlameMachineRack allowed={allowed} selected={activeFlame} busy={busy} onSelect={selectFlame}/>}
   </div>
   <div data-flame-databoard={activeFlame} className={styles.flamePanel} hidden={view!=='conversation'}>
    {selected===null?<p className="p-3 text-sm" role="status">Opening Flame…</p>:
     activeFlame==='eight'?<EightPrimaryConsole draft={eightDraft} setDraft={setEightDraft} onBusyChange={setBusy}/>:
     activeFlame==='river'?<RiverModelBoard draft={riverDraft} setDraft={setRiverDraft} onBusyChange={setBusy}/>:
     <PersonalFlame primary={!standalone} onBusyChange={setBusy}
      echoSession={{talk:echoTalk,talkDraft:echoTalkDraft,setTalk:setEchoTalk,setTalkDraft:setEchoTalkDraft}}/>}
   </div>
   {view==='conversation'&&<button type="button" className={styles.keyboardReturn} onClick={()=>document.getElementById(pickerId)?.focus()}>Return to Flame controls</button>}
   {children&&<div id={toolsId} hidden={!showTools} className={styles.manualPanel} data-flame-manual-tools={role}>{showTools&&children}</div>}
  </div>
 </div>
}
