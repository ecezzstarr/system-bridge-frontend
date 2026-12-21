'use client'

import Link from 'next/link'
import {useRef,useState,type FormEvent} from 'react'
import {useAuth} from '@/lib/auth-provider'

import {isStaffCurrencyRole} from '@/lib/flame-coin'
import {checkoutResult,checkoutUnconfirmed} from '@/lib/wallet-checkout'
const naira=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:2})

function toKobo(amount:string):number|null{
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount.trim()))return null
  const [base,cents='']=amount.trim().split('.')
  const value=Number(base)*100+Number(cents.padEnd(2,'0'))
  return value>=100&&value<=10_000_000_000?value:null
}

export function EchoDepositCard({onRecorded}:{onRecorded?:(reference:string)=>void}){
  const {user,token}=useAuth()
  if(user?.role==='client')return <Link href="/wallet/deposit-withdraw" className="inline-flex min-h-11 items-center underline">Open TRX deposit</Link>
  if(!user?.id||!token||!isStaffCurrencyRole(user.role))return <p role="status">Deposit setup is unavailable for this position.</p>
  return <PaystackDeposit key={user.id} token={token} onRecorded={onRecorded}/>
}

function PaystackDeposit({token,onRecorded}:{token:string;onRecorded?:(reference:string)=>void}){
  const [amount,setAmount]=useState('')
  const [review,setReview]=useState<number|null>(null)
  const [checkout,setCheckout]=useState<{url:string;reference:string;kobo:number}|null>(null)
  const [error,setError]=useState('')
  const [uncertain,setUncertain]=useState(false)
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  function reviewAmount(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const value=toKobo(amount)
    if(value===null){setError('Enter ₦1 to ₦100,000,000 with no more than two decimal places.');return}
    setError('');setReview(value)
  }
  async function initialize(){
    if(review===null||checkout||uncertain||lock.current)return
    lock.current=true;setBusy(true);setError('')
    let checkHistory=false,reference=''
    try{
      const response=await fetch('/api/deposit/paystack',{
        method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({amount:review/100}),
      })
      const result=checkoutResult(response.status,await response.json().catch(()=>null),review)
      if(result.state==='blocked'){setError(result.message);return}
      if(result.state==='unknown'){setUncertain(true);checkHistory=true;return}
      reference=result.reference
      setCheckout({url:result.url,reference:result.reference,kobo:review});checkHistory=true
    }catch{
      setUncertain(true);checkHistory=true
    }finally{
      lock.current=false;setBusy(false)
      if(checkHistory)onRecorded?.(reference)
    }
  }
  return <div className="space-y-3">
    {checkout?<>
      <p role="status" className="text-sm">Checkout ready · {naira.format(checkout.kobo/100)}</p>
      <p className="break-all text-xs">Reference: {checkout.reference}</p>
      <a href={checkout.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold">Open secure Paystack checkout</a>
      <p className="text-sm">If you paid, wait for verification. Do not pay twice.</p>
    </>:uncertain?<>
      <p role="alert" className="text-sm">{checkoutUnconfirmed}</p>
      <Link href="/wallet/deposit-withdraw" prefetch={false} className="text-sm underline">Open official wallet</Link>
    </>:review!==null?<>
      <p className="text-sm">Amount: <strong>{naira.format(review/100)}</strong>. Destination: <strong>Your Weave Main Wallet</strong>.</p>
      <p className="text-sm">You’ll authorize payment on Paystack.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={()=>void initialize()} disabled={busy} className="min-h-11 rounded-xl bg-primary px-4 font-semibold text-primary-foreground">{busy?'Creating checkout…':'Create Paystack checkout'}</button>
        <button type="button" disabled={busy} onClick={()=>{setReview(null);setError('')}} className="min-h-11 rounded-lg border px-3">Change amount</button>
      </div>
    </>:<form onSubmit={reviewAmount} className="flex flex-wrap items-end gap-2">
      <label className="grid w-full min-w-0 gap-1 text-sm">Amount (NGN)<input type="text" inputMode="decimal" maxLength={12} autoComplete="off" value={amount} onChange={e=>setAmount(e.target.value)} className="min-h-11 min-w-0 rounded-lg border bg-transparent px-3 text-base"/></label>
      <button type="submit" className="min-h-11 rounded-lg border px-3 font-semibold">Review deposit</button>
    </form>}
    {error&&<p role="alert" className="text-sm">{error}</p>}
  </div>
}
