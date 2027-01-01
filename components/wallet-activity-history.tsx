'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {ArrowDownToLine,ArrowUpFromLine,Wallet,ChevronDown,RefreshCw,Info,Search} from 'lucide-react'
import styles from './wallet-luxury.module.css'
import { useUsdValue } from '@/components/usd-value'
import { isTrxCurrency, displayMonetaryWording } from '@/lib/flame-coin'
import {getClientToken} from '@/lib/client-auth'
import {visiblePoll} from '@/lib/visible-poll'
import {walletHistoryStatus,walletHistoryAmount,type WalletHistoryEntry,type WalletHistoryKind} from '@/lib/wallet-history'

const date=(v:string|null|undefined)=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString():'Not recorded'
const method=(v:string|null|undefined)=>v==='paystack'?'Paystack':v==='tron'?'TRON':v==='opay'?'OPay':v||'Not recorded'
const tabs: {id:WalletHistoryKind;label:string}[]=[{id:'deposit',label:'Deposits'},{id:'withdrawal',label:'Withdrawals'},{id:'activity',label:'Activity'}]
type Page={key:string;limited:boolean;entries:WalletHistoryEntry[];nextCursor:string|null;readAt:string}
function Detail({label,value}:{label:string;value:string}){
  return <div className={styles.detail}><dt>{label}</dt><dd>{value}</dd></div>
}
function Record({row,kind}:{row:WalletHistoryEntry;kind:WalletHistoryKind}){
  const usd=useUsdValue()
  const [copied,setCopied]=useState('')
  async function copy(value:string){try{await navigator.clipboard.writeText(value);setCopied(value)}catch{setCopied('unavailable')}}
  const originalCurrency=kind==='withdrawal'?(row.method==='opay'?'NGN':'TRX'):row.method==='paystack'?'NGN':String(row.currency||'')
  const original=originalCurrency&&row.original_amount!=null?walletHistoryAmount(row.original_amount,originalCurrency):null
  const amount=kind==='activity'?walletHistoryAmount(row.amount,row.currency||'recorded units'):original||walletHistoryAmount(row.amount_trx,'TRX')
  const status=walletHistoryStatus(kind,row)
  // Recorded credit and provider evidence stay distinct from withdrawal approval.
  const tone=status==='Wallet credited'||status==='Paystack verified · wallet credited'||status==='Administrations credited · Paystack proof reconciled'?'success':
    /Rejected|failure recorded/i.test(status)?'danger':/Awaiting|pending|unconfirmed|review required|unavailable|unverified|not independently confirmed|not found/i.test(status)?'warning':'neutral'
  const Icon=kind==='deposit'?ArrowDownToLine:kind==='withdrawal'?ArrowUpFromLine:Wallet
  return <article className={styles.record}>
    <details>
      <summary className={styles.recordSummary}>
        <div className={styles.recordHead}>
          <span className={styles.recordIcon} aria-hidden="true"><Icon/></span>
          <div className={styles.recordIdentity}><p className={styles.recordTitle}>{kind==='activity'?(isTrxCurrency(row.currency)?displayMonetaryWording(row.description||row.entry_type||'Wallet record'):row.description||row.entry_type||'Wallet record'):kind==='deposit'?method(row.method)+' deposit':method(row.method)+' withdrawal'}</p><p className={styles.recordDate}>{date(row.created_at)}</p></div>
          <p className={styles.recordAmount}>{amount}</p>
        </div>
        <div className={styles.recordFoot}><span className={styles.statusChip} data-tone={tone}>{status}</span><span className={styles.detailsCue}>View details <ChevronDown aria-hidden="true"/></span></div>
      </summary>
      <dl className={styles.detailGrid}>
        <Detail label="Record ID" value={row.id}/>
        <Detail label="Created" value={date(row.created_at)}/>
        {(kind!=='activity'||isTrxCurrency(row.currency))&&<Detail label="Current USD equivalent (not historical cost)" value={usd(kind==='activity'?row.amount:row.amount_trx)}/>}
        {kind!=='activity'&&<><Detail label="Recorded status" value={row.status||'Not recorded'}/><Detail label="Last updated" value={date(row.updated_at)}/><Detail label="Payment method" value={method(row.method)}/><Detail label={kind==='deposit'?'Recorded wallet credit quote':'Requested wallet amount'} value={walletHistoryAmount(row.amount_trx,'TRX')}/>{original&&<Detail label={kind==='deposit'?'Original payment request':'Recorded payout amount'} value={original}/>}</>}
        {kind==='deposit'&&!row.limited&&<><Detail label="Verification timestamp" value={date(row.verified_at)}/><Detail label="Linked positive wallet credits" value={Number(row.credit_count)>0?walletHistoryAmount(row.credited_amount,'TRX'):'No linked credit found'}/><Detail label="Latest linked credit" value={date(row.last_credit_at)}/>{row.refund_event&&<Detail label="Provider event" value="Refund recorded; this does not establish a wallet reversal."/>}</>}
        {kind==='activity'&&<><Detail label="Entry type" value={row.entry_type||'Not recorded'}/><Detail label="Recorded amount" value={walletHistoryAmount(row.amount,row.currency||'recorded units')}/><Detail label="Balance before" value={walletHistoryAmount(row.balance_before,row.currency||'recorded units')}/><Detail label="Balance after" value={walletHistoryAmount(row.balance_after,row.currency||'recorded units')}/>{row.transaction_id&&<Detail label="Transaction ID" value={row.transaction_id}/>}</>}
        {row.reference&&<Detail label="Payment reference" value={row.reference}/>}
        {row.purchase_id&&<><Detail label="Flame purchase receipt" value={row.purchase_id}/><Detail label="Recorded purchase price" value={row.purchase_usd_cents!=null?walletHistoryAmount(Number(row.purchase_usd_cents)/100,'USD'):'Not recorded'}/><Detail label="Usage units" value={row.purchase_units||'Not recorded'}/></>}
      </dl>
      {kind==='deposit'&&row.events&&row.events.length>0&&<div className={styles.linkedEvents}><h4>Recent linked ledger events</h4><div>{row.events.map(event=><div key={event.id} className={styles.event}><p>{isTrxCurrency(event.currency)?displayMonetaryWording(event.description||'Recorded deposit event'):event.description||'Recorded deposit event'}</p><p className={styles.subtle}>{date(event.created_at)} · {walletHistoryAmount(event.amount,event.currency)}</p></div>)}</div></div>}
      <div className={styles.recordActions}><button type="button" onClick={()=>void copy(row.id)} className={styles.secondary}>{copied===row.id?'Copied':'Copy record ID'}</button>{row.purchase_id&&<button type="button" onClick={()=>void copy(row.purchase_id!)} className={styles.secondary}>{copied===row.purchase_id?'Copied':'Copy receipt'}</button>}{row.reference&&<button type="button" onClick={()=>void copy(row.reference!)} className={styles.secondary}>{copied===row.reference?'Copied':'Copy reference'}</button>}</div>
      {copied==='unavailable'&&<p role="status" className={styles.subtle}>Clipboard unavailable. The full reference is shown above.</p>}
    </details>
  </article>
}

export function WalletActivityHistory({refreshVersion=0,onRefresh,initialKind='deposit',watchedReference,onCredit}:{
  refreshVersion?:number;onRefresh?:()=>void;initialKind?:WalletHistoryKind
  watchedReference?:string;onCredit?:(credited:true)=>void
}){
  const [kind,setKind]=useState<WalletHistoryKind>(initialKind)
  const [draft,setDraft]=useState('')
  const [search,setSearch]=useState('')
  const [trail,setTrail]=useState<(string|null)[]>([null])
  const [page,setPage]=useState<Page|null>(null)
  const [error,setError]=useState('')
  const [errorKey,setErrorKey]=useState('')
  const [refresh,setRefresh]=useState(0)
  const cursor=trail.at(-1)||null
  const key=JSON.stringify([kind,search,cursor])
  const current=page?.key===key?page:null
  useEffect(()=>{
    let live=true
    const load=async(signal:AbortSignal)=>{
      try{
        const token=getClientToken()
        const params=new URLSearchParams({kind,search})
        if(cursor)params.set('cursor',cursor)
        const response=await fetch('/api/wallet/history?'+params.toString(),{signal,cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{}})
        const data=await response.json()
        if(!response.ok||!data.success||!Array.isArray(data.entries))throw Error(data.error||'Unable to load wallet history.')
        if(live&&!signal.aborted){
          setPage({key,limited:data.limited===true,entries:data.entries,nextCursor:data.nextCursor||null,readAt:data.readAt})
          setError('')
          if(kind==='deposit'&&watchedReference&&data.entries.some((row:WalletHistoryEntry)=>
            row.reference===watchedReference&&row.method==='paystack'&&Number(row.credit_count)>0
          ))onCredit?.(true)
        }
      }catch(e){if(live&&!document.hidden){setError(signal.aborted?'Wallet history took too long. Refresh to try again.':e instanceof Error?e.message:'Wallet history unavailable.');setErrorKey(key)}}
    }
    // Only the newest page follows live activity. Older pages remain stable.
    if(!cursor){
      const stop=visiblePoll(load,20000)
      return()=>{live=false;stop()}
    }
    const controller=new AbortController()
    const timeout=window.setTimeout(()=>controller.abort(),10000)
    void load(controller.signal).finally(()=>window.clearTimeout(timeout))
    return()=>{live=false;window.clearTimeout(timeout);controller.abort()}
  },[kind,search,cursor,key,refresh,refreshVersion,watchedReference,onCredit])
  function choose(next:WalletHistoryKind){setKind(next);setTrail([null]);setSearch('');setDraft('')}
  return <section data-client-tron-deposits data-wallet-activity-history="true" className={styles.history}>
    <div className={styles.historyHead}><div><p className={styles.eyebrow}>Financial record</p><h2>My financial history</h2><p className={styles.subtle}>Tap a record for its status, receipt and details.</p></div><button type="button" onClick={()=>{setRefresh(v=>v+1);onRefresh?.()}} className={styles.secondary}><RefreshCw aria-hidden="true"/>Refresh</button></div>
    <div className={styles.historyTabs} aria-label="History category">{tabs.map(tab=><button type="button" key={tab.id} aria-pressed={kind===tab.id} onClick={()=>choose(tab.id)} className={styles.historyTab}>{tab.label}</button>)}</div>
    <details className={styles.searchPanel}>
      <summary><Search aria-hidden="true"/>{search?'Edit active search':'Search records'} <ChevronDown aria-hidden="true"/></summary>
      <form className={styles.searchForm} onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setTrail([null]);setRefresh(v=>v+1)}}>
        <input aria-label="Search by record ID or payment reference" value={draft} maxLength={200} onChange={e=>setDraft(e.target.value)} placeholder={kind==='withdrawal'?'Search record ID':'Search ID or reference'} className={styles.field}/>
        <div className={styles.actionRow}><button type="submit" className={styles.secondary}>Search</button>{search&&<button type="button" onClick={()=>{setDraft('');setSearch('');setTrail([null])}} className={styles.secondary}>Clear</button>}</div>
      </form>
    </details>
    {kind==='withdrawal'&&<p className={styles.subtle}>Approval alone does not confirm payout.</p>}
    {kind==='activity'&&<p className={styles.subtle}>Zero amounts mark events without a transfer.</p>}
    {current?.limited&&<div role="status" className={styles.notice} data-tone="warning"><Info aria-hidden="true"/><p>Basic records only. Some payment details and credit checks are unavailable. Search by record ID.</p></div>}
    {error&&errorKey===key&&<div role="alert" className={styles.notice} data-tone="danger"><Info aria-hidden="true"/><p>{error}{current?' Showing last retrieved records.':''}</p></div>}
    <div className={styles.recordList} aria-live="polite">
      {!current?error&&errorKey===key?null:<p className={styles.empty}>Loading records…</p>:current.entries.length?current.entries.map(row=><Record key={kind+':'+row.id} row={row} kind={kind}/>):<p className={styles.empty}>{search?'No matching records.':'No recorded entries in this category.'}</p>}
    </div>
    {current&&<div className={styles.historyPager}><span>Page {trail.length} · {current.entries.length} records</span><div className={styles.actionRow}><button type="button" disabled={trail.length===1} onClick={()=>setTrail(v=>v.slice(0,-1))} className={styles.secondary}>Newer</button><button type="button" disabled={!current.nextCursor} onClick={()=>{if(current.nextCursor)setTrail(v=>[...v,current.nextCursor])}} className={styles.secondary}>Older</button></div></div>}
    {current&&<p className={styles.subtle}>Last retrieved: {date(current.readAt)}</p>}
    <Link href="/ledger" className={styles.linkButton}>Open full financial record</Link>
  </section>
}
