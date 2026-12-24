'use client'

import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react'
import Link from 'next/link'
import {getWeaveSearchDirectory,isWeaveSearchRole} from '@/lib/weave-action-search'
import {useEnvironmentOrganizer} from '@/components/world/environment-organizer-provider'
import {useAuth} from '@/lib/auth-provider'
import {EightPrimaryConsole} from '@/components/eight-primary-console'
import {RiverModelBoard} from '@/components/river-model-board'
import {FLAME_MODEL_BOARD,FLAME_BOARD_OPEN,allowedFlameModels,defaultFlameModel,type FlameModel} from '@/lib/flame-model-board'
import {EIGHT_WORKSPACE_OPEN} from '@/lib/eight-workshop-directory'
import {ECHO_WORKSPACE_OPEN} from '@/lib/echo-workspace'
import styles from './flame-primary-workspace.module.css'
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
 const [showTools,setShowTools]=useState(false)
 const {isVisible,ready}=useEnvironmentOrganizer()
 const shortcutKey='weave.workshop:'+owner+':'+role
 const [shortcut,setShortcut]=useState('')
 const [storageError,setStorageError]=useState(false)
 // A local preference is never a destination or an access grant. Resolve it
 // against the current position and the live visibility rules on every visit.
 useEffect(()=>{
  if(!standalone)try{setShortcut(localStorage.getItem(shortcutKey)||'')}catch{/* optional device preference */}
 },[shortcutKey,standalone])
 const workshops=useMemo(()=>!standalone&&ready&&(shortcut||showTools)&&isWeaveSearchRole(role)?
  getWeaveSearchDirectory(role).filter(door=>door.access==='available'&&door.href!=='/'+role+'/dashboard'&&
    /^\/(?!\/)[a-zA-Z0-9_/-]+$/.test(door.href)&&isVisible(door.href)).sort((a,b)=>a.title.localeCompare(b.title)):[],
 [standalone,ready,shortcut,showTools,role,isVisible])
 const saved=workshops.find(door=>door.href===shortcut)
 function chooseWorkshop(href:string){
  setShortcut(href)
  try{
   if(href)localStorage.setItem(shortcutKey,href)
   else localStorage.removeItem(shortcutKey)
   setStorageError(false)
  }catch{setStorageError(true)}
 }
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
 const toolsId=useId(),pickerId=useId(),modelDetail=useId()
 const root=useRef<HTMLDivElement>(null)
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
   if(activeFlame==='echo'){window.dispatchEvent(new Event(ECHO_WORKSPACE_OPEN));return}
   if(activeFlame==='eight'){window.dispatchEvent(new Event(EIGHT_WORKSPACE_OPEN));return}
   root.current?.querySelector<HTMLTextAreaElement>('[data-flame-composer-input]')?.focus()
  }
  window.addEventListener(FLAME_BOARD_OPEN,focus)
  return()=>window.removeEventListener(FLAME_BOARD_OPEN,focus)
 },[activeFlame])
 return <div className="mx-auto w-full min-w-0 max-w-5xl px-2 pb-3 pt-1 sm:px-5 sm:pt-3">
  {saved&&<Link href={saved.href} prefetch={false} className="mb-1 flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">Return to {saved.title}</Link>}
  <div ref={root} data-flame-primary-workspace={role} data-active-flame={activeFlame} data-weave-workspace-standard="department" className={styles.workspace+(isAdmin?' '+styles.operations:'')}>
   <header className={styles.frontage}>
    <span className={styles.signalBar} aria-hidden="true"/>
    <div className={styles.frontageText}><p className={styles.kicker}>{departments[role]??'Weave of Presence'}</p>
     <h1>{isAdmin?'Operations console':'Work with Flame'}</h1>
     <p className={styles.frontageHint}>{hints[activeFlame]}</p>
    </div>
   </header>
   <div className={styles.modelBar}>
    <label htmlFor={pickerId}>Flame model</label>
    <select id={pickerId} aria-describedby={modelDetail} value={activeFlame} disabled={busy}
     onChange={event=>selectFlame(event.target.value as FlameModel)}>
     {allowed.map(model=><option key={model} value={model}>{FLAME_MODEL_BOARD[model].name}</option>)}
    </select>
    <p id={modelDetail}>{FLAME_MODEL_BOARD[activeFlame].purpose}. Each model keeps its previous chats.</p>
   </div>
   <div data-flame-databoard={activeFlame} className={styles.flamePanel}>
    {selected===null?<p className="p-3 text-sm" role="status">Opening Flame…</p>:
     activeFlame==='eight'?<EightPrimaryConsole draft={eightDraft} setDraft={setEightDraft} onBusyChange={setBusy}/>:
     activeFlame==='river'?<RiverModelBoard draft={riverDraft} setDraft={setRiverDraft} onBusyChange={setBusy}/>:
     <PersonalFlame primary={!standalone} onBusyChange={setBusy}
      echoSession={{talk:echoTalk,talkDraft:echoTalkDraft,setTalk:setEchoTalk,setTalkDraft:setEchoTalkDraft}}/>}
   </div>
   {children&&<div className={styles.workspaceTools}>
    <button type="button" aria-expanded={showTools} aria-controls={toolsId} onClick={()=>setShowTools(open=>!open)}
     className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
     {showTools?'Hide workshop tools':isAdmin?'Open workshop directory':'Other workshop tools'}
    </button>
    <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>
      {showTools&&workshops.length>0&&<label className="mb-3 block text-sm font-medium">Keep a workshop on this dashboard
        <select className="mt-1 block min-h-11 w-full max-w-md rounded-xl border border-border bg-background px-2 text-base" value={saved?.href||''} onChange={e=>chooseWorkshop(e.target.value)}>
          <option value="">No shortcut</option>
          {workshops.map(door=><option key={door.href} value={door.href}>{door.title}</option>)}
        </select>
        <span className="text-xs text-muted-foreground" role="status">{storageError?'This browser could not save your preference.':'This device only. Your usual permissions still apply.'}</span>
      </label>}
      {showTools&&children}
    </div>
   </div>}
  </div>
 </div>
}
