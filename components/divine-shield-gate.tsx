'use client'
import { visiblePoll } from '@/lib/visible-poll'

import { Fragment, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Shield, Loader2 } from 'lucide-react'
import { useAuth } from '@/lib/auth-provider'
import { WeaveLogo } from '@/components/weave-logo'

type ShieldState={
  checked:boolean
  session:string|null
  unavailable:boolean
  active:boolean
  administrationBypass:boolean
  title:string
  message:string
}

const DEFAULT_STATE:ShieldState={
  checked:false,
  session:null,
  unavailable:false,
  active:false,
  administrationBypass:false,
  title:'WEAVE is under maintenance',
  message:'The system is being refined. Participation will reopen when Administrations releases the Divine Shield.',
}

// Only public directory and sign-in screens can render before status is known.
const PUBLIC_FRONT_DOORS=new Set(['/','/company-grounds','/company-grounds/interface'])
const SIGN_IN_DOORS=new Set(['/login','/client/login','/client-login','/forgot-password','/reset-password'])

export function DivineShieldGate({children}:{children:ReactNode}){
  const {token,isInitialized}=useAuth()
  const pathname=usePathname() || '/'
  const [state,setState]=useState<ShieldState>(DEFAULT_STATE)
  const [retry,setRetry]=useState(0)
  const [adminEntrance,setAdminEntrance]=useState(false)

  useEffect(()=>{
    if(typeof window==='undefined') return
    const params=new URLSearchParams(window.location.search)
    setAdminEntrance(pathname==='/login' && (params.get('administration')==='1' || params.get('portal')==='admin'))
  },[pathname])

  useEffect(()=>{
    if(!isInitialized) return
    let alive=true

    const load=async(signal:AbortSignal)=>{
      try{
        const response=await fetch('/api/divine-shield/status',{
          cache:'no-store',signal,
          headers:token?{Authorization:`Bearer ${token}`}:{},
        })
        if(!response.ok) throw new Error('Shield status unavailable')
        const body=await response.json()
        if(!alive) return
        if(signal.aborted) throw new Error('Shield check interrupted')
        if(typeof body?.active!=='boolean') throw new Error('Invalid Shield state')
        setState({
          checked:true,
          session:token,
          unavailable:body.success===false,
          active:body.active,
          administrationBypass:body.administrationBypass===true,
          title:body.title || DEFAULT_STATE.title,
          message:body.message || DEFAULT_STATE.message,
        })
      }catch{
        // An interrupted check never opens a new protected session.
        if(alive&&!document.hidden) setState(prev=>({
          ...prev,checked:true,session:token,unavailable:true,
          active:prev.checked&&prev.session===token ? prev.active : true,
          administrationBypass:false,
          title:'WEAVE is verifying its connection',
          message:'Your session is preserved. Departmental work resumes after the connection and Administrations checks are verified.',
        }))
      }
    }

    const stop=visiblePoll(load,5000)
    return()=>{
      alive=false
      stop()
    }
  },[isInitialized,token,retry])

  const checked=isInitialized&&state.checked&&state.session===token
  const loginEntrance=SIGN_IN_DOORS.has(pathname)
  const frontDoor=PUBLIC_FRONT_DOORS.has(pathname)||loginEntrance

  if(frontDoor){
    // Render the approach immediately. The protected destination still verifies
    // the latest session and Shield state and all mutations are guarded server-side.
    return <>
      {checked&&state.active&&!state.administrationBypass&&(
        <div role="status" aria-live="polite" className="relative z-[61] border-b border-amber-300/40 bg-[#352b15] px-4 py-3 text-center text-sm font-semibold text-amber-100">
          <Shield className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {state.unavailable
            ?'Checking the connection. You can still use this entrance; departmental work may need to wait.'
            :'Divine Shield is raised. You can still sign in; departmental work is temporarily paused.'}
        </div>
      )}
      <Fragment key="entrance">{children}</Fragment>
    </>
  }

  if(!checked){
    return <div role="status" className="relative z-10 flex min-h-screen flex-col items-center justify-center gap-4 bg-[#020815]/92 text-white">
      <Loader2 className="h-7 w-7 animate-spin text-sky-300" aria-hidden="true"/>
      <p>Checking your connection to Weave…</p>
      <Link href="/" prefetch={false} className="underline">Back to Company Grounds</Link>
    </div>
  }

  if(state.active && !state.administrationBypass && !adminEntrance){
    return (
      <main className="relative z-[60] flex min-h-screen items-center justify-center overflow-hidden bg-[#020815] px-5 py-10 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_32%,rgba(56,189,248,.12),transparent_30%),radial-gradient(circle_at_50%_70%,rgba(245,158,11,.07),transparent_28%)]" />
        <section className="relative w-full max-w-2xl rounded-[2rem] border border-sky-300/15 bg-[#03101d]/88 p-7 text-center shadow-[0_30px_120px_rgba(0,0,0,.55)] backdrop-blur-2xl md:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-sky-300/20 bg-sky-400/10">
            <Shield className="h-8 w-8 text-sky-200" />
          </div>
          <div className="mt-6 flex justify-center"><WeaveLogo size="md" /></div>
          <p className="mt-6 text-[10px] font-black uppercase tracking-[0.3em] text-sky-300">Divine Shield · Maintenance Boundary</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">{state.title}</h1>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-300">{state.message}</p>
          <div className="mt-7 rounded-2xl border border-white/10 bg-black/20 p-4 text-xs leading-6 text-slate-500">
            Your WEAVE session stays active. Your File Folder, work records and account remain preserved. Administrations is verifying the release; your department resumes automatically when the Shield is released.
          </div>
          {state.unavailable&&<div className="mt-5 flex flex-wrap justify-center gap-4 text-sm">
            <button type="button" className="font-semibold text-sky-200 underline" onClick={()=>setRetry(value=>value+1)}>Retry connection</button>
            <Link href="/" prefetch={false} className="underline">Back to Company Grounds</Link>
          </div>}
          <Link href="/login?portal=admin" className="mt-5 inline-flex rounded-full border border-sky-300/15 px-4 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-500 transition hover:text-sky-200">Administrations access</Link>
        </section>
      </main>
    )
  }

  return <>{children}</>
}
