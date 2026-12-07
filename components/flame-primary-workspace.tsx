'use client'

import {useId,useState,type ReactNode} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {PersonalFlame} from '@/components/personal-flame'

type WorkspaceRole='agent'|'bridger'|'admin'|'client'
const departments:Record<WorkspaceRole,string>={
  agent:'Stability',
  bridger:'Hope',
  admin:'A Time',
  client:'Dream Lovely',
}

/** The authorized account has one work conversation; the existing manual tools are opt-in. */
export function FlamePrimaryWorkspace({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const {user,isAuthenticated}=useAuth()
  if(!isAuthenticated||!user?.id||user.role!==role)return null
  return <PrimarySession key={user.id+':'+role} role={role}>{children}</PrimarySession>
}

function PrimarySession({role,children}:{role:WorkspaceRole;children:ReactNode}){
  const [showTools,setShowTools]=useState(false)
  const toolsId=useId()
  return <div data-flame-primary-workspace={role} className="mx-auto w-full max-w-4xl px-3 pb-6 text-foreground sm:px-6">
    <header className="px-1 pb-3 pt-4 sm:pb-4 sm:pt-6">
      <p className="text-[11px] font-semibold uppercase tracking-[.13em] text-primary">{departments[role]}</p>
      <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Work with Flame</h1>
    </header>
    <PersonalFlame primary/>
    <div className="mt-2 px-1">
      <button type="button" aria-expanded={showTools} aria-controls={toolsId}
        onClick={()=>setShowTools(open=>!open)}
        className="min-h-11 rounded px-2 text-xs font-medium text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        {showTools?'Hide workshop tools':'Other workshop tools'}
      </button>
      <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>
        {showTools&&children}
      </div>
    </div>
  </div>
}
