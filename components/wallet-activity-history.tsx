'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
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
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-all text-sm font-medium">{value}</dd></div>
}
function Record({row,kind}:{row:WalletHistoryEntry;kind:WalletHistoryKind}){
  const usd=useUsdValue()
  const [copied,setCopied]=useState('')
  async function copy(value:string){try{await navigator.clipboard.writeText(value);setCopied(value)}catch{setCopied('unavailable')}}
  const originalCurrency=kind==='withdrawal'?(row.method==='opay'?'NGN':'TRX'):row.method==='paystack'?'NGN':String(row.currency||'')
  const original=originalCurrency&&row.original_amount!=null?walletHistoryAmount(row.original_amount,originalCurrency):null
  const amount=kind==='activity'?walletHistoryAmount(row.amount,row.currency||'recorded units'):original||walletHistoryAmount(row.amount_trx,'TRX')
  return <article className="min-w-0 rounded-xl border border-border bg-background p-3 sm:p-4">
    <details>
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{kind==='activity'?(isTrxCurrency(row.currency)?displayMonetaryWording(row.description||row.entry_type||'Wallet record'):row.description||row.entry_type||'Wallet record'):kind==='deposit'?method(row.method)+' deposit':method(row.method)+' withdrawal'}</p><p className="mt-1 text-xs text-muted-foreground">{date(row.created_at)}</p></div>
          <p className="break-all text-right font-semibold tabular-nums">{amount}</p>
        </div>
        <p className="mt-2 text-xs font-medium text-muted-foreground">{walletHistoryStatus(kind,row)} · View details</p>
      </summary>
      <dl className="mt-3 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2">
        <Detail label="Record ID" value={row.id}/>
        <Detail label="Created" value={date(row.created_at)}/>
        {(kind!=='activity'||isTrxCurrency(row.currency))&&<Detail label="Current USD equivalent (not historical cost)" value={usd(kind==='activity'?row.amount:row.amount_trx)}/>}
        {kind!=='activity'&&<><Detail label="Recorded status" value={row.status||'Not recorded'}/><Detail label="Last updated" value={date(row.updated_at)}/><Detail label="Payment method" value={method(row.method)}/><Detail label={kind==='deposit'?'Recorded wallet credit quote':'Requested wallet amount'} value={walletHistoryAmount(row.amount_trx,'TRX')}/>{original&&<Detail label={kind==='deposit'?'Original payment request':'Recorded payout amount'} value={original}/>}</>}
        {kind==='deposit'&&!row.limited&&<><Detail label="Verification timestamp" value={date(row.verified_at)}/><Detail label="Linked positive wallet credits" value={Number(row.credit_count)>0?walletHistoryAmount(row.credited_amount,'TRX'):'No linked credit found'}/><Detail label="Latest linked credit" value={date(row.last_credit_at)}/>{row.refund_event&&<Detail label="Provider event" value="Refund recorded; this does not establish a wallet reversal."/>}</>}
        {kind==='activity'&&<><Detail label="Entry type" value={row.entry_type||'Not recorded'}/><Detail label="Recorded amount" value={walletHistoryAmount(row.amount,row.currency||'recorded units')}/><Detail label="Balance before" value={walletHistoryAmount(row.balance_before,row.currency||'recorded units')}/><Detail label="Balance after" value={walletHistoryAmount(row.balance_after,row.currency||'recorded units')}/>{row.transaction_id&&<Detail label="Transaction ID" value={row.transaction_id}/>}</>}
        {row.reference&&<Detail label="Payment reference" value={row.reference}/>}
        {row.purchase_id&&<><Detail label="Flame purchase receipt" value={row.purchase_id}/><Detail label="Recorded purchase price" value={row.purchase_usd_cents!=null?walletHistoryAmount(Number(row.purchase_usd_cents)/100,'USD'):'Not recorded'}/><Detail label="Usage units" value={row.purchase_units||'Not recorded'}/></>}
      </dl>
      {kind==='deposit'&&row.events&&row.events.length>0&&<div className="mt-4 border-t border-border pt-3"><h4 className="text-sm font-semibold">Recent linked ledger events</h4><div className="mt-2 space-y-2">{row.events.map(event=><div key={event.id} className="rounded-lg bg-muted/40 p-2"><p className="break-words text-sm">{isTrxCurrency(event.currency)?displayMonetaryWording(event.description||'Recorded deposit event'):event.description||'Recorded deposit event'}</p><p className="mt-1 text-xs text-muted-foreground">{date(event.created_at)} · {walletHistoryAmount(event.amount,event.currency)}</p></div>)}</div></div>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={()=>void copy(row.id)} className="rounded-lg border border-border px-3 py-2 text-xs">{copied===row.id?'Copied':'Copy record ID'}</button>{row.purchase_id&&<button type="button" onClick={()=>void copy(row.purchase_id!)} className="rounded-lg border border-border px-3 py-2 text-xs">{copied===row.purchase_id?'Copied':'Copy receipt'}</button>}{row.reference&&<button type="button" onClick={()=>void copy(row.reference!)} className="rounded-lg border border-border px-3 py-2 text-xs">{copied===row.reference?'Copied':'Copy reference'}</button>}</div>
      {copied==='unavailable'&&<p role="status" className="mt-2 text-xs text-muted-foreground">Clipboard unavailable. The full reference is shown above.</p>}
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
  return <section data-client-tron-deposits data-wallet-activity-history="true" className="mt-4 min-w-0 border-t border-border pt-4 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">My financial history</h2><p className="mt-1 text-xs text-muted-foreground">Tap a record for details.</p></div><button type="button" onClick={()=>{setRefresh(v=>v+1);onRefresh?.()}} className="rounded-lg border border-border px-3 py-2 text-xs">Refresh</button></div>
    <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-muted/50 p-1" aria-label="History category">{tabs.map(tab=><button type="button" key={tab.id} aria-pressed={kind===tab.id} onClick={()=>choose(tab.id)} className={'min-h-11 min-w-0 break-words rounded-lg px-1 text-xs font-medium sm:text-sm '+(kind===tab.id?'bg-background text-foreground shadow-sm':'text-muted-foreground')}>{tab.label}</button>)}</div>
    <details className="mt-1">
      <summary className="cursor-pointer py-3 text-sm underline">{search?'Edit active search':'Search records'}</summary>
    <form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setTrail([null]);setRefresh(v=>v+1)}}>
      <input aria-label="Search by record ID or payment reference" value={draft} maxLength={200} onChange={e=>setDraft(e.target.value)} placeholder={kind==='withdrawal'?'Search record ID':'Search ID or reference'} className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"/>
      <button type="submit" className="rounded-lg border border-border px-3 py-2 text-sm">Search</button>
      {search&&<button type="button" onClick={()=>{setDraft('');setSearch('');setTrail([null])}} className="rounded-lg border border-border px-3 py-2 text-sm">Clear</button>}
    </form>
    </details>
    {kind==='withdrawal'&&<p className="mt-3 text-xs text-muted-foreground">Approval alone does not confirm payout.</p>}
    {kind==='activity'&&<p className="mt-3 text-xs text-muted-foreground">Zero amounts mark events without a transfer.</p>}
    {current?.limited&&<p role="status" className="mt-3 text-sm">Basic records only. Some payment details and credit checks are unavailable. Search by record ID.</p>}
    {error&&errorKey===key&&<p role="alert" className="mt-3 text-sm text-destructive">{error}{current?' Showing last retrieved records.':''}</p>}
    <div className="mt-3 space-y-2" aria-live="polite">
      {!current?error&&errorKey===key?null:<p className="text-sm text-muted-foreground">Loading records…</p>:current.entries.length?current.entries.map(row=><Record key={kind+':'+row.id} row={row} kind={kind}/>):<p className="py-5 text-sm text-muted-foreground">{search?'No matching records.':'No recorded entries in this category.'}</p>}
    </div>
    {current&&<div className="mt-4 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Page {trail.length} · {current.entries.length} records</span><div className="flex gap-2"><button type="button" disabled={trail.length===1} onClick={()=>setTrail(v=>v.slice(0,-1))} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40">Newer</button><button type="button" disabled={!current.nextCursor} onClick={()=>{if(current.nextCursor)setTrail(v=>[...v,current.nextCursor])}} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40">Older</button></div></div>}
    {current&&<p className="mt-2 text-xs text-muted-foreground">Last retrieved: {date(current.readAt)}</p>}
    <Link href="/ledger" className="mt-3 inline-block text-sm font-medium underline underline-offset-4">Open full financial record</Link>
  </section>
}
