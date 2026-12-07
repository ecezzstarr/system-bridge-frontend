'use client'

import dynamic from 'next/dynamic'
import {FlamePrimaryWorkspace} from '@/components/flame-primary-workspace'

import {useState} from 'react'
import {useAuth} from '@/lib/auth-provider'

const DepartmentBuildings=dynamic(()=>import('@/components/weave/department-buildings').then(module=>module.DepartmentBuildings),{ssr:false})
const LifestyleEntry=dynamic(()=>import('@/components/manager-lifestyle-entry').then(module=>module.LifestyleEntry),{ssr:false})
const CompanyStaffWorkspaceEntry=dynamic(()=>import('@/components/client/company-staff-workspace-entry'),{ssr:false})
const ProFolderUpgradeReminder=dynamic(()=>import('@/components/client/pro-folder-upgrade-reminder'),{ssr:false})
const ClientSiblingsEventCard=dynamic(()=>import('@/components/client/client-siblings-event-card'),{ssr:false})

export default function ClientDashboardPage(){
 const {user}=useAuth()
 const [showAccountNotices,setShowAccountNotices]=useState(false)
 if(user?.role!=='client')return null
 return <FlamePrimaryWorkspace role="client">
  <DepartmentBuildings department="dream-lovely"/>
  <details className="weave-company-disclosure" data-weave-company-ui="disclosure"
    data-client-account-notices="preserved" onToggle={event=>setShowAccountNotices(event.currentTarget.open)}>
   <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Appointments and account notices</summary>
   {showAccountNotices&&<>
    <LifestyleEntry/>
    <ProFolderUpgradeReminder/>
    <ClientSiblingsEventCard/>
    <CompanyStaffWorkspaceEntry/>
   </>}
  </details>
 </FlamePrimaryWorkspace>
}
