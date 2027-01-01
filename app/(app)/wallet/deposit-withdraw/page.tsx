'use client'

import {watchBalance,refreshBalance} from '@/lib/wallet-balance-client'
import {checkoutResult,checkoutUnconfirmed} from '@/lib/wallet-checkout'
import { useUsdValue } from '@/components/usd-value'
import { isStaffCurrencyRole } from '@/lib/flame-coin'

import { useAuth } from '@/lib/auth-provider'
import { Button } from '@/components/ui/button'
import { ArrowRight, ArrowDownToLine, ArrowUpFromLine, Wallet, Copy } from 'lucide-react'
import Link from 'next/link'
import { useContext, useEffect, useRef, useState } from 'react'
import { EchoWalletMode } from '@/lib/echo-wallet-ui'
import { visiblePoll } from '@/lib/visible-poll'
import { WalletActivityHistory } from '@/components/wallet-activity-history'
import {StandardPaystackWalletOption} from '@/components/echo-deposit-card'

type WithdrawalReview =
  | {method:'opay';amount:number;bankName:string;accountNumber:string;accountName:string;estimate:number|null}
  | {method:'tron';amount:number;address:string}

export default function WalletDepositWithdrawPage() {
  const embedded=useContext(EchoWalletMode)==='withdraw'
  const { user, token:sessionToken } = useAuth()
  const isOpayRole = isStaffCurrencyRole(user?.role)
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw'>('deposit')
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const usd = useUsdValue()
  const [balance,setBalance]=useState<number|null>(null)
  const [balanceError,setBalanceError]=useState('')
  const [historyVersion,setHistoryVersion]=useState(0)
  const [balanceUpdatedAt,setBalanceUpdatedAt]=useState<string|null>(null)
  const [loan,setLoan]=useState<number|null>(null)
  const [uncertainDeposit,setUncertainDeposit]=useState(false)
  const depositLock=useRef(false)
  const availableUsd=usd(balance===null?null:Math.max(balance,0))
  const noDollarQuote=availableUsd.startsWith('USD unavailable')
  const balanceLabel=balance===null?'—':balance.toLocaleString(undefined,{maximumFractionDigits:6})
  const [withdrawAddress, setWithdrawAddress] = useState('')
  const [flameCoinRate, setFlameCoinRate] = useState<number | null>(null)
  const [companyTrxWallet, setCompanyTrxWallet] = useState('')
  const [clientFundingState,setClientFundingState]=useState<'loading'|'blocked'|'unavailable'|'ready'>('loading')
  const [fundingRetry,setFundingRetry]=useState(0)
  const [depositTxHash, setDepositTxHash] = useState('')
  const [platformFeePercent, setPlatformFeePercent] = useState(5)
  const [withdrawBankName, setWithdrawBankName] = useState('')
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('')
  const [withdrawAccountName, setWithdrawAccountName] = useState('')
  const [review,setReview]=useState<WithdrawalReview|null>(null)
  const [withdrawalStatus,setWithdrawalStatus]=useState<'idle'|'error'|'pending'|'unknown'>('idle')
  const [withdrawalMessage,setWithdrawalMessage]=useState('')
  const [submittingWithdrawal,setSubmittingWithdrawal]=useState(false)
  const withdrawalInFlight=useRef(false)

  // Determine the correct dashboard route based on user role
  const getTerminalRoute = () => {
    if (!user) return '/dashboard'
    switch (user.role) {
      case 'admin': return '/admin/dashboard'
      case 'agent': return '/agent/dashboard'
      case 'bridger': return '/bridger/dashboard'
      default: return '/dashboard'
    }
  }

  // Naira rates belong to OPay payment positions, never to the Client TRX funding view.
  useEffect(() => {
    if (!user || !isOpayRole) {
      setFlameCoinRate(null)
      return
    }
    return visiblePoll(async signal=>{
      try{
        const response=await fetch('/api/rate/flame-coin-ngn',{signal,cache:'no-store'})
        const data=await response.json()
        if(!signal.aborted){
          setFlameCoinRate(response.ok&&data.source==='live'&&Number.isFinite(data.rate)&&data.rate>0?data.rate:null)
          if(Number.isFinite(data.platformFeePercent))setPlatformFeePercent(data.platformFeePercent)
        }
      }catch{if(!signal.aborted)setFlameCoinRate(null)}
    },60000)
  }, [user?.role, isOpayRole])

  useEffect(() => {
    setBalance(null);setLoan(null);setBalanceError('');setBalanceUpdatedAt(null)
    setUncertainDeposit(false)
    if(!user?.id)return
    return watchBalance(user.id,sessionToken,(snapshot,error)=>{
      setBalance(snapshot?.balance??null)
      setLoan(snapshot?.loan??null)
      setBalanceUpdatedAt(snapshot?.readAt??null)
      setBalanceError(error)
    })
  }, [user?.id,sessionToken])
  const fetchBalance=()=>{if(user?.id)refreshBalance(user.id,sessionToken)}

  useEffect(() => {
    setCompanyTrxWallet('')
    setClientFundingState('loading')
    if (embedded || user?.role !== 'client') return
    if(!sessionToken){setClientFundingState('unavailable');return}
    // Only the current owner-authorized Client funding route discloses instructions.
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),12000)
    let active=true
    fetch('/api/deposit/tron',{cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+sessionToken}})
      .then(async res => {
        const data=await res.json().catch(()=>null)
        if(!active)return
        if(!res.ok || !data?.success){setClientFundingState('unavailable');return}
        if(!data.fundingEnabled){setClientFundingState('blocked');return}
        if(typeof data.companyTrxWallet!=='string'||!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(data.companyTrxWallet)){setClientFundingState('unavailable');return}
        setCompanyTrxWallet(data.companyTrxWallet);setClientFundingState('ready')
      })
      .catch(()=>{if(active)setClientFundingState('unavailable')})
      .finally(()=>clearTimeout(timeout))
    return ()=>{active=false;clearTimeout(timeout);controller.abort()}
  }, [embedded,user?.id,user?.role,sessionToken,fundingRetry])

  // Paystack redirects back only after server-side verification is attempted.
  useEffect(() => {
    if (embedded || !user || (!isOpayRole&&user.role!=='client')) return
    const paymentStatus = new URLSearchParams(window.location.search).get('deposit')
    if (paymentStatus === 'verified') {
      setMessage('Checkout returned. Check your wallet history for verified payment and any recorded credit.')
      void fetchBalance()
      void fetchClientDeposits()
    } else if (paymentStatus === 'pending' || paymentStatus === 'verification_pending') {
      setMessage('Payment not yet confirmed. Your wallet will be credited only after Paystack verifies the payment.')
      void fetchClientDeposits()
    }
  }, [embedded,user?.id])

  const fetchClientDeposits = () => setHistoryVersion(v=>v+1)

  if (!user) {
    return null
  }

  const handleDeposit = async () => {
    if(!isOpayRole||depositLock.current||uncertainDeposit)return
    const ngnAmount = Number(amount)
    if (!Number.isFinite(ngnAmount) || ngnAmount < 1 || ngnAmount>1e8 || Math.abs(ngnAmount*100-Math.round(ngnAmount*100))>0.000001) {
      setMessage('Enter ₦1 to ₦100,000,000 with up to two decimal places.')
      return
    }
    depositLock.current=true
    setLoading(true)
    setMessage('')
    try {
      const token = localStorage.getItem('ssb_auth_token')
      const response = await fetch('/api/deposit/paystack', {
        method: 'POST',signal:AbortSignal.timeout(20000),
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
        },
        body: JSON.stringify({ amount: ngnAmount }),
      })
      const data = await response.json().catch(()=>null)
      const result=checkoutResult(response.status,data,Math.round(ngnAmount*100))
      if(result.state==='blocked'){setMessage(result.message);return}
      if(result.state==='unknown')throw Error('Paystack checkout could not be initialized')
      window.dispatchEvent(new Event('weave:deposit-attempt'))
      window.location.href = data.paymentLink
    } catch {
      window.dispatchEvent(new Event('weave:deposit-attempt'))
      setUncertainDeposit(true)
      fetchClientDeposits()
    } finally {
      depositLock.current=false
      setLoading(false)
    }
  }

  const handleTronDeposit=async()=>{
    if(user.role!=='client'||!companyTrxWallet||clientFundingState!=='ready'||!sessionToken||loading||depositLock.current)return
    const amountTrx=Number(amount),txHash=depositTxHash.trim().toLowerCase()
    if(!Number.isFinite(amountTrx)||amountTrx<=0||amountTrx>1_000_000_000||Math.abs(Math.round(amountTrx*1e6)-amountTrx*1e6)>0.000001||! /^[0-9a-f]{64}$/.test(txHash)){
      setMessage('Enter the exact TRX transfer amount (up to 6 decimals) and 64-character transaction hash. Do not send another payment.');return
    }
    depositLock.current=true
    setLoading(true);setMessage('')
    try{
      const response=await fetch('/api/deposit/tron',{method:'POST',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessionToken},body:JSON.stringify({amountTrx,txHash})})
      const data=await response.json().catch(()=>null)
      if(!data){throw Error('Deposit request outcome is unknown. Check your history. Keep the original transaction hash and do not send another payment.')}
      if(!response.ok||!data.success){
        if(response.status===503){setFundingRetry(n=>n+1)}
        throw Error((typeof data.error==='string'?data.error:'Unable to submit deposit.')+' Keep the original transaction hash; do not send another payment.')
      }
      if(typeof data.depositId!=='string'||data.status!=='pending'||Number(data.amountTrx)!==amountTrx){throw Error('Deposit request outcome is unknown. Check your history. Keep the original transaction hash and do not send another payment.')}
      setMessage('Deposit submitted. Pending blockchain and Administrations confirmation. No TRX has been credited yet.')
      setAmount('');setDepositTxHash('');fetchClientDeposits()
    }catch(error){
      const text=error instanceof Error?error.message:''
      setMessage(text.includes('do not send another payment')||text.includes('Do not send another payment')?text:'Deposit request outcome is unknown. Check your history. Keep the original transaction hash and do not send another payment.')
      fetchClientDeposits()
    }finally{depositLock.current=false;setLoading(false)}
  }

  const copyPlatformWallet = () => {
    if (!companyTrxWallet) return
    navigator.clipboard.writeText(companyTrxWallet)
    setMessage('Wallet address copied to clipboard!')
    setTimeout(() => setMessage(''), 3000)
  }

  const withdrawalEstimate=flameCoinRate!==null&&Number.isFinite(flameCoinRate)&&flameCoinRate>0&&
    Number.isFinite(platformFeePercent)&&platformFeePercent>=0&&platformFeePercent<=100&&Number(amount)>=10
      ?Number(amount)*flameCoinRate*(1-platformFeePercent/100):null

  const reviewWithdrawal=()=>{
    if(withdrawalInFlight.current||withdrawalStatus==='unknown')return
    setWithdrawalMessage('');setWithdrawalStatus('idle')
    const requested=Number(amount)
    const fail=(text:string)=>{setWithdrawalStatus('error');setWithdrawalMessage(text)}
    if(!Number.isFinite(requested)||requested<10||Math.abs(Math.round(requested*1e6)-requested*1e6)>0.000001)return fail('Enter at least 10 TRX with up to six decimals.')
    if(balance===null||requested>balance)return fail('The available wallet balance does not cover this amount.')
    if(isOpayRole){
      if(withdrawalEstimate===null)return fail('Live TRX/NGN rate unavailable. Try again when the rate returns.')
      const bankName=withdrawBankName.trim(),accountNumber=withdrawAccountNumber.trim(),accountName=withdrawAccountName.trim()
      if(!bankName||!accountNumber||!accountName)return fail('Enter all three bank details in this private form.')
      setReview({method:'opay',amount:requested,bankName,accountNumber,accountName,estimate:withdrawalEstimate})
    }else{
      const address=withdrawAddress.trim()
      if(!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address))return fail('Enter a validly formatted TRON wallet address.')
      setReview({method:'tron',amount:requested,address})
    }
  }

  const confirmWithdrawal=async()=>{
    if(!review||withdrawalInFlight.current||withdrawalStatus==='unknown')return
    const reviewed=review
    const token=localStorage.getItem('ssb_auth_token')
    if(!token){setWithdrawalStatus('error');setWithdrawalMessage('Sign in again before submitting a withdrawal.');setReview(null);return}
    withdrawalInFlight.current=true
    setSubmittingWithdrawal(true)
    const uncertain=()=>{
      setWithdrawalStatus('unknown')
      setWithdrawalMessage('The request outcome is unknown. Check withdrawal history before trying again. No automatic retry was made.')
      setReview(null)
      fetchClientDeposits()
    }
    try{
      const payload=reviewed.method==='opay'
        ?{amount:reviewed.amount,bankName:reviewed.bankName,accountNumber:reviewed.accountNumber,accountName:reviewed.accountName}
        :{amount:reviewed.amount,address:reviewed.address}
      const endpoint=reviewed.method==='opay'?'/api/wallet/withdraw/opay':'/api/wallet/withdraw'
      const response=await fetch(endpoint,{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(20000),
      })
      if(response.status>=500){uncertain();return}
      const data=await response.json()
      if(!response.ok||data?.success!==true){
        if(response.ok){uncertain();return}
        setWithdrawalStatus('error')
        setWithdrawalMessage(typeof data?.error==='string'?data.error:'The withdrawal request was not accepted.')
        setReview(null);return
      }
      const reference=typeof data.reference==='string'&&/^[A-Za-z0-9_.:-]{1,120}$/.test(data.reference)?data.reference:''
      setWithdrawalStatus('pending')
      setWithdrawalMessage('Withdrawal request submitted. Pending Administrations review; payment has not been sent.'+(reference?' Reference: '+reference+'.':''))
      setReview(null);setAmount('');setWithdrawAddress('');setWithdrawBankName('');setWithdrawAccountNumber('');setWithdrawAccountName('')
      void fetchBalance();fetchClientDeposits()
    }catch{uncertain()}
    finally{withdrawalInFlight.current=false;setSubmittingWithdrawal(false)}
  }

  const withdrawalFields='min-w-0 w-full rounded-lg border border-border bg-background px-3 py-3 text-base text-foreground'
  const estimateText=(estimate:number|null)=>estimate===null?'Unavailable until submission.':'₦'+estimate.toLocaleString(undefined,{maximumFractionDigits:2})+' (estimate, not guaranteed)'
  const withdrawalFace=<section className="min-w-0 rounded-xl bg-background text-foreground" aria-label="Private wallet withdrawal">
    <h2 className="text-xl font-bold">{isOpayRole?'Withdraw via OPay (NGN)':'Withdraw TRX'}</h2>
    <p className="mt-2 text-sm text-muted-foreground">Enter payout details here in the private wallet form, not in the conversation.</p>
    {balanceError&&<p role="alert" className="mt-2 text-sm text-foreground">{balanceError} <button type="button" onClick={()=>void fetchBalance()} className="underline">Retry wallet balance</button></p>}
    {withdrawalMessage&&<p role="status" data-withdrawal-status={withdrawalStatus} className="mt-3 rounded-lg border border-slate-600 p-3 text-sm">{withdrawalMessage}</p>}
    {withdrawalStatus==='unknown'?null:review?
      <div data-wallet-withdraw-review="true" className="mt-4 grid gap-3 rounded-lg border border-amber-300/40 p-4">
        <h3 className="font-semibold">Review withdrawal</h3>
        <dl className="grid gap-2 text-sm">
          <div><dt className="font-semibold">Amount</dt><dd>{review.amount.toLocaleString(undefined,{maximumFractionDigits:6})} TRX · {usd(review.amount)}</dd></div>
          {review.method==='opay'?<>
            <div><dt className="font-semibold">Bank destination entered</dt><dd className="break-words">{review.bankName} · {review.accountNumber} · {review.accountName}</dd></div>
            <div><dt className="font-semibold">Estimated payout</dt><dd>{estimateText(review.estimate)}{review.estimate!==null?' after the '+platformFeePercent+'% platform fee':''}</dd></div>
          </>:<div><dt className="font-semibold">TRON destination entered</dt><dd className="break-all">{review.address}</dd></div>}
        </dl>
        <p className="text-sm text-muted-foreground">Check the destination yourself. Confirming submits a request for Administrations review, not a payment.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={submittingWithdrawal} onClick={()=>setReview(null)}>Edit withdrawal</Button>
          <Button type="button" disabled={submittingWithdrawal} onClick={()=>void confirmWithdrawal()}>{submittingWithdrawal?'Submitting…':'Confirm withdrawal request'}</Button>
        </div>
      </div>:
      <div className="mt-4 grid gap-4">
        <label className="grid min-w-0 gap-2 text-sm font-semibold">Withdrawal amount (TRX)
          <input type="number" min={10} step="any" className={withdrawalFields} value={amount} onChange={event=>setAmount(event.target.value)}/>
        </label>
        <p className="text-sm text-muted-foreground">Wallet balance: {balanceLabel} TRX · {usd(balance)} · Minimum: 10 TRX.</p>
        {Number(amount)>0&&<p className="text-sm text-muted-foreground">Current USD value: {usd(Number(amount))}{isOpayRole?' · Estimated net payout: '+estimateText(withdrawalEstimate):''}</p>}
        {isOpayRole?<>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">Bank name<input type="text" maxLength={120} className={withdrawalFields} value={withdrawBankName} onChange={event=>setWithdrawBankName(event.target.value)}/></label>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">Account number<input type="text" inputMode="numeric" maxLength={40} className={withdrawalFields} value={withdrawAccountNumber} onChange={event=>setWithdrawAccountNumber(event.target.value)}/></label>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">Account name<input type="text" maxLength={160} className={withdrawalFields} value={withdrawAccountName} onChange={event=>setWithdrawAccountName(event.target.value)}/></label>
        </>:<label className="grid min-w-0 gap-2 text-sm font-semibold">TRON wallet address<input type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={34} className={withdrawalFields} value={withdrawAddress} onChange={event=>setWithdrawAddress(event.target.value)}/></label>}
        <Button type="button" onClick={reviewWithdrawal} disabled={balance===null}>Review withdrawal</Button>
      </div>}
  </section>

  if(embedded)return <div data-echo-wallet-withdrawal="true">{withdrawalFace}</div>


  return (
    <section aria-label="Value Movement Engine" data-wallet-workspace className="mx-auto w-full min-w-0 max-w-xl rounded-2xl bg-background px-4 pb-6 text-foreground sm:p-6">
      <header className="flex items-center justify-between gap-2 py-2">
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><Wallet className="size-5"/>Wallet</h1>
        <Link href={getTerminalRoute()} className="inline-flex min-h-11 items-center gap-1 text-sm underline">Back to work <ArrowRight className="size-4"/></Link>
      </header>

      <div className="rounded-2xl border border-border bg-muted/50 p-4">
        <p className="text-sm font-medium">Available balance</p>
        <p className="my-1 break-words text-3xl font-semibold tabular-nums">{noDollarQuote?balanceLabel+' TRX':availableUsd}</p>
        <p className="text-sm tabular-nums">{noDollarQuote?'USD quote unavailable':<>{balance!==null&&balance<0?'Net balance · ':''}{balanceLabel} TRX</>}</p>
        {balance!==null&&balance<0&&<div className="mt-2 border-t border-border pt-2 text-sm">
          {loan!==null&&<p>Estimated entry loan outstanding · {loan.toLocaleString(undefined,{maximumFractionDigits:6})} TRX</p>}
          {(loan===null||loan< -balance)&&<p>Check your financial record for the {loan===null?'negative':'remaining'} balance.</p>}
          <Link className="inline-flex min-h-11 items-center underline" href="/ledger">Review financial record</Link>
        </div>}
        {isOpayRole&&balance!==null&&flameCoinRate!==null&&<p className="mt-1 text-sm">Net value · {(balance*flameCoinRate).toLocaleString('en-NG',{style:'currency',currency:'NGN'})}</p>}
        {balanceUpdatedAt&&<p className="mt-2 text-xs text-muted-foreground">Last checked {new Date(balanceUpdatedAt).toLocaleTimeString()}</p>}
        {balanceError&&<p role="alert" className="mt-2 text-sm">{balanceError} {balance!==null?'Showing the last confirmed amount.':''} <button onClick={fetchBalance} className="underline">Retry</button></p>}
      </div>

      <div className="my-4 grid grid-cols-2 gap-2">
        {(['deposit','withdraw'] as const).map(tab=>{
          const Icon=tab==='deposit'?ArrowDownToLine:ArrowUpFromLine
          return <Button key={tab} aria-pressed={activeTab===tab} disabled={submittingWithdrawal||loading}
            variant={activeTab===tab?'default':'outline'} className="min-h-11 gap-2"
            onClick={()=>{
              if(tab===activeTab)return
              setActiveTab(tab);setAmount('');setMessage('');setReview(null)
            }}>
            <Icon className="size-4"/>{tab==='deposit'?'Deposit':'Withdraw'}
          </Button>
        })}
      </div>

      {activeTab==='deposit'&&isOpayRole&&<div className="grid min-w-0 gap-3">
        <label className="grid min-w-0 gap-2 text-sm font-semibold">Amount to deposit (NGN)
          <input type="number" inputMode="decimal" min="1" max="100000000" step="0.01" value={amount}
            disabled={loading||uncertainDeposit} onChange={event=>{setAmount(event.target.value);setMessage('')}}
            placeholder="Enter naira amount" className="min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base"/>
        </label>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(3.2rem,1fr))] gap-1.5">
          {[1000,5000,10000,50000,100000].map(amt=>
            <button key={amt} type="button" disabled={loading||uncertainDeposit} aria-pressed={Number(amount)===amt}
              onClick={()=>{setAmount(String(amt));setMessage('')}}
              className="min-h-11 whitespace-nowrap rounded-lg border border-border text-sm font-medium aria-pressed:bg-muted">
              ₦{amt/1000}k
            </button>)}
        </div>
        {flameCoinRate===null?<p className="text-sm" role="status">Waiting for the live TRX rate. Checkout will unlock when it arrives.</p>:
          <p className="text-sm text-muted-foreground">1 TRX ≈ ₦{flameCoinRate.toFixed(2)}
            {Number(amount)>0&&<> · Estimated credit {(Number(amount)/flameCoinRate).toLocaleString(undefined,{maximumFractionDigits:6})} TRX</>}
          </p>}
        {message&&<p role="status" className="text-sm">{message}</p>}
        {uncertainDeposit?<p role="alert" className="rounded-lg border border-border p-3 text-sm">{checkoutUnconfirmed}</p>:
          <Button onClick={handleDeposit} disabled={loading||!amount||flameCoinRate===null} className="min-h-12 w-full">
            {loading?'Opening Paystack…':'Continue to Paystack'}
          </Button>}
        <p className="text-xs text-muted-foreground">Weave credits your wallet after Paystack verifies payment.</p>
      </div>}
          {activeTab==='deposit'&&user.role==='client'&&<StandardPaystackWalletOption onRecorded={()=>{fetchClientDeposits();fetchBalance()}}/>}
          {activeTab==='deposit' && user.role==='client' && <section className="min-w-0 rounded-xl bg-background text-foreground">
            <h2 className="text-xl font-bold">Deposit TRX (TRON)</h2>
            <p className="mt-2 text-sm text-muted-foreground">Native TRX only on the TRON network. Your wallet is valued in USD at the current TRX rate. Send a transfer only when the Company receiving address is available in this account; submit the exact transfer details for verification before wallet credit.</p>
            <div className="mt-5 rounded-lg border border-slate-700 p-4">
              <p className="text-xs text-muted-foreground">Company TRON wallet</p>
              <p role="status" className="mt-2 break-all font-mono text-sm">{clientFundingState==='ready'?companyTrxWallet:clientFundingState==='loading'?'Checking authorized receiving instructions…':clientFundingState==='blocked'?'Company TRX funding is disabled until payment authorization and receiving wallet ownership are verified. Do not send payment.':'Unable to confirm deposit availability. Do not send payment until the receiving address is confirmed.'}</p>
              {clientFundingState!=='ready'&&<Button type="button" variant="outline" className="mt-3" onClick={()=>setFundingRetry(n=>n+1)} disabled={clientFundingState==='loading'}>Refresh deposit availability</Button>}
              {clientFundingState!=='ready'&&<p className="mt-3 text-xs text-muted-foreground">If you already transferred TRX, keep the original transaction hash and contact Administrations for reconciliation. Do not send another payment.</p>}
              {companyTrxWallet&&<Button type="button" variant="outline" className="mt-3 gap-2" onClick={copyPlatformWallet}><Copy className="h-4 w-4"/>Copy address</Button>}
            </div>
            <div className="mt-5 grid gap-4">
              <label className="grid min-w-0 gap-2 text-sm font-semibold">Exact amount sent (TRX)<input className={withdrawalFields} type="number" min="0.000001" step="0.000001" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
              {Number(amount)>0&&<p className="text-sm text-muted-foreground">Current USD equivalent: {usd(Number(amount))}</p>}
              <label className="grid min-w-0 gap-2 text-sm font-semibold">TRON transaction hash<input className={withdrawalFields} type="text" value={depositTxHash} onChange={e=>setDepositTxHash(e.target.value)} maxLength={64} autoCapitalize="none" autoCorrect="off" spellCheck={false}/></label>
              {message&&<p role="status" className="rounded-lg border border-slate-600 p-3 text-sm">{message}</p>}
              <Button type="button" disabled={loading||clientFundingState!=='ready'||!companyTrxWallet||!amount||!depositTxHash} onClick={()=>void handleTronDeposit()}>{loading?'Submitting…':'Submit TRX deposit for verification'}</Button>
            </div>
          </section>}
          {activeTab === 'withdraw' && withdrawalFace}

          <div data-client-tron-deposits="history"><WalletActivityHistory key={user.id} refreshVersion={historyVersion} onRefresh={()=>void fetchBalance()} /></div>
    </section>
  )
}
