'use client'

import Link from 'next/link'
import {useEffect,useLayoutEffect,useRef,useState,type FormEvent} from 'react'
import {useAuth} from '@/lib/auth-provider'

import {isStaffCurrencyRole} from '@/lib/flame-coin'
import {checkoutResult,checkoutUnconfirmed} from '@/lib/wallet-checkout'
import {ArrowRight,Info,ShieldCheck} from 'lucide-react'
import styles from './wallet-luxury.module.css'
const naira=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:2})

function toKobo(amount:string):number|null{
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount.trim()))return null
  const [base,cents='']=amount.trim().split('.')
  const value=Number(base)*100+Number(cents.padEnd(2,'0'))
  return value>=100&&value<=10_000_000_000?value:null
}

export function EchoDepositCard({onRecorded}:{onRecorded?:(reference:string)=>void}){
  const {user,token}=useAuth()
  if(user?.role==='client')return <><StandardPaystackWalletOption onRecorded={onRecorded}/><Link href="/wallet/deposit-withdraw" className={styles.secondary}>Open TRX deposit <ArrowRight aria-hidden="true"/></Link></>
  if(!user?.id||!token||!isStaffCurrencyRole(user.role))return <p role="status">Deposit setup is unavailable for this position.</p>
  return <PaystackDeposit key={user.id} token={token} onRecorded={onRecorded}/>
}

/** Show only proven Standard ownership; never infer entitlement from the UI. */
export function StandardPaystackWalletOption({onRecorded}:{onRecorded?:(reference:string)=>void}){
  const {user,token}=useAuth()
  const [state,setState]=useState<{ownerId:string;eligible:boolean;available:boolean;reason:string}|null>(null)
  const [version,setVersion]=useState(0)
  useEffect(()=>{
    setState(null)
    if(user?.role!=='client'||!user.id||!token)return
    const controller=new AbortController()
    fetch('/api/deposit/standard-paystack',{cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+token}})
      .then(async res=>{const data=await res.json();if(res.ok&&data.success===true&&typeof data.eligible==='boolean'&&typeof data.available==='boolean'&&!controller.signal.aborted)setState({...data,ownerId:user.id})})
      .catch(()=>{})
    return ()=>controller.abort()
  },[user?.id,user?.role,token,version])
  if(!state?.eligible||!token||!user?.id||state.ownerId!==user.id)return null
  return <section aria-label="Standard Paystack wallet deposit" className={styles.operation}>
    <h2>Deposit with Paystack</h2>
    <p className={styles.subtle}>Pay naira to Weave; verified funds are recorded in your existing Main TRX Wallet. No separate account or on-chain purchase.</p>
    {state.available?<PaystackDeposit key={user.id} token={token} standardOwnerId={user.id} onRecorded={onRecorded}/>:<>
      <p role="status" className={styles.fundingWarning}>{state.reason==='wallet_unavailable'?'Your primary wallet needs attention.':state.reason==='payment_configuration_unavailable'?'Paystack configuration is not verified.':'This deposit method is awaiting verified merchant and applicable regulatory authorization.'} Do not send a payment yet.</p>
      <button type="button" onClick={()=>setVersion(v=>v+1)} className={styles.secondary}>Check deposit availability</button>
    </>}
  </section>
}

function PaystackDeposit({token,onRecorded,standardOwnerId}:{token:string;onRecorded?:(reference:string)=>void;standardOwnerId?:string}){
  const [amount,setAmount]=useState('')
  const [review,setReview]=useState<number|null>(null)
  const [checkout,setCheckout]=useState<{url:string;reference:string;kobo:number;trx?:number}|null>(null)
  const [error,setError]=useState('')
  const [uncertain,setUncertain]=useState(false)
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const requestId=useRef<string|null>(null)
  const reviewAction=useRef<HTMLButtonElement>(null)
  // The review is an explicit user transition, not a checkout. Keep its
  // confirm control visible inside the short mobile Flame reading channel.
  useLayoutEffect(()=>{
    if(review!==null&&!checkout&&!uncertain)reviewAction.current?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  },[review,checkout,uncertain])

  const attemptKey=standardOwnerId?'weave-standard-deposit-attempt:'+standardOwnerId:null
  useEffect(()=>{if(attemptKey&&sessionStorage.getItem(attemptKey))setUncertain(true)},[attemptKey])
  function reviewAmount(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const value=toKobo(amount)
    if(value===null){setError('Enter ₦1 to ₦100,000,000 with no more than two decimal places.');return}
    setError('');setReview(value)
    if(standardOwnerId)requestId.current=crypto.randomUUID()
  }
  async function initialize(){
    if(review===null||checkout||uncertain||lock.current)return
    if(standardOwnerId&&(!requestId.current||!attemptKey))return
    if(attemptKey&&requestId.current)sessionStorage.setItem(attemptKey,requestId.current)
    lock.current=true;setBusy(true);setError('')
    let checkHistory=false,reference=''
    try{
      const response=await fetch('/api/deposit/paystack',{
        method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({amount:review/100,...(standardOwnerId?{requestId:requestId.current}:{})}),
      })
      const data=await response.json().catch(()=>null)
      const result=checkoutResult(response.status,data,review)
      if(result.state==='blocked'){if(attemptKey)sessionStorage.removeItem(attemptKey);setError(result.message);return}
      if(result.state==='unknown'){setUncertain(true);checkHistory=true;return}
      reference=result.reference
      setCheckout({url:result.url,reference:result.reference,kobo:review,trx:typeof data?.trxAmount==='number'&&Number.isFinite(data.trxAmount)?data.trxAmount:undefined});checkHistory=true
    }catch{
      setUncertain(true);checkHistory=true
    }finally{
      lock.current=false;setBusy(false)
      if(checkHistory)onRecorded?.(reference)
    }
  }
  return <div className={styles.echoDeposit}>
    {checkout?<>
      <div className={styles.quote}><p role="status">Checkout ready</p><strong>{naira.format(checkout.kobo/100)}</strong><p className={styles.reference}>Reference: {checkout.reference}</p></div>
      {standardOwnerId&&checkout.trx!==undefined&&<p className={styles.subtle}>Internal wallet credit after verification: {checkout.trx.toLocaleString(undefined,{maximumFractionDigits:6})} TRX</p>}
      <a href={checkout.url} target="_blank" rel="noopener noreferrer" className={styles.primary}>Open secure Paystack checkout <ArrowRight aria-hidden="true"/></a>
      <div className={styles.notice} data-tone="warning"><Info aria-hidden="true"/><p>If you paid, wait for verification. Do not pay twice.</p></div>
    </>:uncertain?<>
      <div role="alert" className={styles.notice} data-tone="warning"><Info aria-hidden="true"/><p>{checkoutUnconfirmed}</p></div>
      <Link href="/wallet/deposit-withdraw" prefetch={false} className={styles.secondary}>Open official wallet <ArrowRight aria-hidden="true"/></Link>
      {attemptKey&&<button type="button" onClick={()=>{sessionStorage.removeItem(attemptKey);requestId.current=null;setUncertain(false);setReview(null);setAmount('')}} className={styles.secondary}>I checked my history; start a new deposit</button>}
    </>:review!==null?<>
      <div className={styles.reviewPanel}><div className={styles.reviewTitle}><ShieldCheck aria-hidden="true"/><h3>Review deposit</h3></div>
        <dl className={styles.reviewFacts}><div><dt>Amount</dt><dd>{naira.format(review/100)}</dd></div><div><dt>Destination</dt><dd>Your Weave Main Wallet</dd></div></dl>
        <p className={styles.subtle}>You’ll authorize payment on Paystack.</p>
      </div>
      <div className={styles.actionRow}>
        <button ref={reviewAction} type="button" onClick={()=>void initialize()} disabled={busy} className={styles.primary}>{busy?'Creating checkout…':'Create Paystack checkout'}</button>
        <button type="button" disabled={busy} onClick={()=>{setReview(null);setError('')}} className={styles.secondary}>Change amount</button>
      </div>
    </>:<form onSubmit={reviewAmount} className={styles.form}>
      <label className={styles.label}>Amount (NGN)<input type="text" inputMode="decimal" maxLength={12} autoComplete="off" value={amount} onChange={e=>setAmount(e.target.value)} className={styles.field}/></label>
      <button type="submit" className={styles.primary}>Review deposit <ArrowRight aria-hidden="true"/></button>
    </form>}
    {error&&<div role="alert" className={styles.notice} data-tone="danger"><Info aria-hidden="true"/><p>{error}</p></div>}
  </div>
}
