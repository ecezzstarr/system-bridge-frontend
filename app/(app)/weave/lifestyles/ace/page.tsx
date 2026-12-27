'use client'
import { UsdValue } from '@/components/usd-value'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, Gamepad2, Loader2, LockKeyhole, Megaphone, PackageOpen, Radio } from 'lucide-react'

function authHeaders():Record<string,string>{
  const token=typeof window!=='undefined'?localStorage.getItem('ssb_auth_token'):null
  return token?{Authorization:`Bearer ${token}`}:{ }
}

type CarrierAccess={active:boolean;reason:string;position:'Ace'|null;role:string;qualifyingState?:string|null}

export default function AceLifestylePage(){
  const [access,setAccess]=useState<CarrierAccess|null>(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')

  useEffect(()=>{
    let active=true
    ;(async()=>{
      try{
        const response=await fetch('/api/carrier/access',{headers:authHeaders(),cache:'no-store'})
        const data=await response.json().catch(()=>({}))
        if(!response.ok)throw new Error(data.error||data?.access?.reason||'Ace access could not be read')
        if(active)setAccess(data.access||null)
      }catch(err){if(active)setError(err instanceof Error?err.message:'Ace access could not be read')}
      finally{if(active)setLoading(false)}
    })()
    return()=>{active=false}
  },[])

  if(loading)return <div className="flex min-h-[520px] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-yellow-300"/></div>

  return <main className="mx-auto max-w-6xl px-4 py-8 md:px-7 md:py-12" data-lifestyle-home="ace">
    <Link href="/weave/lifestyles" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-slate-500 hover:text-white"><ArrowLeft className="h-4 w-4"/>Lifestyle</Link>
    <header className="mt-5 border-b border-yellow-300/15 pb-7">
      <p className="text-[10px] font-black uppercase tracking-[0.28em] text-yellow-300">WEAVE Lifestyle</p>
      <h1 className="mt-2 text-4xl font-black tracking-tight text-white sm:text-6xl">ACE</h1>
      <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-400">Ace is the operating identity. Arena is the game ground; Carrier is the outward instrument. For an Agent, Carrier also carries WEAVE food outward through one permanent product door for Agility, Electrolyte and Bridger formation.</p>
      <Link href="/carrier" prefetch={false} data-lifestyle-public-carrier className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-cyan-300/40 px-4 text-sm font-bold text-cyan-100">Open public Carrier · free →</Link>
    </header>

    {!access?.active?<section className="mt-7 border border-white/10 bg-black/20 p-6"><div className="flex items-start gap-3"><LockKeyhole className="mt-0.5 h-5 w-5 text-slate-500"/><div><p className="text-sm font-black text-white">Ace is closed for this position.</p><p className="mt-2 text-xs leading-5 text-slate-500">{error||access?.reason||'Your current WEAVE position has not opened Ace.'}</p></div></div></section>:<>
      <section className="mt-7 grid gap-4 md:grid-cols-2">
        <Link href="/arena" className="group min-h-64 border border-yellow-300/20 bg-yellow-300/[0.035] p-6 transition hover:bg-yellow-300/[0.07]" data-ace-environment="arena">
          <div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-yellow-300">Ace environment</p><h2 className="mt-2 text-3xl font-black text-white">ARENA</h2></div><Gamepad2 className="h-9 w-9 text-yellow-300"/></div>
          <p className="mt-5 text-sm leading-6 text-slate-400">Choose an eligible game, stake System Switch, stream the game and move through the Arena settlement rules as Ace.</p>
          <p className="mt-6 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-yellow-200">Enter game ground <Radio className="h-4 w-4"/></p>
        </Link>

        <Link href="/weave/carrier" className="group min-h-64 border border-sky-300/20 bg-sky-300/[0.035] p-6 transition hover:bg-sky-300/[0.07]" data-ace-environment="carrier">
          <div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-sky-300">Ace instrument</p><h2 className="mt-2 text-3xl font-black text-white">CARRIER</h2></div><Megaphone className="h-9 w-9 text-sky-300"/></div>
          <p className="mt-5 text-sm leading-6 text-slate-400">Carry Ace activity outward through direct public links. Outsiders can enter the Carrier surface without first creating a WEAVE account.</p>
          <p className="mt-6 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-sky-200">Open Carrier <Radio className="h-4 w-4"/></p>
        </Link>

        {access.role==='agent'&&<Link href="/weave/carrier/food" className="group min-h-64 border border-emerald-300/20 bg-emerald-300/[0.035] p-6 transition hover:bg-emerald-300/[0.07]" data-ace-environment="agent-food-carrier">
          <div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-emerald-300">Carrier · Agent instrument</p><h2 className="mt-2 text-3xl font-black text-white">FOOD CARRIER DOOR</h2></div><PackageOpen className="h-9 w-9 text-emerald-300"/></div>
          <p className="mt-5 text-sm leading-6 text-slate-400">Share one permanent link and product image. People can buy Agility or Electrolyte through your Agent stock, or enter WEAVE as a Bridger attached to you.</p>
          <p className="mt-6 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-emerald-200">Open product door <Radio className="h-4 w-4"/></p>
        </Link>}
      </section>

      {access.role==='bridger'&&<section className="mt-5 border-l-2 border-cyan-300/20 pl-5" data-ace-specialization="agentic-bridger"><p className="text-[9px] font-black uppercase tracking-[.22em] text-cyan-300">Bridger specialization inside Ace</p><h2 className="mt-2 text-2xl font-black text-white">Agentic-Bridger</h2><p className="mt-2 max-w-3xl text-xs leading-5 text-slate-400">Your permanent Agentic-Bridger purchase carries this specialization inside Ace. Normal Bridger work remains free; the one-time <UsdValue trx={11} /> purchase opens eligible Lifestyle jobs and the Agentic-Bridger earning rule.</p><Link href="/weave/lifestyles/agentic-bridger" className="mt-4 inline-flex text-[10px] font-black uppercase tracking-wider text-cyan-200">Open Agentic-Bridger →</Link></section>}
    </>}
  </main>
}
