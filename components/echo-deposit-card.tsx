'use client'

import Link from 'next/link'
import {useRef,useState,type FormEvent} from 'react'
import {useAuth} from '@/lib/auth-provider'

const roles=new Set(['admin','agent','bridger','client'])
const naira=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:2})

function toKobo(amount:string):number|null{
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount.trim()))return null
  const [base,cents='']=amount.trim().split('.')
  const value=Number(base)*100+Number(cents.padEnd(2,'0'))
  return value>=100&&value<=10_000_000_000?value:null
}

function checkoutUrl(value:unknown):string|null{
  if(typeof value!=='string')return null
  try{
    const url=new URL(value)
    return url.protocol==='https:'&&url.hostname==='checkout.paystack.com'&&!url.port&&!url.username&&!url.password&&url.pathname!=='/'?url.href:null
  }catch{return null}
}

export function EchoDepositCard({onRecorded}:{onRecorded?:()=>void}){
  const {user,token}=useAuth()
  if(!user?.id||!token||!roles.has(user.role||''))return <p role="status">Deposit setup is unavailable for this position.</p>
  return <PaystackDeposit key={user.id} token={token} onRecorded={onRecorded}/>
}

function PaystackDeposit({token,onRecorded}:{token:string;onRecorded?:()=>void}){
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
    let checkHistory=false
    try{
      const response=await fetch('/api/deposit/paystack',{
        method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({amount:review/100}),
      })
      if([400,401,403,423].includes(response.status)){
        setError('Checkout was not opened. Check the amount and current wallet access.');return
      }
      if(!response.ok)throw Error('Checkout not confirmed')
      const data=await response.json()
      const url=checkoutUrl(data.paymentLink)
      if(!url||data.success!==true||typeof data.reference!=='string'||!/^[a-zA-Z0-9.=-]{1,100}$/.test(data.reference)||
        !Number.isFinite(data.amountNgn)||Math.round(data.amountNgn*100)!==review)throw Error('Checkout not confirmed')
      setCheckout({url,reference:data.reference,kobo:review});checkHistory=true
    }catch{
      setUncertain(true);checkHistory=true
    }finally{
      lock.current=false;setBusy(false)
      if(checkHistory)onRecorded?.()
    }
  }
  return <div className="space-y-3">
    {checkout?<>
      <p role="status" className="text-sm">Checkout created for {naira.format(checkout.kobo/100)}. Your Main Wallet is not credited until payment is verified.</p>
      <p className="break-all text-xs">Reference: {checkout.reference}</p>
      <a href={checkout.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold">Open secure Paystack checkout</a>
      <p className="text-sm">Come back to Echo to check this deposit. Do not pay again while it is pending.</p>
    </>:uncertain?<>
      <p role="alert" className="text-sm">Echo couldn't confirm whether checkout was created. Check wallet history before trying again. If you already paid, do not pay again.</p>
      <Link href="/wallet/deposit-withdraw" prefetch={false} className="text-sm underline">Open official wallet</Link>
    </>:review!==null?<>
      <p className="text-sm">Amount: <strong>{naira.format(review/100)}</strong>. Destination: <strong>Your Weave Main Wallet</strong>.</p>
      <p className="text-sm">Paystack opens separately for authorization. Review any provider details there before paying. Echo does not collect payment credentials.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={()=>void initialize()} disabled={busy} className="min-h-11 rounded-lg border px-3 font-semibold">{busy?'Creating checkout…':'Create Paystack checkout'}</button>
        <button type="button" disabled={busy} onClick={()=>{setReview(null);setError('')}} className="min-h-11 rounded-lg border px-3">Change amount</button>
      </div>
    </>:<form onSubmit={reviewAmount} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Amount (NGN)<input type="text" inputMode="decimal" maxLength={12} autoComplete="off" value={amount} onChange={e=>setAmount(e.target.value)} className="min-h-11 rounded-lg border bg-transparent px-3"/></label>
      <button type="submit" className="min-h-11 rounded-lg border px-3 font-semibold">Review deposit</button>
    </form>}
    {error&&<p role="alert" className="text-sm">{error}</p>}
  </div>
}
