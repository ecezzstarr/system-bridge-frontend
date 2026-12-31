'use client'

import dynamic from 'next/dynamic'
import {FlamePrimaryWorkspace} from '@/components/flame-primary-workspace'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import {useAuth} from '@/lib/auth-provider'

const AgentWorkplace=dynamic(()=>import('@/components/agent/agent-workplace').then(module=>module.AgentWorkplace),{ssr:false})
const ManagerLifestyleEntry=dynamic(()=>import('@/components/manager-lifestyle-entry').then(module=>module.ManagerLifestyleEntry),{ssr:false})
const RegionalSystemSwitchGate=dynamic(()=>import('@/components/weave/regional-system-switch-gate').then(module=>module.RegionalSystemSwitchGate),{ssr:false})

export default function AgentWorld(){
 const {user}=useAuth()
 const router=useRouter()
 const [appointmentsOpen,setAppointmentsOpen]=useState(false)
 useEffect(()=>{
  if(!user)return
  if(user.role!=='agent'){router.replace('/dashboard');return}
 },[user,router])
 if(!user||user.role!=='agent')return null
 return <FlamePrimaryWorkspace role="agent">
  <nav className="flex flex-wrap items-center gap-x-5 border-b py-2 text-sm font-semibold [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:underline" aria-label="Direct food access">
   <Link href="/agility">Agility</Link>
   <Link href="/electrolyte">Electrolyte</Link>
   <Link href="/ember">Ember</Link>
   <Link href="/agent/cakes">Daisy Pastries</Link>
   <Link href="/agent/distribution">Stock &amp; distribution</Link>
  </nav>
  <AgentWorkplace userName={user.name}/>
  <details className="weave-company-disclosure" data-weave-company-ui="disclosure"
   onToggle={event=>setAppointmentsOpen(event.currentTarget.open)}>
   <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Appointments and System Switch</summary>
   {appointmentsOpen&&<RegionalSystemSwitchGate compact />}
   <ManagerLifestyleEntry inline/>
  </details>
 </FlamePrimaryWorkspace>
}
