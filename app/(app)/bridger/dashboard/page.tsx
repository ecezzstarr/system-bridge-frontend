'use client'

import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import {useAuth} from '@/lib/auth-provider'
import {BridgerWorkplace} from '@/components/bridger/bridger-workplace'
import {ManagerLifestyleEntry} from '@/components/manager-lifestyle-entry'
import {RegionalSystemSwitchGate} from '@/components/weave/regional-system-switch-gate'

export default function BridgerDashboardPage(){
 const {user,isInitialized,isLoading}=useAuth()
 const router=useRouter()
 const [appointmentsOpen,setAppointmentsOpen]=useState(false)
 useEffect(()=>{
  if(isInitialized&&!isLoading&&user&&user.role!=='bridger')router.replace('/event')
 },[isInitialized,isLoading,user?.role,router])
 if(!isInitialized||isLoading||user?.role!=='bridger')return null
 return <>
  <BridgerWorkplace userName={user.name}/>
  <details className="weave-company-disclosure" data-weave-company-ui="disclosure" onToggle={event=>setAppointmentsOpen(event.currentTarget.open)}>
   <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Appointments and System Switch</summary>
   {appointmentsOpen&&<RegionalSystemSwitchGate compact />}
   <ManagerLifestyleEntry/>
  </details>
 </>
}
