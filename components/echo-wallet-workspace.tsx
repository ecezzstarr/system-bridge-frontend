'use client'

import dynamic from 'next/dynamic'
import {useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {EchoWalletMode} from '@/lib/echo-wallet-ui'
import type {EchoWalletTool} from '@/lib/echo-wallet-intent'
import {WalletActivityHistory} from '@/components/wallet-activity-history'
import {EchoDepositCard} from '@/components/echo-deposit-card'

const SecureWallet=dynamic(()=>import('@/app/(app)/wallet/deposit-withdraw/page'),{
  ssr:false,loading:()=> <p role="status" className="p-3 text-sm">Opening your protected wallet form…</p>,
})

export function EchoWalletWorkspace({mode,close}:{mode:Exclude<EchoWalletTool,'usage'>;close:()=>void}){
  const {user,isAuthenticated}=useAuth()
  const [reference,setReference]=useState('')
  const [credited,setCredited]=useState(false)
  const [version,setVersion]=useState(0)
  const [history,setHistory]=useState(mode==='history')
  if(!isAuthenticated||!user?.id||!['agent','bridger','admin','client'].includes(user.role||'')){
    return <p role="status">Wallet operations are not available from this position.</p>
  }
  return <section className="mx-auto max-w-xl px-4 pb-4" aria-label="Echo wallet" data-echo-wallet={mode}>
    <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background py-2">
      <h3 className="font-semibold">{mode==='deposit'?'Set up a deposit':mode==='withdraw'?'Review a withdrawal':'Check wallet records'}</h3>
      <button type="button" onClick={close} className="min-h-11 rounded-lg px-2 text-sm font-medium underline">Close wallet</button>
    </div>
    <p className="mb-3 text-sm text-muted-foreground">Private form. Keep cards, PINs and one-time codes out of chat.</p>
    {mode==='deposit'&&(credited?
      <p role="status" className="break-words text-sm">Credit recorded for {reference}. See deposit details below.</p>:
      <EchoDepositCard onRecorded={ref=>{
        window.dispatchEvent(new Event('weave:deposit-attempt'))
        setReference(ref);setVersion(value=>value+1);setHistory(true)
      }}/>)}

    {mode==='withdraw'&&<EchoWalletMode.Provider value="withdraw"><SecureWallet/></EchoWalletMode.Provider>}
    {!history&&<button type="button" onClick={()=>setHistory(true)} className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm">Check wallet status</button>}
    {history&&<div className="mt-3"><WalletActivityHistory key={user.id+mode+version} watchedReference={reference} onCredit={setCredited} initialKind={mode==='withdraw'?'withdrawal':'deposit'}/></div>}
  </section>
}
