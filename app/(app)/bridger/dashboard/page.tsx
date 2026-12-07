'use client'

import dynamic from 'next/dynamic'
import {FlamePrimaryWorkspace} from '@/components/flame-primary-workspace'

import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import {useAuth} from '@/lib/auth-provider'

const BridgerWorkplace=dynamic(()=>import('@/components/bridger/bridger-workplace').then(module=>module.BridgerWorkplace),{ssr:false})
const ManagerLifestyleEntry=dynamic(()=>import('@/components/manager-lifestyle-entry').then(module=>module.ManagerLifestyleEntry),{ssr:false})
const RegionalSystemSwitchGate=dynamic(()=>import('@/components/weave/regional-system-switch-gate').then(module=>module.RegionalSystemSwitchGate),{ssr:false})

export default function BridgerDashboardPage(){
 const {user,isInitialized,isLoading}=useAuth()
 const router=useRouter()
 const [appointmentsOpen,setAppointmentsOpen]=useState(false)
 useEffect(()=>{
  if(isInitialized&&!isLoading&&user&&user.role!=='bridger')router.replace('/event')
 },[isInitialized,isLoading,user?.role,router])
 if(!isInitialized||isLoading||user?.role!=='bridger')return null
 return <FlamePrimaryWorkspace role="bridger">
  <BridgerWorkplace userName={user.name}/>
  <details className="weave-company-disclosure" data-weave-company-ui="disclosure" onToggle={event=>setAppointmentsOpen(event.currentTarget.open)}>
   <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Appointments and System Switch</summary>
   {appointmentsOpen&&<RegionalSystemSwitchGate compact />}
   <ManagerLifestyleEntry/>
  </details>
 </FlamePrimaryWorkspace>
}
