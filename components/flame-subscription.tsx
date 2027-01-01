'use client'
import {useEffect,useId,useRef,useState} from 'react'
import {useUsdValue} from '@/components/usd-value'
import {getClientToken} from '@/lib/client-auth'
import {useAuth} from '@/lib/auth-provider'
import Link from 'next/link'
import {Flame,RefreshCw,WalletCards,CheckCircle2} from 'lucide-react'
import styles from './flame-subscription.module.css'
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
 const panelId=useId()
 const [section,setSection]=useState<'plans'|'records'>('plans')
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
 const walletUsd=walletBalance===null?'':usd(walletBalance)
 const hasUsdEstimate=Boolean(walletUsd&&!walletUsd.startsWith('USD unavailable')&&walletUsd!=='—')
 const checkoutState=subscription?.exempt?'exempt':refreshError?'unavailable':settlementReady===false?'blocked':quotes.length?'ready':'unavailable'
 const trxText=(n:number|string)=>Number(n).toLocaleString(undefined,{maximumFractionDigits:6})
 const activityNames:Record<string,string>={native_reply:'Native replies',model_reply:'Advanced replies',workshop_operation:'Workshop operations',creative_image:'Image creation',creative_text:'Writing',other:'Other recorded activity'}
 return <section className={styles.panel} data-flame-usage-surface aria-label="Flame usage subscription">
  <header className={styles.header}>
   <div className={styles.brand}><span className={styles.emblem} aria-hidden="true"><Flame strokeWidth={1.8}/></span><div><p className={styles.eyebrow}>WEAVE · Prepaid access</p><h2>Flame · usage</h2></div></div>
   <button type="button" disabled={busy||checking||loading} onClick={()=>{void refresh()}} className={styles.secondary}><RefreshCw aria-hidden="true" size={17}/>Refresh</button>
  </header>
  <div className={styles.statusRail} aria-live="polite"><span data-state={loading?'checking':checkoutState}><i aria-hidden="true"/>{loading?'Retrieving account':checkoutState==='exempt'?'Company access':checkoutState==='ready'?'Purchase quotes available':checkoutState==='blocked'?'Settlement unavailable':'Purchase quotes unavailable'}</span><span>Prepaid service units · no automatic renewal</span></div>
  {refreshError&&<p role="status" className={styles.notice} data-tone="warning">{subscription?'Showing last confirmed usage. Purchase quotes require a successful refresh.':'Usage could not be loaded.'} {refreshError}</p>}
  {subscription?.exempt?<div className={styles.notice} data-tone="success"><strong>Administrations · company access</strong><p>No usage subscription charge.</p></div>:<div className={styles.overview} aria-label="Flame account balance">
   <div className={styles.readingPlate}><p className={styles.eyebrow}>{refreshError?'Last confirmed service allowance':'Service allowance'}</p>
    {subscription?<><strong className={styles.unitsBalance}>{subscription.units.toLocaleString()} units available</strong><dl className={styles.metrics}><div><dt>Units used</dt><dd>{subscription.used.toLocaleString()}</dd></div><div><dt>Units reserved</dt><dd>{subscription.reserved.toLocaleString()}</dd></div></dl><p className={styles.balanceHint}>Reserved units await confirmation.</p></>:<p>{loading?'Loading usage allowance…':'Usage allowance unavailable. Use Refresh to retry.'}</p>}
   </div>
   <div className={styles.walletPlate}><p className={styles.eyebrow}><WalletCards size={20} aria-hidden="true"/> WEAVE wallet · {refreshError?'last confirmed':'recorded balance'}</p>
    {walletBalance!==null?<><p className={styles.walletBalance}>{trxText(walletBalance)} <span>TRX</span></p><p className={styles.muted}>{hasUsdEstimate?<><strong>{walletUsd}</strong> estimated value in USD</>:'USD estimate unavailable'}</p></>:<p>Wallet balance not retrieved.</p>}
    <p className={styles.balanceHint}>Wallet funds are separate.</p>
   </div>
  </div>}
  {subscription&&!subscription.exempt&&settlementReady===false&&<div className={styles.notice} data-tone="warning" role="status"><strong>Purchasing temporarily unavailable</strong><p>The company settlement wallet is not ready. The check does not change your remaining units or wallet balance. No additional wallet funding is required to correct this issue. Refresh after Administrations restores checkout.</p></div>}
  {selected&&<div ref={reviewRef} className={styles.review} aria-label="Review Flame purchase">
   <p className={styles.eyebrow}>Purchase review</p><div className={styles.line}><h3>{selected.name}</h3><strong>${(selected.usdCents/100).toFixed(2)} USD</strong></div><p>{selected.units.toLocaleString()} usage units</p>
   <dl className={styles.rows}><div><dt>Maximum wallet debit</dt><dd>{selected.amountTrx} TRX</dd></div></dl><p className={styles.muted}>Debit requires your explicit confirmation. No automatic renewal.</p>
   {walletBalance!==null&&walletBalance<selected.amountTrx&&<div className={styles.notice} data-tone="warning"><p>Wallet balance is below this quote. Fund your wallet or refresh your balance.</p>{onFund?<button type="button" className={styles.secondary} onClick={onFund}>Fund wallet</button>:<Link href="/wallet/deposit-withdraw" className={styles.secondary}>Fund wallet</Link>}</div>}
   <div className={styles.actions}><button type="button" disabled={busy||loading||checking||Boolean(refreshError)||settlementReady===false||walletBalance===null||walletBalance<selected.amountTrx} onClick={()=>void refill(selected)} className={styles.primary}>Confirm purchase</button><button type="button" onClick={()=>setSelected(null)} className={styles.secondary}>Cancel</button></div>
  </div>}
  <div ref={outcomeRef} aria-live="polite" className={styles.outcomes}>
    {busy&&<div role="status" className={styles.notice} data-tone="progress"><strong>Settling your purchase…</strong><p>Waiting for the company to confirm wallet debit and usage credit. Do not submit again.</p><div className={styles.processingTrack} aria-hidden="true"><span/></div></div>}
    {pendingPlan&&!busy&&<div className={styles.notice} data-tone="warning"><strong>Purchase reference retained</strong><p>Check its recorded status before trying again.</p><button type="button" disabled={checking} onClick={()=>void recover()} className={styles.secondary}>{checking?'Checking…':'Check purchase status'}</button>{purchaseNote&&<p>{purchaseNote}</p>}</div>}
    {receipt&&<div role="status" className={styles.receipt}>
     <div className={styles.brand}><CheckCircle2 aria-hidden="true" size={28}/><div><p className={styles.eyebrow}>Purchase confirmed</p><h3>{Number(receipt.units).toLocaleString()} units credited</h3></div></div>
     <dl className={styles.rows}><div><dt>Plan</dt><dd>{subscription?.plans.find(plan=>plan.id===receipt.plan_id)?.name||receipt.plan_id||'Flame'}</dd></div><div><dt>Paid</dt><dd>${(Number(receipt.usd_cents)/100).toFixed(2)} USD</dd></div><div><dt>Wallet debit</dt><dd>{trxText(receipt.amount_trx)} TRX</dd></div>{receipt.balance_before!=null&&<div><dt>Balance before</dt><dd>{Number(receipt.balance_before).toLocaleString()} TRX</dd></div>}{receipt.balance_after!=null&&<div><dt>Balance after</dt><dd>{Number(receipt.balance_after).toLocaleString()} TRX</dd></div>}<div><dt>Units now available</dt><dd>{subscription?.units.toLocaleString()||'Not retrieved'}</dd></div></dl>
     <p className={styles.reference}>Receipt: {receipt.id}</p><Link href="/wallet/deposit-withdraw" className={styles.secondary}>View financial history</Link>
    </div>}
    {error&&<p role="alert" className={styles.notice} data-tone="error">{error}</p>}
  </div>
  {subscription&&!subscription.exempt&&<>
   <nav className={styles.sectionPicker} aria-label="Flame usage sections"><button type="button" aria-controls={panelId+'-plans'} aria-pressed={section==='plans'} onClick={()=>setSection('plans')}>Usage plans</button><button type="button" aria-controls={panelId+'-records'} aria-pressed={section==='records'} onClick={()=>setSection('records')}>Usage & receipts</button></nav>
   <div className={styles.workspace}>
   <section id={panelId+'-plans'} className={styles.group} data-active={section==='plans'} aria-label="Select a Flame usage plan">
    <h3>Refill your usage</h3><p className={styles.muted}>Choose a plan for your expected work. Unused units remain available.</p>
    <div className={styles.plans}>{subscription.plans.map(plan=>{const quote=quotes.find(q=>q.planId===plan.id);const quoteLabel=settlementReady===false?'Settlement unavailable':loading?'Retrieving purchase quote':pendingPlan&&pendingPlan!==plan.id?'Resolve the previous purchase first':!quote?'Live quote unavailable':walletBalance!==null&&walletBalance<quote.amountTrx?'Above wallet balance':null
     return <article key={plan.id} className={styles.plan} data-plan={plan.id}><div className={styles.line}><h4>{plan.name}</h4><strong>${(plan.usdCents/100).toFixed(2)} USD</strong></div><p className={styles.planUnits}><strong>{plan.units.toLocaleString()}</strong> usage units</p><p className={styles.planDescription}>{plan.description}</p>{quote&&<p className={styles.quote}>{trxText(quote.amountTrx)} TRX at this quote</p>}{quoteLabel&&<p className={styles.planState}>{quoteLabel}</p>}
      <button type="button" disabled={busy||checking||loading||!quote||settlementReady===false||Boolean(pendingPlan&&pendingPlan!==plan.id)} onClick={()=>{if(quote){setError('');setSelected(quote)}}} className={styles.primary}>{pendingPlan===plan.id?'Retry '+plan.name:'Select '+plan.name}</button></article>})}</div>
    {!quotes.length&&settlementReady!==false&&<p className={styles.notice} role="status">{quoteError||'Live USD quote unavailable. Refresh to purchase.'}</p>}
   </section>
   <section id={panelId+'-records'} className={styles.group} data-active={section==='records'} aria-label="Usage and purchase records">
    <h3>Usage and records</h3><p className={styles.muted}>Review recorded activity and actual costs.</p>
    <details className={styles.disclosure}><summary>How units are used</summary><div className={styles.detailBody}><p>Navigation and previews are free. Enterprise materials and other charges remain separate.</p><dl className={styles.rows}>{Object.entries(subscription.costs).map(([kind,cost])=><div key={kind}><dt>{activityNames[kind]||kind}</dt><dd>{cost} units · up to {Math.floor(subscription.units/cost).toLocaleString()} at your current balance</dd></div>)}</dl></div></details>
    <details className={styles.disclosure}><summary>My recorded usage by activity</summary><div className={styles.detailBody}>{subscription.activities===null||subscription.activities===undefined?<p>Activity history unavailable.</p>:!subscription.activities.length?<p>No metered activity has been recorded.</p>:<ul>{subscription.activities.map(a=><li key={a.activity}>{activityNames[a.activity]||'Other'} · {a.used} used · {a.returned} returned · {a.reserved} reserved</li>)}</ul>}</div></details>
    <details className={styles.disclosure}><summary>My recent purchase receipts</summary><div className={styles.detailBody}>{purchases===null?<p>Receipt history unavailable. Refresh to retrieve it.</p>:!purchases.length?<p>No purchases recorded.</p>:<ul>{purchases.map(p=><li key={p.id}><div className={styles.line}><strong>{subscription.plans.find(plan=>plan.id===p.plan_id)?.name||'Flame usage'}</strong><strong>${(Number(p.usd_cents)/100).toFixed(2)} USD</strong></div><p>{Number(p.units).toLocaleString()} units · {trxText(p.amount_trx)} TRX</p>{p.created_at&&<p className={styles.muted}>{new Date(p.created_at).toLocaleString()}</p>}<p className={styles.reference}>Receipt: {p.id}</p></li>)}</ul>}</div></details>
   </section>
   </div>
   <div className={styles.footer}><p>Wallet funding is separate from a prepaid usage purchase.</p>{onFund?<button type="button" onClick={onFund} className={styles.secondary}>Fund your WEAVE wallet</button>:<Link className={styles.secondary} href="/wallet/deposit-withdraw">Fund your WEAVE wallet</Link>}</div>
  </>}
 </section>
}
