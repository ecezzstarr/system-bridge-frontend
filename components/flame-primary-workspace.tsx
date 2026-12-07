'use client'

import {useId,useState,type ReactNode} from 'react'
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

/** The authorized account has one work conversation; the existing manual tools are opt-in. */
export function FlamePrimaryWorkspace({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const {user,isAuthenticated}=useAuth()
  if(!isAuthenticated||!user?.id||user.role!==role)return null
  return <PrimarySession key={user.id+':'+role} role={role}>{children}</PrimarySession>
}

function PrimarySession({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const [showTools,setShowTools]=useState(false)
  const [showPersonal,setShowPersonal]=useState(false)
  const personalId=useId()
  const toolsId=useId()
  return <div className="mx-auto w-full max-w-5xl px-2 pb-6 pt-3 sm:px-5">
   <div data-flame-primary-workspace={role} data-weave-workspace-standard="department" className={styles.workspace}>
    <header className={styles.frontage}>
      <span className={styles.signalBar} aria-hidden="true"/>
      <div className={styles.frontageText}><p className={styles.kicker}>{departments[role]}</p>
      <h1>Work with Flame</h1>
      <p className={styles.frontageHint}>Tell {role==='admin'?'Eight':'Echo'} what you need, or name a workshop.</p></div>
      <InlineLiveSound/>
    </header>
    {role==='admin'?<EightPrimaryConsole/>:<PersonalFlame primary/>}
    {role==='admin'&&<div className="mt-2">
      <button type="button" aria-expanded={showPersonal} aria-controls={personalId}
        onClick={()=>setShowPersonal(open=>!open)} className="min-h-11 rounded px-2 text-xs text-muted-foreground underline underline-offset-4">
        {showPersonal?'Close Echo':'Personal Echo'}
      </button>
      <div id={personalId} hidden={!showPersonal}>{showPersonal&&<PersonalFlame primary/>}</div>
    </div>}
    <div className={styles.workspaceTools}>
      <button type="button" aria-expanded={showTools} aria-controls={toolsId}
        onClick={()=>setShowTools(open=>!open)}
        className={'min-h-11 focus-visible:outline-ring '+styles.secondaryAction}>
        {showTools?'Hide workshop tools':'Other workshop tools'}
      </button>
      <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>
        {showTools&&children}
      </div>
    </div>
   </div>
  </div>
}
