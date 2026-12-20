'use client'

import { useUsdValue } from '@/components/usd-value'
import { isStaffCurrencyRole } from '@/lib/flame-coin'

import { useAuth } from '@/lib/auth-provider'
import { Button } from '@/components/ui/button'
import { ArrowRight, ArrowDownToLine, ArrowUpFromLine, Wallet, Copy, Check, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useContext, useEffect, useRef, useState } from 'react'
import { EchoWalletMode } from '@/lib/echo-wallet-ui'
import { visiblePoll } from '@/lib/visible-poll'
import { WalletActivityHistory } from '@/components/wallet-activity-history'

type WithdrawalReview =
  | {method:'opay';amount:number;bankName:string;accountNumber:string;accountName:string;estimate:number|null}
  | {method:'tron';amount:number;address:string}

export default function WalletDepositWithdrawPage() {
  const embedded=useContext(EchoWalletMode)==='withdraw'
  const { user } = useAuth()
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
  const balanceLabel=balance===null?'—':balance.toLocaleString(undefined,{maximumFractionDigits:6})
  const [withdrawAddress, setWithdrawAddress] = useState('')
  const [flameCoinRate, setFlameCoinRate] = useState<number | null>(null)
  const [companyTrxWallet, setCompanyTrxWallet] = useState('')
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
    setBalance(null)
    setBalanceError('')
    setBalanceUpdatedAt(null)
    void fetchBalance()
    if (user) {
      void fetchClientDeposits()
    }
  }, [user?.id, isOpayRole])

  useEffect(() => {
    if (embedded || user?.role !== 'client') return
    // Only an authorized Client funding route may disclose payment instructions.
    const token=localStorage.getItem('ssb_auth_token')
    setCompanyTrxWallet('')
    fetch('/api/deposit/tron',{cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{}})
      .then(res => res.json())
      .then(data => {
        if (!data.success || !data.fundingEnabled) return
        setCompanyTrxWallet(data.companyTrxWallet || '')
      })
      .catch(() => {})
  }, [embedded,user,isOpayRole])

  // Keep both wallet balance and deposit status current while the page is visible.
  useEffect(() => {
    if (!user?.id) return
    return visiblePoll(signal => fetchBalance(signal), 20000, false)
  }, [user?.id, isOpayRole])

  // Paystack redirects back only after server-side verification is attempted.
  useEffect(() => {
    if (embedded || !user || !isOpayRole) return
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

  const fetchBalance = async (signal?:AbortSignal) => {
    if (!user) return
    try {
      const token = localStorage.getItem('ssb_auth_token')
      const response = await fetch('/api/wallet/balance', {
        cache:'no-store',signal:signal||AbortSignal.timeout(10000),
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      })
      const data = await response.json()
      const newValue=Number((data?.trxBalance ?? data?.flameCoinBalance))
      if (!response.ok || !data?.success || (data.trxBalance ?? data.flameCoinBalance)==null || !Number.isFinite(newValue)) {
        throw new Error(data?.error || 'Persistent wallet balance could not be loaded')
      }
      setBalance(newValue)
      setBalanceUpdatedAt(data.recordedAt || new Date().toISOString())
      setBalanceError('')
    } catch (e) {
      console.error('Failed to fetch balance:', e)
      setBalanceError(e instanceof Error?e.message:'Wallet balance unavailable')
    }
  }

  if (!user) {
    return null
  }

  const handleDeposit = async () => {
    if(!isOpayRole)return
    const ngnAmount = Number(amount)
    if (!Number.isFinite(ngnAmount) || ngnAmount < 1) {
      setMessage('Enter a valid NGN amount of at least ₦1')
      return
    }
    setLoading(true)
    setMessage('')
    try {
      const token = localStorage.getItem('ssb_auth_token')
      const response = await fetch('/api/deposit/paystack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': 'Bearer ' + token } : {}),
        },
        body: JSON.stringify({ amount: ngnAmount }),
      })
      const data = await response.json()
      if (!response.ok || !data.success || !data.paymentLink) throw new Error(data.error || 'Paystack checkout could not be initialized')
      window.location.href = data.paymentLink
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Error processing deposit')
      fetchClientDeposits()
    } finally {
      setLoading(false)
    }
  }

  const handleTronDeposit=async()=>{
    if(user.role!=='client'||!companyTrxWallet||loading)return
    const amountTrx=Number(amount),txHash=depositTxHash.trim().toLowerCase()
    if(!Number.isFinite(amountTrx)||amountTrx<=0||Math.abs(Math.round(amountTrx*1e6)-amountTrx*1e6)>0.000001||! /^[0-9a-f]{64}$/.test(txHash)){
      setMessage('Enter the exact TRX transfer amount (up to 6 decimals) and 64-character transaction hash.');return
    }
    setLoading(true);setMessage('')
    try{
      const token=localStorage.getItem('ssb_auth_token')
      const response=await fetch('/api/deposit/tron',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({amountTrx,txHash})})
      const data=await response.json()
      if(!response.ok||!data.success)throw Error(data.error||'Unable to submit deposit.')
      setMessage('Deposit submitted. Pending blockchain and Administrations confirmation. No TRX has been credited yet.')
      setAmount('');setDepositTxHash('');fetchClientDeposits()
    }catch(error){setMessage(error instanceof Error?error.message:'Unable to submit deposit. Check history before retrying.')}
    finally{setLoading(false)}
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

  const withdrawalFields='w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white'
  const estimateText=(estimate:number|null)=>estimate===null?'Unavailable until submission.':'₦'+estimate.toLocaleString(undefined,{maximumFractionDigits:2})+' (estimate, not guaranteed)'
  const withdrawalFace=<section className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-white sm:p-6" aria-label="Private wallet withdrawal">
    <h2 className="text-xl font-bold">{isOpayRole?'Withdraw via OPay (NGN)':'Withdraw TRX'}</h2>
    <p className="mt-2 text-sm text-slate-300">Enter payout details here in the private wallet form, not in the conversation.</p>
    {balanceError&&<p role="alert" className="mt-2 text-sm text-amber-200">{balanceError} <button type="button" onClick={()=>void fetchBalance()} className="underline">Retry wallet balance</button></p>}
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
        <p className="text-sm text-slate-300">Check the destination yourself. Confirming submits a request for Administrations review, not a payment.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={submittingWithdrawal} onClick={()=>setReview(null)}>Edit withdrawal</Button>
          <Button type="button" disabled={submittingWithdrawal} onClick={()=>void confirmWithdrawal()}>{submittingWithdrawal?'Submitting…':'Confirm withdrawal request'}</Button>
        </div>
      </div>:
      <div className="mt-4 grid gap-4">
        <label className="grid gap-2 text-sm font-semibold">Withdrawal amount (TRX)
          <input type="number" min={10} step="any" className={withdrawalFields} value={amount} onChange={event=>setAmount(event.target.value)}/>
        </label>
        <p className="text-sm text-slate-300">Wallet balance: {balanceLabel} TRX · {usd(balance)} · Minimum: 10 TRX.</p>
        {Number(amount)>0&&<p className="text-sm text-slate-300">Current USD value: {usd(Number(amount))}{isOpayRole?' · Estimated net payout: '+estimateText(withdrawalEstimate):''}</p>}
        {isOpayRole?<>
          <label className="grid gap-2 text-sm font-semibold">Bank name<input type="text" maxLength={120} className={withdrawalFields} value={withdrawBankName} onChange={event=>setWithdrawBankName(event.target.value)}/></label>
          <label className="grid gap-2 text-sm font-semibold">Account number<input type="text" inputMode="numeric" maxLength={40} className={withdrawalFields} value={withdrawAccountNumber} onChange={event=>setWithdrawAccountNumber(event.target.value)}/></label>
          <label className="grid gap-2 text-sm font-semibold">Account name<input type="text" maxLength={160} className={withdrawalFields} value={withdrawAccountName} onChange={event=>setWithdrawAccountName(event.target.value)}/></label>
        </>:<label className="grid gap-2 text-sm font-semibold">TRON wallet address<input type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={34} className={withdrawalFields} value={withdrawAddress} onChange={event=>setWithdrawAddress(event.target.value)}/></label>}
        <Button type="button" onClick={reviewWithdrawal} disabled={balance===null}>Review withdrawal</Button>
      </div>}
  </section>

  if(embedded)return <div data-echo-wallet-withdrawal="true">{withdrawalFace}</div>


  return (
    <main className="mx-auto w-full max-w-5xl p-3 md:p-6">
      <section className="weave-system-depth overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-[#030a15]/72">
        <header className="border-b border-white/10 bg-[radial-gradient(circle_at_14%_0%,rgba(34,211,238,.13),transparent_34%),radial-gradient(circle_at_88%_0%,rgba(16,185,129,.07),transparent_28%)] p-5 md:p-7">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <Link href={getTerminalRoute()} className="inline-flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.14em] text-sky-300">
                Return to operating room <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <p className="mt-4 weave-word-presence text-[9px] font-black uppercase tracking-[0.22em] text-cyan-300">Value Movement Engine</p>
              <h1 className="mt-2 text-2xl font-black text-white md:text-3xl">Wallet · Deposits and withdrawals</h1>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">Manage your wallet and review the records behind each payment, credit and withdrawal.</p>
            </div>
            <div className="rounded-xl border border-cyan-300/15 bg-cyan-400/[0.05] px-4 py-3 text-right">
              <p className="text-[8px] font-black uppercase tracking-wider text-cyan-300">Current position</p>
              <p className="mt-1 text-sm font-black capitalize text-white">{user.role}</p>
            </div>
          </div>
        </header>

        <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-[1fr_280px]">
          <section className="min-w-0">

          {/* Balance Card */}
          <div className="group relative mb-6">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-cyan-500 to-blue-500 rounded-xl opacity-30 blur"></div>
            <div className="relative bg-slate-900/80 backdrop-blur-xl border border-slate-700 rounded-xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Current Balance</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-cyan-400">{usd(balance)}</span>

                  </div>
                  <p className="mt-1 text-sm text-slate-300">{balanceLabel} TRX</p>
                  <p className="mt-2 text-[10px] text-slate-400">
                    {balanceUpdatedAt ? 'Last persisted balance: '+new Date(balanceUpdatedAt).toLocaleString()
                      : 'Loading persistent wallet balance…'}
                  </p>
                  {balanceError && <p role="alert" className="mt-2 text-xs text-amber-200">
                    {balanceError}. {balance===null?'No balance assumed.':'Showing the last confirmed amount.'}
                  </p>}
                  {isOpayRole && (
                    <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
                      {flameCoinRate!==null&&<Check className="h-3 w-3 text-green-500" />}
                      {balance!==null&&flameCoinRate!==null ? 'Naira equivalent: ₦'+(balance*flameCoinRate).toLocaleString('en-NG',{maximumFractionDigits:2}) : 'Live naira quote unavailable'}
                    </p>
                  )}
                </div>
                <Wallet className="h-12 w-12 text-cyan-400/50" />
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-6">
            <Button
              onClick={() => {setActiveTab('deposit');setAmount('');setMessage('');setReview(null)}}
              className={`flex-1 gap-2 ${
                activeTab === 'deposit'
                  ? 'bg-gradient-to-r from-green-500 to-emerald-500 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              <ArrowDownToLine className="h-4 w-4" />
              Deposit
            </Button>
            <Button
              onClick={() => {setActiveTab('withdraw');setAmount('');setMessage('');setReview(null)}}
              className={`flex-1 gap-2 ${
                activeTab === 'withdraw'
                  ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              <ArrowUpFromLine className="h-4 w-4" />
              Withdraw
            </Button>
          </div>

          {/* Deposit Tab */}
          {activeTab === 'deposit' && isOpayRole && (
            <div className="space-y-6">
              <div className="group relative">
                <div className="absolute -inset-0.5 bg-gradient-to-r from-green-500 to-emerald-500 rounded-2xl opacity-20 blur"></div>
                <div className="relative bg-slate-900/80 backdrop-blur-xl border border-slate-700 rounded-2xl p-8">
                  <>
                    <h2 className="text-xl font-bold text-white mb-4">Deposit via Paystack (NGN)</h2>
                    <p className="text-slate-400 text-sm mb-6">
                      Pay securely through the Company Paystack checkout. Weave verifies the payment server-side and credits your Main Wallet. No manual receipt submission is required.
                    </p>
                    <div className="mb-6 grid grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-xl">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Exchange Rate</p>
                        <p className="text-cyan-400 font-bold">{flameCoinRate ? `1 TRX = ₦${flameCoinRate.toFixed(2)}` : 'Rate confirmed at checkout'}</p>
                      </div>
                      <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-xl">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Balance display</p>
                        <p className="text-white font-bold">USD</p>
                      </div>
                    </div>
                    <div className="mb-6">
                      <label className="block text-sm font-semibold text-white mb-3">Amount to Deposit (NGN)</label>
                      <input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter Naira amount" className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-green-500 focus:ring-1 focus:ring-green-500" />
                      {flameCoinRate && Number(amount) > 0 && <p className="mt-2 text-sm text-slate-300">Estimated wallet credit: {(Number(amount)/flameCoinRate).toLocaleString(undefined,{maximumFractionDigits:6})} TRX · {usd(Number(amount) / flameCoinRate)}</p>}
                    </div>
                  </>

                  {/* Quick Amounts */}
                  <div className="mb-6">
                    <p className="text-sm text-slate-400 mb-3">Quick select (NGN):</p>
                    <div className="grid grid-cols-5 gap-2">
                      {[1000, 5000, 10000, 50000, 100000].map((amt) => (
                        <button
                          key={amt}
                          onClick={() => setAmount(amt.toString())}
                          className="px-2 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 hover:border-green-500 rounded-lg text-[10px] text-white transition-all font-mono"
                        >
                          {amt >= 1000 ? `${amt/1000}k` : amt}
                        </button>
                      ))}
                    </div>
                  </div>

                  {message && (
                    <div className={`p-3 rounded-lg mb-6 text-sm ${message.includes('verified') || message.includes('Success') || message.includes('copied') ? 'bg-green-500/20 border border-green-500/50 text-green-300' : 'bg-red-500/20 border border-red-500/50 text-red-300'}`}>
                      {message}
                    </div>
                  )}

                  <Button
                    onClick={handleDeposit}
                    disabled={loading || !amount || flameCoinRate===null}
                    className="w-full bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white border-0 py-6 text-lg"
                  >
                    {loading ? 'Opening Paystack...' : 'Continue to Paystack'}
                  </Button>

                  <p className="text-xs text-slate-500 text-center mt-4">
                    Payment is verified by Paystack and Weave before your wallet is credited. Withdrawals remain on their existing method.
                  </p>
                </div>
              </div>

            </div>
          )}

          {activeTab==='deposit' && user.role==='client' && <section className="rounded-2xl border border-slate-700 bg-slate-900/80 p-5 text-white sm:p-8">
            <h2 className="text-xl font-bold">Deposit TRX (TRON)</h2>
            <p className="mt-2 text-sm text-slate-300">Send native TRX only on the TRON network. Your wallet is valued in USD at the current TRX rate. Submit the exact transfer details for verification before wallet credit.</p>
            <div className="mt-5 rounded-lg border border-slate-700 p-4">
              <p className="text-xs text-slate-400">Company TRON wallet</p>
              <p className="mt-2 break-all font-mono text-sm">{companyTrxWallet||'Company TRX funding is unavailable until payment authorization and receiving wallet are confirmed. Do not send payment.'}</p>
              {companyTrxWallet&&<Button type="button" variant="outline" className="mt-3 gap-2" onClick={copyPlatformWallet}><Copy className="h-4 w-4"/>Copy address</Button>}
            </div>
            <div className="mt-5 grid gap-4">
              <label className="grid gap-2 text-sm font-semibold">Exact amount sent (TRX)<input className={withdrawalFields} type="number" min="0.000001" step="0.000001" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
              {Number(amount)>0&&<p className="text-sm text-slate-300">Current USD equivalent: {usd(Number(amount))}</p>}
              <label className="grid gap-2 text-sm font-semibold">TRON transaction hash<input className={withdrawalFields} type="text" value={depositTxHash} onChange={e=>setDepositTxHash(e.target.value)} maxLength={64} autoCapitalize="none" autoCorrect="off" spellCheck={false}/></label>
              {message&&<p role="status" className="rounded-lg border border-slate-600 p-3 text-sm">{message}</p>}
              <Button type="button" disabled={loading||!companyTrxWallet||!amount||!depositTxHash} onClick={()=>void handleTronDeposit()}>{loading?'Submitting…':'Submit TRX deposit for verification'}</Button>
            </div>
          </section>}
          {activeTab === 'withdraw' && withdrawalFace}

          <div data-client-tron-deposits="history"><WalletActivityHistory key={user.id} refreshVersion={historyVersion} onRefresh={()=>void fetchBalance()} /></div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-3xl border border-emerald-300/15 bg-emerald-400/[0.04] p-4">
              <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-300"/><p className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-300">Value causality</p></div>
              <div className="mt-3 space-y-2 text-xs font-semibold text-slate-300">
                <p>External value → deposit record.</p>
                <p>Deposit record → verification.</p>
                <p>Verification → wallet credit.</p>
                <p>Wallet balance → participation or withdrawal.</p>
              </div>
            </section>

            <section className="rounded-3xl border border-sky-300/15 bg-sky-400/[0.04] p-4">
              <div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-sky-300"/><p className="text-[9px] font-black uppercase tracking-[0.18em] text-sky-300">Recorded balance</p></div>
              <p className="mt-3 text-2xl font-black text-white">{usd(balance)}</p>
              <p className="text-xs font-black text-slate-300">{balanceLabel} TRX</p>
              <Link href="/ledger" className="mt-4 inline-flex w-full items-center justify-between rounded-xl border border-sky-300/15 bg-sky-400/[0.06] px-3 py-2.5 text-[10px] font-black uppercase tracking-[0.1em] text-sky-100">Open Record <ArrowRight className="h-3.5 w-3.5"/></Link>
            </section>

            <section className="rounded-3xl border border-amber-300/15 bg-amber-400/[0.04] p-4">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-amber-300">Referral separation</p>
              <p className="mt-3 text-xs leading-5 text-slate-300">Referral movement no longer appears inside Wallet because value transfer and role referral are separate systems. Bridger referral continuity remains in the Bridger Operating Room where it is actually recorded.</p>
            </section>
          </aside>
        </div>
      </section>
    </main>
  )
}
