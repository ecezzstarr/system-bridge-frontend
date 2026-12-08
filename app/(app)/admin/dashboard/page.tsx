'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import {EIGHT_STUDY_PATH} from '@/lib/eight-study-policy'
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
 return <>
  <div className="mx-auto flex w-full max-w-5xl justify-end px-3 pt-2 sm:px-5">
   <Link href={EIGHT_STUDY_PATH} className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-[#624820] underline underline-offset-4">Eight’s study brief</Link>
  </div>
  <FlamePrimaryWorkspace role="admin"><AdminWorkplace userName={user.name}/></FlamePrimaryWorkspace>
 </>
}
