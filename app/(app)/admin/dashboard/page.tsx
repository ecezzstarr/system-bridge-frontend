'use client'

import dynamic from 'next/dynamic'
import {FlamePrimaryWorkspace} from '@/components/flame-primary-workspace'

import {useAuth} from '@/lib/auth-provider'
import {useEffect} from 'react'
import {useRouter} from 'next/navigation'

const AdminWorkplace=dynamic(()=>import('@/components/admin/admin-workplace').then(module=>module.AdminWorkplace),{ssr:false})

export default function AdministrationWorld(){
 const {user,isInitialized,isLoading}=useAuth()
 const router=useRouter()
 useEffect(()=>{
  if(isInitialized&&!isLoading&&user&&user.role!=='admin')router.replace('/event')
 },[isInitialized,isLoading,user?.role,router])
 if(!isInitialized||isLoading||user?.role!=='admin')return null
 return <FlamePrimaryWorkspace role="admin"><AdminWorkplace userName={user.name}/></FlamePrimaryWorkspace>
}
