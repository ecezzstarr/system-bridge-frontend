'use client'

import {useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {DepartmentBuildings} from '@/components/weave/department-buildings'
import {LifestyleEntry} from '@/components/manager-lifestyle-entry'
import CompanyStaffWorkspaceEntry from '@/components/client/company-staff-workspace-entry'
import ProFolderUpgradeReminder from '@/components/client/pro-folder-upgrade-reminder'
import ClientSiblingsEventCard from '@/components/client/client-siblings-event-card'

export default function ClientDashboardPage(){
 const {user}=useAuth()
 const [showAccountNotices,setShowAccountNotices]=useState(false)
 if(user?.role!=='client')return null
 return <>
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
 </>
}
