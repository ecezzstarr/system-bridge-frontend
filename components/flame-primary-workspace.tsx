'use client'

import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {EightPrimaryConsole} from '@/components/eight-primary-console'
import {RiverModelBoard} from '@/components/river-model-board'
import {FLAME_MODEL_BOARD,FLAME_BOARD_OPEN,allowedFlameModels,defaultFlameModel,type FlameModel} from '@/lib/flame-model-board'
import {EIGHT_WORKSPACE_OPEN} from '@/lib/eight-workshop-directory'
import {ECHO_WORKSPACE_OPEN} from '@/lib/echo-workspace'
import styles from './flame-primary-workspace.module.css'
import {LayoutGrid,ChevronDown} from 'lucide-react'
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
 const [showTools,setShowTools]=useState(false)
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
  <div ref={root} data-flame-primary-workspace={role} data-active-flame={activeFlame} data-weave-machine-processing={busy?'true':'false'} data-flame-spatial-active={!showTools?'true':'false'} data-weave-workspace-standard="department" className={styles.workspace+(isAdmin?' '+styles.operations:'')}>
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
   {!showTools&&<FlameMachineRack allowed={allowed} selected={activeFlame} busy={busy} onSelect={selectFlame}/>}
   <div data-flame-databoard={activeFlame} className={styles.flamePanel}>
    {selected===null?<p className="p-3 text-sm" role="status">Opening Flame…</p>:
     activeFlame==='eight'?<EightPrimaryConsole draft={eightDraft} setDraft={setEightDraft} onBusyChange={setBusy}/>:
     activeFlame==='river'?<RiverModelBoard draft={riverDraft} setDraft={setRiverDraft} onBusyChange={setBusy}/>:
     <PersonalFlame primary={!standalone} onBusyChange={setBusy}
      echoSession={{talk:echoTalk,talkDraft:echoTalkDraft,setTalk:setEchoTalk,setTalkDraft:setEchoTalkDraft}}/>}
   </div>
   {children&&<div className={styles.workspaceTools}>
    <button data-weave-machine-dock type="button" aria-expanded={showTools} aria-controls={toolsId} onClick={()=>setShowTools(open=>!open)}
     className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
     <LayoutGrid size={17} aria-hidden="true"/><span>{showTools?'Hide workshop tools':isAdmin?'Open workshop directory':'Other workshop tools'}</span><ChevronDown size={17} aria-hidden="true"/>
    </button>
    <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>{showTools&&children}</div>
   </div>}
  </div>
 </div>
}
