'use client'

import {useId,useRef,useState,type KeyboardEvent,type ReactNode} from 'react'
import {WEAVE_ENTRY_COPY} from '@/lib/weave-entry-copy'
import {useAuth} from '@/lib/auth-provider'
import {EightPrimaryConsole} from '@/components/eight-primary-console'
import styles from './flame-primary-workspace.module.css'
import {InlineLiveSound,PersonalFlame} from '@/components/personal-flame'

type WorkspaceRole='agent'|'bridger'|'admin'|'client'
const departments:Record<WorkspaceRole,string>={
  agent:'Stability · Agent',
  bridger:'Hope · Bridger',
  admin:'A Time · Administrations',
  client:'Dream Lovely · Client',
}

/** One visible Flame at a time. Manual tools remain opt-in. */
export function FlamePrimaryWorkspace({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const {user,isAuthenticated}=useAuth()
  if(!isAuthenticated||!user?.id||user.role!==role)return null
  return <PrimarySession key={user.id+':'+role} role={role}>{children}</PrimarySession>
}

function PrimarySession({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const [showTools,setShowTools]=useState(false)
  const [selected,setSelected]=useState<'eight'|'echo'>('eight')
  const [echoVisited,setEchoVisited]=useState(false)
  const eightTab=useRef<HTMLButtonElement>(null)
  const echoTab=useRef<HTMLButtonElement>(null)
  const tabId=useId()
  const isAdmin=role==='admin'
  const activeFlame=isAdmin?selected:'echo'
  const toolsId=useId()
  function selectFlame(flame:'eight'|'echo'){
    if(flame==='echo')setEchoVisited(true)
    setSelected(flame)
  }
  function moveTab(event:KeyboardEvent<HTMLButtonElement>){
    const next=event.key==='Home'?'eight':event.key==='End'?'echo':
      event.key==='ArrowLeft'||event.key==='ArrowRight'?(selected==='eight'?'echo':'eight'):null
    if(!next)return
    event.preventDefault()
    selectFlame(next)
    ;(next==='eight'?eightTab:echoTab).current?.focus()
  }
  return <div className="mx-auto w-full min-w-0 max-w-5xl px-2 pb-6 pt-3 sm:px-5">
   <div data-flame-primary-workspace={role} data-active-flame={activeFlame} data-weave-workspace-standard="department" className={styles.workspace+(isAdmin?' '+styles.operations:'')}>
    <header className={styles.frontage}>
      <span className={styles.signalBar} aria-hidden="true"/>
      <div className={styles.frontageText}><p className={styles.kicker}>{departments[role]}</p>
      <h1>{isAdmin?'Operations console':'Work with Flame'}</h1>
      <p className={styles.frontageHint}>{isAdmin&&activeFlame==='echo'?WEAVE_ENTRY_COPY.admin.echoPrompt:WEAVE_ENTRY_COPY[role].prompt}</p></div>
      <InlineLiveSound/>
    </header>
    {isAdmin?<>
      <div role="tablist" aria-label="Choose a Flame" className={styles.flameSwitcher}>
        <button ref={eightTab} type="button" role="tab" id={tabId+'-eight-tab'} aria-controls={tabId+'-eight'}
          aria-selected={selected==='eight'} tabIndex={selected==='eight'?0:-1} onClick={()=>selectFlame('eight')} onKeyDown={moveTab}>
          <strong>Eight</strong><span>Code and releases</span>
        </button>
        <button ref={echoTab} type="button" role="tab" id={tabId+'-echo-tab'} aria-controls={tabId+'-echo'}
          aria-selected={selected==='echo'} tabIndex={selected==='echo'?0:-1} onClick={()=>selectFlame('echo')} onKeyDown={moveTab}>
          <strong>Echo</strong><span>People and conversations</span>
        </button>
      </div>
      <div role="tabpanel" id={tabId+'-eight'} aria-labelledby={tabId+'-eight-tab'} hidden={selected!=='eight'} className={styles.flamePanel}>
        <EightPrimaryConsole active={selected==='eight'}/>
      </div>
      <div role="tabpanel" id={tabId+'-echo'} aria-labelledby={tabId+'-echo-tab'} hidden={selected!=='echo'} className={styles.flamePanel}>
        {echoVisited&&<PersonalFlame primary active={selected==='echo'}/>}
      </div>
    </>:<PersonalFlame primary/>}
    <div className={styles.workspaceTools}>
      <button type="button" aria-expanded={showTools} aria-controls={toolsId}
        onClick={()=>setShowTools(open=>!open)}
        className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
        {showTools?'Hide workshop tools':isAdmin?'Open workshop directory':'Other workshop tools'}
      </button>
      <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>
        {showTools&&children}
      </div>
    </div>
   </div>
  </div>
}
