'use client'

import dynamic from 'next/dynamic'
import {useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {EchoWalletMode} from '@/lib/echo-wallet-ui'
import type {EchoWalletTool} from '@/lib/echo-wallet-intent'
import {WalletActivityHistory} from '@/components/wallet-activity-history'
import {EchoDepositCard} from '@/components/echo-deposit-card'
import {Wallet,Info} from 'lucide-react'
import styles from './wallet-luxury.module.css'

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
  return <section className={styles.echo} aria-label="Echo wallet" data-echo-wallet={mode}>
    <div className={styles.echoHeader}>
      <div className={styles.operationHeading}><span className={styles.instrumentIcon} aria-hidden="true"><Wallet/></span><div><p className={styles.eyebrow}>Private wallet</p><h3>{mode==='deposit'?'Set up a deposit':mode==='withdraw'?'Review a withdrawal':'Check wallet records'}</h3></div></div>
      <button type="button" onClick={close} className={styles.secondary}>Close wallet</button>
    </div>
    <div className={styles.notice} data-tone="neutral"><Info aria-hidden="true"/><p>Private form. Keep cards, PINs and one-time codes out of chat.</p></div>
    {mode==='deposit'&&(credited?
      <div role="status" className={styles.notice} data-tone="success"><Info aria-hidden="true"/><p>Credit recorded for {reference}. See deposit details below.</p></div>:
      <EchoDepositCard onRecorded={ref=>{
        window.dispatchEvent(new Event('weave:deposit-attempt'))
        setReference(ref);setVersion(value=>value+1);setHistory(true)
      }}/>)}

    {mode==='withdraw'&&<EchoWalletMode.Provider value="withdraw"><SecureWallet/></EchoWalletMode.Provider>}
    {!history&&<button type="button" onClick={()=>setHistory(true)} className={styles.secondary}>Check wallet status</button>}
    {history&&<div className={styles.echoHistory}><WalletActivityHistory key={user.id+mode+version} watchedReference={reference} onCredit={setCredited} initialKind={mode==='withdraw'?'withdrawal':'deposit'}/></div>}
  </section>
}
