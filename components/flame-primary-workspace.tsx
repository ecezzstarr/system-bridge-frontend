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
  return <div data-flame-primary-workspace={role} className="mx-auto w-full max-w-5xl px-2 pb-6 sm:px-4">
    <header className="px-1 pb-3 pt-4 sm:pb-4">
      <p className="text-xs font-semibold text-muted-foreground">{departments[role]}</p>
      <h1 className="text-xl font-semibold sm:text-2xl">Work with Flame</h1>
      <p className="mt-1 text-sm text-muted-foreground">Tell Flame what you want to do in this department.</p>
    </header>
    <PersonalFlame primary/>
    <div className="mt-4 px-1">
      <button type="button" aria-expanded={showTools} aria-controls={toolsId}
        onClick={()=>setShowTools(open=>!open)}
        className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted">
        {showTools?'Close manual tools':'Open manual tools'}
      </button>
      <div id={toolsId} hidden={!showTools} className="mt-3" data-flame-manual-tools={role}>
        {showTools&&children}
      </div>
    </div>
  </div>
}
