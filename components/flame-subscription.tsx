'use client'
import {useEffect,useRef,useState} from 'react'
import {useUsdValue} from '@/components/usd-value'
import {getClientToken} from '@/lib/client-auth'
import {useAuth} from '@/lib/auth-provider'
import Link from 'next/link'
import {flameStatusReadFence,listenForFlameUsage,signalFlameUsage} from '@/lib/flame-usage-refresh'
type Subscription={exempt:boolean;units:number;used:number;reserved:number;activities?:{activity:string;used:string;reserved:string;returned:string}[]|null;costs:{native_reply:number;model_reply:number;workshop_operation:number;creative_image:number;creative_text:number};plans:readonly {id:string;name:string;usdCents:number;units:number;description:string}[]}
type Purchase={id:string;plan_id:string;units:number;usd_cents:number;amount_trx:number|string;created_at?:string;balance_before?:number|string|null;balance_after?:number|string|null}
type Quote={planId:string;name:string;units:number;usdCents:number;usdPerTrx:number;amountTrx:number}
function headers(){const token=getClientToken();return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}}
export function notifyFlameUsage(){signalFlameUsage(window,`${Date.now()}:${Math.random()}`)}
export function FlameSubscriptionPanel({onPurchased,onFund}:{onPurchased?:()=>void;onFund?:()=>void}={}){
 const {user}=useAuth()
 return user?.id?<FlameSubscriptionAccount key={user.id} accountId={user.id} onPurchased={onPurchased} onFund={onFund}/>:<p>Sign in to manage Flame usage.</p>
}
function FlameSubscriptionAccount({accountId,onPurchased,onFund}:{accountId:string;onPurchased?:()=>void;onFund?:()=>void}){
 const [subscription,setSubscription]=useState<Subscription|null>(null)
 const [quotes,setQuotes]=useState<Quote[]>([])
 const [busy,setBusy]=useState(false)
 const [selected,setSelected]=useState<Quote|null>(null)
 const [error,setError]=useState('')
 const [quoteError,setQuoteError]=useState('')
 const [refreshError,setRefreshError]=useState('')
 const [receipt,setReceipt]=useState<Purchase|null>(null)
 const [purchases,setPurchases]=useState<Purchase[]|null>(null)
 const [walletBalance,setWalletBalance]=useState<number|null>(null)
 const [settlementReady,setSettlementReady]=useState<boolean|null>(null)
 const [checking,setChecking]=useState(false)
 const [purchaseNote,setPurchaseNote]=useState('')
 const usd=useUsdValue()
 const reviewRef=useRef<HTMLDivElement>(null)
 const outcomeRef=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(selected)reviewRef.current?.scrollIntoView({block:'nearest'})},[selected])
 useEffect(()=>{if(receipt||error||busy)outcomeRef.current?.scrollIntoView({block:'nearest'})},[receipt,error,busy])
 const [pendingPlan,setPendingPlan]=useState<string|null>(null)
 const [loading,setLoading]=useState(true)
 const lock=useRef(false)
 const reads=useRef(flameStatusReadFence())
 const storageKey='weave:flame-purchase:'+accountId
 const pending=useRef<{id:string;planId:string}|null>(null)
 async function refresh(){
  if(lock.current)return
  const ticket=reads.current.begin()
  setLoading(true)
  try{
   const r=await fetch('/api/flame-subscription',{headers:headers(),cache:'no-store',signal:AbortSignal.timeout(15000)})
   const b=await r.json();if(!r.ok||!b.subscription)throw Error(b.error||'Flame usage could not be refreshed.')
   if(!reads.current.isCurrent(ticket))return
   setSubscription(b.subscription);setPurchases(Array.isArray(b.purchases)?b.purchases:null);setWalletBalance(b.walletBalance==null?null:Number(b.walletBalance));setQuotes(Array.isArray(b.quotes)?b.quotes:[]);setQuoteError(b.quoteError||'');setSettlementReady(typeof b.settlementReady==='boolean'?b.settlementReady:null);if(b.settlementReady===false)setSelected(null);setRefreshError('')
  }catch(e){
   if(reads.current.isCurrent(ticket)){
    setRefreshError(e instanceof Error?e.message:'Flame subscription unavailable');setQuotes([]);setSelected(null);setSettlementReady(null)
   }
  }
  finally{if(reads.current.isCurrent(ticket))setLoading(false)}
 }
 useEffect(()=>{
  pending.current=null;setPendingPlan(null);setReceipt(null);setSubscription(null);setQuotes([]);setPurchases(null)
  try{const raw=storageKey?localStorage.getItem(storageKey):null;if(raw){const value=JSON.parse(raw);if(typeof value.id==='string'&&typeof value.planId==='string'){pending.current=value;setPendingPlan(value.planId)}}}catch{}
  void refresh()
  let queued:ReturnType<typeof setTimeout>|undefined
  const unsubscribe=listenForFlameUsage(window,()=>{
   if(queued!==undefined)clearTimeout(queued)
   queued=setTimeout(()=>{queued=undefined;void refresh()},120)
  })
  return ()=>{unsubscribe();if(queued!==undefined)clearTimeout(queued);reads.current.invalidate()}
 },[storageKey])
 async function recover(){
  if(!pending.current||lock.current)return
  lock.current=true;reads.current.invalidate();setLoading(false);setChecking(true);setError('');setPurchaseNote('')
  const id=pending.current.id
  try{
   const r=await fetch('/api/flame-subscription?requestId='+encodeURIComponent(id),{headers:headers(),cache:'no-store',signal:AbortSignal.timeout(15000)})
   const b=await r.json();if(!r.ok)throw Error(b.error||'Unable to check purchase')
   setSubscription(b.subscription)
   if(b.purchase?.id){pending.current=null;setPendingPlan(null);try{localStorage.removeItem(storageKey)}catch{};setReceipt(b.purchase);onPurchased?.();notifyFlameUsage()}
   else setPurchaseNote('No completed receipt found yet. You can retry the same purchase reference without paying twice.')
  }catch(e){setError(e instanceof Error?e.message:'Purchase status unavailable. Your reference is retained.')}
  finally{setChecking(false);lock.current=false}
 }
 async function refill(quote:Quote){
  if(busy||loading||refreshError||lock.current||subscription?.exempt||!storageKey||settlementReady===false||walletBalance===null||walletBalance<quote.amountTrx)return
  if(pending.current&&pending.current.planId!==quote.planId){setError('A previous purchase is unconfirmed. Retry that same plan before selecting another.');return}
  setSelected(null)
  pending.current ||= {id:crypto.randomUUID(),planId:quote.planId}
  lock.current=true;reads.current.invalidate();setLoading(false);setPendingPlan(quote.planId)
  try{localStorage.setItem(storageKey,JSON.stringify(pending.current))}catch{setError('Purchase reference could not be saved on this device. Enable browser storage and retry.');lock.current=false;return}
  setBusy(true);setError('');setPurchaseNote('');setReceipt(null)
  try{
   const r=await fetch('/api/flame-subscription',{method:'POST',headers:headers(),signal:AbortSignal.timeout(30000),body:JSON.stringify({confirmation:'BUY FLAME USAGE',requestId:pending.current.id,planId:quote.planId,expectedUsdCents:quote.usdCents,maxAmountTrx:quote.amountTrx})})
   const b=await r.json();if(!r.ok){
    if(b.code==='PURCHASE_REJECTED'&&!String(b.error).startsWith('Purchase reference')){pending.current=null;setPendingPlan(null);try{localStorage.removeItem(storageKey)}catch{}}
    if(String(b.error).startsWith('Company settlement')){setSettlementReady(false);setQuotes([]);setSelected(null)}
    throw Error(b.code==='PURCHASE_REJECTED'&&!String(b.error).startsWith('Purchase reference')?String(b.error)+'. No wallet debit or units were recorded for this rejected purchase.':b.error)
   }
   if(!b.purchase?.id||!b.subscription)throw Error('Settlement response incomplete. Check the retained purchase reference.')
   pending.current=null;setPendingPlan(null);try{localStorage.removeItem(storageKey)}catch{};setSubscription(b.subscription);setWalletBalance(b.walletBalance==null?null:Number(b.walletBalance));setReceipt(b.purchase);onPurchased?.();notifyFlameUsage()
  }catch(e){setError(e instanceof Error?e.message:'Purchase not confirmed. Refresh and retry the same request.')}
  finally{setBusy(false);lock.current=false}
 }
 return <section className="my-2 rounded-xl border border-border p-3 text-sm text-foreground" aria-label="Flame usage subscription">
  <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-foreground">Flame · usage</strong><button type="button" disabled={busy||checking||loading} onClick={()=>{void refresh()}} className="underline">Refresh</button></div>
  {refreshError&&<p role="status" className="mt-2 text-sm text-muted-foreground">{subscription?'Showing last confirmed usage. Purchase quotes require a successful refresh.':'Usage could not be loaded.'} {refreshError}</p>}
  {!subscription?.exempt&&walletBalance!==null&&<div className="mt-3 rounded-xl border border-amber-500/25 bg-muted/20 p-4"><p className="text-xs text-muted-foreground">Available wallet value · {refreshError?'last confirmed':'current rate'}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{usd(walletBalance)}</p><p className="text-xs text-muted-foreground">{walletBalance.toLocaleString(undefined,{maximumFractionDigits:6})} TRX equivalent</p></div>}
  {subscription&&!subscription.exempt&&settlementReady===false&&<div className="mt-3 rounded-lg border border-amber-500/50 bg-muted/20 p-4" role="status"><strong>Purchasing temporarily unavailable</strong><p className="mt-1 text-sm">The company settlement wallet is not ready. The check does not change your remaining units or wallet balance. No additional wallet funding is required to correct this issue. Refresh after Administrations restores checkout.</p></div>}
  {selected&&<div ref={reviewRef} className="mt-4 rounded-xl border border-amber-500/50 bg-background p-4" aria-label="Review Flame purchase"><p className="text-xs text-muted-foreground">Purchase review</p><div className="mt-2 flex flex-wrap justify-between gap-2"><strong>{selected.name}</strong><strong>${(selected.usdCents/100).toFixed(2)} USD</strong></div><p className="mt-2 text-sm">{selected.units.toLocaleString()} usage units</p><p className="mt-2 text-xs text-muted-foreground">Maximum wallet debit: {selected.amountTrx} TRX. No automatic renewal.</p>{walletBalance!==null&&walletBalance<selected.amountTrx&&<p className="mt-2 text-sm text-destructive">Wallet balance is below this quote. {onFund?<button type="button" className="underline" onClick={onFund}>Fund wallet</button>:<Link href="/wallet/deposit-withdraw" className="underline">Fund wallet</Link>} or refresh your balance.</p>}<div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy||loading||checking||Boolean(refreshError)||settlementReady===false||walletBalance===null||walletBalance<selected.amountTrx} onClick={()=>void refill(selected)} className="rounded-lg bg-amber-300 px-4 py-3 font-semibold text-slate-950 disabled:opacity-50">Confirm purchase</button><button type="button" onClick={()=>setSelected(null)} className="rounded-lg border border-border px-4 py-3">Cancel</button></div></div>}
  <div ref={outcomeRef} aria-live="polite">
    {busy&&<div role="status" className="mt-3 rounded-xl border border-border p-4"><p className="font-medium">Settling your purchase…</p><p className="mt-1 text-xs text-muted-foreground">Waiting for the company to confirm wallet debit and usage credit. Do not submit again.</p><div className="mt-3 h-1 overflow-hidden rounded bg-muted"><div className="h-full w-1/3 animate-pulse rounded bg-amber-500 motion-reduce:animate-none"/></div></div>}
    {pendingPlan&&!busy&&<div className="mt-3 rounded-xl border border-border p-3"><p className="text-sm">Purchase reference retained. Check its recorded status before trying again.</p><button type="button" disabled={checking} onClick={()=>void recover()} className="mt-2 rounded-lg border border-border px-3 py-2 text-sm">{checking?'Checking…':'Check purchase status'}</button>{purchaseNote&&<p className="mt-2 text-xs text-muted-foreground">{purchaseNote}</p>}</div>}
    {receipt&&<div role="status" className="mt-4 rounded-xl border border-amber-500/40 bg-muted/20 p-4"><p className="text-xs font-medium text-muted-foreground">Purchase confirmed</p><p className="mt-1 text-xl font-semibold">{Number(receipt.units).toLocaleString()} units credited</p><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-2"><dt>Plan</dt><dd>{receipt.plan_id||'Flame'}</dd></div><div className="flex justify-between gap-2"><dt>Paid</dt><dd>${(Number(receipt.usd_cents)/100).toFixed(2)} USD</dd></div><div className="flex justify-between gap-2"><dt>Wallet debit</dt><dd>{Number(receipt.amount_trx).toLocaleString(undefined,{maximumFractionDigits:6})} TRX</dd></div>{receipt.balance_before!=null&&<div className="flex justify-between gap-2"><dt>Balance before</dt><dd>{Number(receipt.balance_before).toLocaleString()} TRX</dd></div>}{receipt.balance_after!=null&&<div className="flex justify-between gap-2"><dt>Balance after</dt><dd>{Number(receipt.balance_after).toLocaleString()} TRX</dd></div>}<div className="flex justify-between gap-2"><dt>Units now available</dt><dd>{subscription?.units.toLocaleString()||'Not retrieved'}</dd></div></dl><p className="mt-3 break-all text-xs text-muted-foreground">Receipt: {receipt.id}</p><Link href="/wallet/deposit-withdraw" className="mt-3 inline-block text-sm underline underline-offset-4">View financial history</Link></div>}
    {error&&<p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
  </div>
  {subscription?.exempt?<p className="mt-2">Administrations · company access. No usage subscription charge.</p>:subscription?<><p className="mt-2"><strong>{subscription.units.toLocaleString()} units available</strong> · {subscription.used.toLocaleString()} used{subscription.reserved>0?' · '+subscription.reserved+' reserved':''}</p><details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">How units are used</summary><p className="mt-1">Native reply {subscription.costs.native_reply} · advanced reply {subscription.costs.model_reply} · workshop operation {subscription.costs.workshop_operation} units · creative image {subscription.costs.creative_image} · written content {subscription.costs.creative_text} units. Navigation and previews are free. Enterprise materials and other charges remain separate.</p><div className="mt-3 space-y-2">{Object.entries(subscription.costs).map(([kind,cost])=><div key={kind} className="flex flex-wrap justify-between gap-1"><span>{({native_reply:'Native replies',model_reply:'Advanced replies',workshop_operation:'Workshop operations',creative_image:'Image creation',creative_text:'Writing'} as Record<string,string>)[kind]||kind}</span><span>{cost} units · up to {Math.floor(subscription.units/cost).toLocaleString()} at your current balance</span></div>)}</div></details><details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">My recorded usage by activity</summary>{subscription.activities===null||subscription.activities===undefined?<p>Activity history unavailable.</p>:!subscription.activities.length?<p>No metered activity has been recorded.</p>:<div className="mt-2 space-y-2">{subscription.activities.map(a=><p key={a.activity}>{({native_reply:'Native replies',model_reply:'Advanced replies',workshop_operation:'Workshop operations',creative_image:'Image creation',creative_text:'Writing',other:'Other recorded activity'} as Record<string,string>)[a.activity]||'Other'} · {a.used} used · {a.returned} returned · {a.reserved} reserved</p>)}</div>}</details><p className="mt-2 text-muted-foreground">Choose a plan by expected usage. No automatic renewal; unused units remain available.</p><div className="mt-2 grid gap-2">{subscription.plans.map(plan=>{const quote=quotes.find(q=>q.planId===plan.id);return <div key={plan.id} className="rounded-lg border border-border p-3"><div className="flex justify-between gap-2"><strong>{plan.name}</strong><strong className="text-foreground">${(plan.usdCents/100).toFixed(2)}</strong></div><p className="mt-1">{plan.units.toLocaleString()} usage units · {plan.description}</p>{quote&&<p className="mt-1 text-xs text-muted-foreground">{quote.amountTrx.toLocaleString(undefined,{maximumFractionDigits:6})} TRX at this quote{walletBalance!==null&&walletBalance<quote.amountTrx?' · Above wallet balance':''}</p>}<button type="button" disabled={busy||checking||loading||!quote||settlementReady===false||Boolean(pendingPlan&&pendingPlan!==plan.id)} onClick={()=>{if(quote){setError('');setSelected(quote)}}} className="mt-2 min-h-11 rounded-lg bg-amber-300 px-3 py-2 font-bold text-slate-950 disabled:opacity-40">{pendingPlan===plan.id?'Retry '+plan.name:'Select '+plan.name}</button></div>})}</div>{!quotes.length&&settlementReady!==false&&<p className="mt-2 text-foreground">{quoteError||'Live USD quote unavailable. Refresh to purchase.'}</p>}</>:<p className="mt-2">{loading?'Loading usage allowance…':'Usage allowance unavailable. Use Refresh to retry.'}</p>}
  {subscription&&!subscription.exempt&&<details className="mt-4 rounded-lg border border-border p-3"><summary className="cursor-pointer font-semibold">My recent purchase receipts</summary>{purchases===null?<p className="mt-2 text-sm text-muted-foreground">Receipt history unavailable. Refresh to retrieve it.</p>:!purchases.length?<p className="mt-2 text-sm text-muted-foreground">No purchases recorded.</p>:<ul className="mt-2 space-y-2">{purchases.map(p=><li key={p.id} className="rounded-md border border-border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{subscription.plans.find(plan=>plan.id===p.plan_id)?.name||'Flame usage'}</strong><strong>${(Number(p.usd_cents)/100).toFixed(2)} USD</strong></div><p>{Number(p.units).toLocaleString()} units · {Number(p.amount_trx).toLocaleString(undefined,{maximumFractionDigits:6})} TRX</p>{p.created_at&&<p className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString()}</p>}<p className="break-all text-xs text-muted-foreground">Receipt: {p.id}</p></li>)}</ul>}</details>}
  {subscription&&!subscription.exempt&&(onFund?<button type="button" onClick={onFund} className="mt-3 underline">Fund your WEAVE wallet</button>:<Link className="mt-3 inline-flex underline underline-offset-4" href="/wallet/deposit-withdraw">Fund your WEAVE wallet</Link>)}
 </section>
}