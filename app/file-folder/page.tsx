'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'

const FileFolderMechanizedPreview=dynamic(
 () => import('@/components/public/file-folder-mechanized-preview'),
 {ssr:false,loading:()=> <div className="flex h-full items-center justify-center text-sm text-white">Preparing your tier model…</div>}
)
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Crown,
  FileKey2,
  FolderOpen,
  Loader2,
  Radio,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WeaveLogo } from '@/components/weave-logo'
import {type CheckoutCatalog,exactTrx,formatTransfer,receivingAddress,transferWarning} from '@/lib/file-folder-transfer'
import { FILE_FOLDER_PRICING, getFileFolderTier } from '@/lib/file-folder-pricing'
import {normalizeFileFolderReferral,fileFolderReferralPreviewHref} from '@/lib/file-folder-referral'
import { normalizeFileFolderTrxReference } from '@/lib/file-folder-payment-reference'
import { readFileFolderCheckoutResponse } from '@/lib/file-folder-checkout-response'
import EmployeeClientTicketCrossing from '@/components/public/employee-client-ticket-crossing'

const STORAGE_KEY = 'weave:public-file-folder-purchase'
const RETURN_KEY = 'weave:public-file-folder-return-token'
const USDT_QUOTE_KEY = 'weave:file-folder-usdt-quote-v1'
type UsdtCheckout = { quote:{id:string;tier:'standard'|'premium'|'plus';amountTrx:number;amountUsdt:number;recipient:string;expiresAt:number;bridgeCode?:string;referralExpiresAt?:number},quoteToken:string }

interface PendingPurchase {
  id: string
  accessToken: string
  status: string
  fileNumber?: string | null
  amountFlameCoin?: number
  paymentAsset?: 'TRX'|'USDT'
  amountUsdt?: number|null
}

function authHeaders(json = false): Record<string, string> {
  let token: string | null = null
  try { token = typeof window !== 'undefined' ? window.localStorage.getItem('ssb_auth_token') : null } catch {}
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export default function PublicFileFolderPurchasePage() {
  const [staffOfferToken, setStaffOfferToken] = useState('')
  const [bridgeCode,setBridgeCode]=useState<string|null>(null)
  const [checkoutInitialized,setCheckoutInitialized]=useState(false)
  const [invalidReferral,setInvalidReferral]=useState(false)
  const [originalRetry,setOriginalRetry]=useState<string|null>(null)
  const [referralNotice,setReferralNotice]=useState('')
  const [tier, setTier] = useState<'standard' | 'premium' | 'plus'>('standard')
  const [quoteOnly, setQuoteOnly] = useState(false)
  const [showTierModel,setShowTierModel]=useState(false)
  const [standardAmount, setStandardAmount] = useState(String(FILE_FOLDER_PRICING.standardMinimumFlameCoin))
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [reference, setReference] = useState('')
  const [catalog, setCatalog] = useState<CheckoutCatalog|null>(null)
  const [savedTerms,setSavedTerms]=useState(false)
  const [proofOnly,setProofOnly]=useState(false)
  const [asset,setAsset]=useState<'trx'|'usdt'>('trx')
  const [usdtAvailable,setUsdtAvailable]=useState(false)
  const [usdtQuote,setUsdtQuote]=useState<UsdtCheckout|null>(null)
  const [quoteLoading,setQuoteLoading]=useState(false)
  const [retryProof,setRetryProof]=useState(false)
  const [now,setNow]=useState(Date.now())
  const [walletLoading, setWalletLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')
  const [purchase, setPurchase] = useState<PendingPurchase | null>(null)
  const [registerUrl, setRegisterUrl] = useState('')

  const amount = tier === 'plus' ? FILE_FOLDER_PRICING.plusTrx : tier === 'premium' ? FILE_FOLDER_PRICING.premiumFlameCoin : Number(standardAmount)
  const amountTier = getFileFolderTier(amount, tier)
  const validAmount = amountTier === tier && (tier!=='standard'||exactTrx(standardAmount))
  const wallet=validAmount&&!walletLoading&&!purchase&&!invalidReferral?receivingAddress(catalog,tier,amount,asset,Boolean(bridgeCode)):''
  const hash=normalizeFileFolderTrxReference(reference)
  const recovering=Boolean(originalRetry&&originalRetry===hash)
  const quoteMatches=Boolean(usdtQuote&&usdtQuote.quote.tier===tier&&usdtQuote.quote.amountTrx===amount&&
    (usdtQuote.quote.bridgeCode||null)===bridgeCode&&typeof usdtQuote.quoteToken==='string'&&usdtQuote.quoteToken.trim()&&
    Number.isFinite(usdtQuote.quote.amountUsdt)&&usdtQuote.quote.amountUsdt>0&&exactTrx(String(usdtQuote.quote.amountUsdt)))
  const quoteLive=quoteMatches&&Boolean(usdtQuote&&wallet&&usdtAvailable&&usdtQuote.quote.recipient===wallet&&
    Number.isFinite(usdtQuote.quote.expiresAt)&&usdtQuote.quote.expiresAt>Math.max(now,Date.now())&&
    (!bridgeCode||typeof usdtQuote.quote.referralExpiresAt==='number'&&usdtQuote.quote.referralExpiresAt>=usdtQuote.quote.expiresAt))
  const proofReady=asset==='usdt'?quoteMatches:Boolean(wallet)||recovering||(proofOnly&&!invalidReferral&&Boolean(hash))
  const showTransfer=Boolean(wallet)&&!retryProof&&!proofOnly&&!busy&&!reference.trim()&&(asset==='trx'||quoteLive)
  const canSubmit=validAmount&&!walletLoading&&Boolean(hash)&&proofReady&&(!originalRetry||recovering)
  const returningClient = registerUrl.startsWith('/client/system-switch')

  const stage = useMemo(() => {
    if (purchase?.status === 'confirmed' && purchase.fileNumber) return 5
    if (purchase?.status === 'rejected') return 4
    if (purchase) return 4
    if (reference.trim()) return 3
    if (name.trim() && phone.trim() && validAmount) return 2
    return 1
  }, [purchase, reference, name, phone, validAmount])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setStaffOfferToken(params.get('staffOffer') || '')
    const requestedTier = params.get('tier')?.toLowerCase()
    setQuoteOnly(requestedTier === 'pro')
    if (requestedTier === 'standard' || requestedTier === 'premium' || requestedTier === 'plus') setTier(requestedTier)
    let code=normalizeFileFolderReferral(params.get('bridgeCode'))
    let invalid=params.has('bridgeCode')&&!code
    try {
      const savedQuote=window.localStorage.getItem(USDT_QUOTE_KEY)
      if(savedQuote){const saved=JSON.parse(savedQuote);if(saved?.quote?.id&&saved?.quoteToken&&['standard','premium','plus'].includes(saved.quote.tier)){setUsdtQuote(saved);setAsset('usdt');code=normalizeFileFolderReferral(saved.quote.bridgeCode);invalid=false;setQuoteOnly(false);setTier(saved.quote.tier);if(saved.quote.tier==='standard')setStandardAmount(String(saved.quote.amountTrx))}}
      const stored = window.localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed?.id && /^[A-Za-z0-9_-]{43}$/.test(parsed?.accessToken||'')) {
          // A committed paid proof retains its own referral, terms and asset.
          code=normalizeFileFolderReferral(parsed.bridgeCode);invalid=false;setQuoteOnly(false)
          setAsset(parsed.asset==='usdt'?'usdt':'trx');setUsdtQuote(null)
          if (parsed.tier === 'plus' || parsed.tier === 'premium' || parsed.tier === 'standard') setTier(parsed.tier)
          setPurchase({id:String(parsed.id),accessToken:String(parsed.accessToken),status:'pending_admin_confirmation'})
          setMessage('Restoring your File Folder purchase while Administrations verification continues.')
          setBridgeCode(code);setCheckoutInitialized(true);setWalletLoading(false)
          return
        }
      }
      const retry = window.localStorage.getItem(RETURN_KEY)
      if (retry) {
        const saved = JSON.parse(retry)
        const hash = normalizeFileFolderTrxReference(saved?.reference)
        if (hash && /^[A-Za-z0-9_-]{43}$/.test(saved?.token || '')) {
          setOriginalRetry(hash);setReference(hash);setRetryProof(true);setQuoteOnly(false)
          code=normalizeFileFolderReferral(saved.bridgeCode);invalid=false
          if(['standard','premium','plus'].includes(saved.tier)&&getFileFolderTier(Number(saved.amountTrx),saved.tier)===saved.tier){
            setSavedTerms(true);setTier(saved.tier);if(saved.tier==='standard')setStandardAmount(String(saved.amountTrx))
            if(saved.asset==='trx'||saved.asset==='usdt')setAsset(saved.asset)
            if(saved.asset!=='usdt')setUsdtQuote(null)
          }
          setMessage('Your previous transaction hash is saved. Enter your original prospect details and retry the same submission; do not pay again.')
        }
      }
    } catch {}
    setBridgeCode(code);setInvalidReferral(invalid);setCheckoutInitialized(true)
  }, [])

  useEffect(() => {
    if(!checkoutInitialized)return
    if(invalidReferral){setCatalog(null);setUsdtAvailable(false);setWalletLoading(false);setReferralNotice('This referral is invalid. Do not send a payment. Open your original referral or keep any original proof.');return}
    if(purchase){setCatalog(null);setUsdtAvailable(false);setWalletLoading(false);return}
    let active=true;let expiryTimer:number|undefined;setWalletLoading(true)
    fetch('/api/bridge/file-folder'+(bridgeCode?'?bridgeCode='+encodeURIComponent(bridgeCode):''), { cache: 'no-store',redirect:'error' })
      .then(async response=>{
        const data=await response.json().catch(()=>null)
        if(!active)return
        setCatalog(response.ok?data:null);setUsdtAvailable(response.ok&&data?.success===true&&Array.isArray(data?.depositMethods)&&data.depositMethods.includes('USDT'))
        if(bridgeCode){
          setReferralNotice(response.ok?'Your original Weave referral is connected to this checkout.':data?.error||'Referral or checkout unavailable. Do not send funds.')
          if(response.ok&&data?.referralExpiresAt){
            const remaining=Date.parse(data.referralExpiresAt)-Date.now()
            if(Number.isFinite(remaining))expiryTimer=window.setTimeout(()=>{setCatalog(null);setUsdtAvailable(false);setReferralNotice('This referral has expired. Do not send payment; retain your original transaction hash.')},Math.max(0,remaining))
          }
        }
      })
      .catch(()=>{if(active){setCatalog(null);setUsdtAvailable(false);if(bridgeCode)setReferralNotice('Referral connection unavailable. Keep any original proof; do not pay again.')}})
      .finally(()=>{if(active)setWalletLoading(false)})
    return()=>{active=false;if(expiryTimer!==undefined)window.clearTimeout(expiryTimer)}
  }, [checkoutInitialized,bridgeCode,invalidReferral,purchase?.id])

  useEffect(() => {
    if (!purchase?.id || !purchase.accessToken || !['pending_payment', 'pending_admin_confirmation'].includes(purchase.status)) return

    let stopped = false
    let timer: number | null = null

    const check = async () => {
      if (stopped) return
      if (document.visibilityState === 'hidden') {
        timer = window.setTimeout(check, 5000)
        return
      }

      setChecking(true)
      try {
        // Read status with the private purchase key; do not silently claim a paid
        // folder for whichever staff or Client session happens to be on the device.
        const response = await fetch(
          `/api/public/file-folder/purchase?purchaseId=${encodeURIComponent(purchase.id)}&accessToken=${encodeURIComponent(purchase.accessToken)}`,
          { cache: 'no-store', headers: authHeaders() },
        )
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Unable to read purchase status')

        const next = {
          ...purchase,
          ...body.purchase,
          accessToken: purchase.accessToken,
        }
        setPurchase(next)
        if (body.purchase?.fileFolderTier === 'plus' || body.purchase?.fileFolderTier === 'premium' || body.purchase?.fileFolderTier === 'standard') {
          setTier(body.purchase.fileFolderTier)
        }

        if (body.crossing?.ready) {
          const nextUrl = body.crossing.systemSwitchUrl || body.crossing.registerUrl || ''
          setRegisterUrl(nextUrl)
          setMessage(
            body.crossing.systemSwitchUrl
              ? `Administrations verified your payment and File Number ${body.purchase.fileNumber} is now attached to your Client File Folder.`
              : `Administrations verified your payment and issued File Number ${body.purchase.fileNumber}. You can now create your Client account.`
          )
          // Preserve the receipt across reload until the Client completes registration.
          return
        }

        if (body.purchase?.status === 'rejected') {
          setMessage('Administrations could not verify this payment. Review the original transaction reference with Forensics before sending any further payment.')
          try { window.localStorage.removeItem(STORAGE_KEY) } catch {}
          return
        }
      } catch {
        setMessage('Verification status is temporarily unavailable. Your original payment record is saved here; do not pay again.')
        // Keep the public crossing alive through temporary network interruptions.
      } finally {
        setChecking(false)
      }

      if (!stopped) timer = window.setTimeout(check, 5000)
    }

    timer = window.setTimeout(check, 2500)
    return () => {
      stopped = true
      if (timer) window.clearTimeout(timer)
    }
  }, [purchase?.id, purchase?.accessToken, purchase?.status])

  const copyWallet = async () => {
    if(!showTransfer||(bridgeCode&&!(Date.parse(catalog?.referralExpiresAt||'')>Date.now()))||(asset==='usdt'&&!(usdtQuote&&usdtQuote.quote.expiresAt>Date.now())))return
    await navigator.clipboard.writeText(wallet)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const requestUsdtQuote = async () => {
    if(asset!=='usdt'||!wallet||!usdtAvailable||!validAmount||purchase||usdtQuote||quoteLoading||busy)return
    if(retryProof||reference.trim()){setMessage('Do not make a replacement quote for an existing transaction. Keep the original proof and contact Forensics if the quote was lost.');return}
    setQuoteLoading(true)
    try{
      const response=await fetch('/api/public/file-folder/quote?amountTrx='+encodeURIComponent(String(amount))+'&tier='+tier+(bridgeCode?'&bridgeCode='+encodeURIComponent(bridgeCode):''),{cache:'no-store',redirect:'error'})
      const data=await response.json().catch(()=>null)
      if(!response.ok||!data?.quote||!data?.quoteToken)throw Error(data?.error||'USDT quote unavailable. Do not send payment without the original quote.')
      if(data.quote.recipient!==wallet||data.quote.tier!==tier||data.quote.amountTrx!==amount||(data.quote.bridgeCode||null)!==bridgeCode||!Number.isFinite(data.quote.amountUsdt)||data.quote.amountUsdt<=0||!exactTrx(String(data.quote.amountUsdt))||!(data.quote.expiresAt>Date.now())||(bridgeCode&&!(data.quote.referralExpiresAt>=data.quote.expiresAt)))throw Error('Quote does not match your selected File Folder or wallet')
      window.localStorage.setItem(USDT_QUOTE_KEY,JSON.stringify(data))
      setUsdtQuote(data);setMessage('')
    }catch(error:any){setMessage(error?.message||'USDT quote unavailable')}
    finally{setQuoteLoading(false)}
  }
  const releaseUsdtQuote = () => {
    if(retryProof)return
    if(!window.confirm('Only discard this quote if you did not send any payment. If you paid, keep this quote and submit your original hash.'))return
    window.localStorage.removeItem(USDT_QUOTE_KEY);setUsdtQuote(null);setReference('')
  }
  useEffect(()=>{if(!usdtQuote)return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer)},[usdtQuote])
  const submitPurchase = async () => {
    if (busy || purchase) return
    if (!validAmount) { setMessage('Choose an amount within the selected File Folder tier.'); return }
    if (!name.trim() || !phone.trim()) { setMessage('Enter the prospect name and phone so Administrations can issue a File Number.'); return }
    const paymentReference = normalizeFileFolderTrxReference(reference)
    if (!paymentReference) { setMessage('Paste the 64-character TRX transaction hash (TxID) or a TRONSCAN transaction link.'); return }
    if(asset==='usdt'&&!quoteMatches){setMessage('Keep the original USDT quote, referral and transaction hash. Request a quote only if unpaid.');return}
    // A signed original USDT quote can be submitted as proof after its payment
    // window closes; Forensics checks the actual chain timestamp before approval.
    if(!canSubmit)return
    setBusy(true)
    setMessage('')

    try {
      // Persist the private retry key before the first request. If a response is
      // lost after commit, resubmitting the same proof recovers the original record.
      let returnToken = ''
      let stored: string | null = null
      try { stored = window.localStorage.getItem(RETURN_KEY) } catch { throw new Error('This browser is blocking checkout storage. Open Weave in a normal browser and retry the original hash.') }
      if (stored) { try { const saved=JSON.parse(stored); if(saved.reference===paymentReference) returnToken=String(saved.token||'') } catch {} }
      if(!/^[A-Za-z0-9_-]{43}$/.test(returnToken)) {
        const bytes = crypto.getRandomValues(new Uint8Array(32)); returnToken=btoa(String.fromCharCode(...Array.from(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
      }
      try { window.localStorage.setItem(RETURN_KEY, JSON.stringify({reference:paymentReference,token:returnToken,bridgeCode,tier,amountTrx:amount,asset}));setSavedTerms(true);setOriginalRetry(paymentReference);setRetryProof(true) } catch { throw new Error('This browser cannot save the private checkout recovery key. Open Weave in a normal browser and retry the original hash.') }
      const response = await fetch('/api/public/file-folder/purchase', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: authHeaders(true),
        body: JSON.stringify({
          amountTrx: amount,
          fileFolderTier: tier,
          paymentMethod: asset,
          ...(asset==='usdt'&&usdtQuote?{quoteToken:usdtQuote.quoteToken}:{}),
          paymentReference,
          returnToken,
          ...(bridgeCode?{bridgeCode}:{}),
          buyerName: name.trim(),
          buyerPhone: phone.trim(),
          buyerEmail: email.trim() || undefined,
        }),
      })
      const body = await readFileFolderCheckoutResponse(response)
      if (!body?.purchase?.id || !body?.accessToken) {
        throw new Error('Weave could not confirm receipt of your submission. Retry with the same transaction hash.')
      }

      const next: PendingPurchase = {
        id: String(body.purchase.id),
        accessToken: String(body.accessToken),
        status: 'pending_admin_confirmation',
        fileNumber: body.purchase.fileNumber || null,
        amountFlameCoin: Number(body.purchase.amountFlameCoin || amount),
        paymentAsset:body.purchase.paymentAsset==='USDT'?'USDT':'TRX',amountUsdt:body.purchase.amountUsdt??null,
      }
      setPurchase(next)
      // A committed pending order must not look rejected if persistent storage fails after the response.
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({id:next.id,accessToken:next.accessToken,tier,bridgeCode,asset}));window.localStorage.removeItem(RETURN_KEY);window.localStorage.removeItem(USDT_QUOTE_KEY) } catch {}
      setMessage(body.message || 'Payment recorded. Administrations verification is now open.')
    } catch (error: any) {
      setMessage(((error instanceof TypeError ? 'Weave could not connect to the checkout server. Retry when the connection returns.' : error?.message) || 'Unable to record File Folder purchase') + ' Keep your original transaction reference. Do not send another payment.')
    } finally {
      setBusy(false)
    }
  }

  const resetRejected = () => {
    setPurchase(null)
    setRegisterUrl('')
    setReference('')
    setOriginalRetry(null);setRetryProof(false);setSavedTerms(false);setProofOnly(false);setUsdtQuote(null);setAsset('trx')
    setMessage('')
    try { window.localStorage.removeItem(STORAGE_KEY);window.localStorage.removeItem(RETURN_KEY);window.localStorage.removeItem(USDT_QUOTE_KEY) } catch {}
  }

  if (staffOfferToken) return <EmployeeClientTicketCrossing offerToken={staffOfferToken} />

  if (quoteOnly) return <main className="mx-auto max-w-xl space-y-4 px-6 py-16"><h1 className="text-3xl font-bold">Pro File Folder</h1><p>Request a Pro quote from Weave before sending any TRX.</p><Link className="underline" href="/support">Request a Pro quote</Link></main>

  const stages = ['Recognize', 'Choose File Folder', 'Record payment', 'Administrations', 'Become Client']

  return (
    <main className="min-h-screen bg-[#03060b] text-white">
      <nav className="border-b border-cyan-300/10 bg-[#03101d]/82 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <Link href="/"><WeaveLogo size="sm" /></Link>
          <div className="flex items-center gap-2">
            <Link href={fileFolderReferralPreviewHref(bridgeCode)}><Button variant="ghost" className="text-xs">Preview File Folder</Button></Link>
            <Link href="/"><Button variant="outline" className="border-white/10"><ArrowLeft className="mr-2 h-4 w-4" /> Home</Button></Link>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-5 sm:py-8">
        <section className="overflow-hidden rounded-[2rem] border border-orange-200/15 bg-[#0b0706]/92 shadow-[0_32px_110px_rgba(85,20,5,.18)]">
          <header className="grid gap-5 border-b border-white/10 px-5 py-6 md:grid-cols-[1fr_auto] md:items-end md:px-8">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[.22em] text-orange-200">Dream Lovely · File Folder</p>
              <h1 className="mt-3 max-w-4xl text-3xl font-black tracking-tight sm:text-5xl">Choose your File Folder</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-stone-400">You don’t need a Bridger referral. Choose a File Folder and pay using an available TRON payment option. Administrations verifies your payment and issues the File Number you use to register as a Client.</p>
            </div>
            <div className="border-l border-white/10 pl-4">
              <p className="text-[8px] font-black uppercase tracking-[.18em] text-white/35">Application status</p>
              <p className="mt-1 text-sm font-black">
                {purchase?.status === 'confirmed' ? 'File Number issued' : purchase?.status === 'rejected' ? 'Payment not verified' : purchase ? 'Administrations verification' : 'Ready to begin'}
              </p>
              {purchase?.status === 'pending_admin_confirmation' && <p className="mt-2 inline-flex items-center gap-2 text-[9px] text-amber-200"><Radio className="h-3.5 w-3.5" /> {checking ? 'Checking status…' : 'Waiting for Administrations'}</p>}
            </div>
          </header>

          <div className="grid border-b border-white/10 sm:grid-cols-5">
            {stages.map((label, index) => {
              const reached = stage >= index + 1
              return <div key={label} className="flex items-center gap-3 border-b border-white/7 px-4 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0"><span className={`flex h-7 w-7 items-center justify-center rounded-full border text-[8px] font-black ${reached ? 'border-orange-200/35 bg-orange-300/10 text-orange-100' : 'border-white/10 text-white/25'}`}>{index + 1}</span><span className={`text-[8px] font-black uppercase tracking-[.12em] ${reached ? 'text-white' : 'text-white/25'}`}>{label}</span></div>
            })}
          </div>

          <div className="grid lg:grid-cols-[.82fr_1.18fr]">
            <section className="border-b border-white/10 p-5 lg:border-b-0 lg:border-r lg:p-8">
              <div className="flex items-center gap-2 text-sky-200"><UserRound className="h-4 w-4" /><p className="text-[9px] font-black uppercase tracking-[.18em]">Your identity</p></div>
              <div className="mt-5 space-y-5">
                <label className="block"><span className="text-[9px] font-bold uppercase tracking-[.12em] text-stone-500">Name</span><input value={name} onChange={e=>setName(e.target.value)} disabled={Boolean(purchase)} placeholder="Your name" className="mt-2 w-full border-b border-white/12 bg-transparent pb-2 text-sm outline-none placeholder:text-white/20 disabled:opacity-50" /></label>
                <label className="block"><span className="text-[9px] font-bold uppercase tracking-[.12em] text-stone-500">Phone / WhatsApp</span><input value={phone} onChange={e=>setPhone(e.target.value)} disabled={Boolean(purchase)} placeholder="International phone number" className="mt-2 w-full border-b border-white/12 bg-transparent pb-2 text-sm outline-none placeholder:text-white/20 disabled:opacity-50" /></label>
                <label className="block"><span className="text-[9px] font-bold uppercase tracking-[.12em] text-stone-500">Email (optional)</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={Boolean(purchase)} placeholder="you@example.com" className="mt-2 w-full border-b border-white/12 bg-transparent pb-2 text-sm outline-none placeholder:text-white/20 disabled:opacity-50" /></label>
              </div>

              <div className="mt-8 rounded-2xl border border-cyan-300/10 bg-cyan-300/[.035] p-4">
                <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-cyan-200" /><p className="text-[9px] font-black uppercase tracking-[.15em] text-cyan-100">What happens after approval</p></div>
                <p className="mt-3 text-xs leading-5 text-slate-400">Administrations issues your File Number. Existing Clients are attached directly to the verified File Folder; new visitors continue once through Client registration and then enter the same operating environment.</p>
              </div>
            </section>

            <section className="p-5 lg:p-8">
              <div className="flex items-center gap-2 text-orange-200"><FolderOpen className="h-4 w-4" /><p className="text-[9px] font-black uppercase tracking-[.18em]">Choose File Folder</p></div>
              <div className="mt-4 grid overflow-hidden rounded-2xl border border-white/10 sm:grid-cols-4">
                <button type="button" disabled={Boolean(purchase)||Boolean(usdtQuote)||quoteLoading||savedTerms||busy} onClick={()=>setTier('standard')} className={`min-h-36 border-b border-white/10 p-4 text-left sm:border-b-0 sm:border-r ${tier==='standard'?'bg-sky-300/[.07]':'bg-black/15'}`}><div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-sky-200" /><span className="text-[9px] font-black uppercase tracking-[.14em]">Standard</span></div><p className="mt-5 text-2xl font-black">{FILE_FOLDER_PRICING.standardMinimumFlameCoin.toLocaleString()}–{FILE_FOLDER_PRICING.standardMaximumFlameCoin.toLocaleString()}</p><p className="mt-1 text-[9px] text-stone-500">System Switch · building power</p></button>
                <div className="min-h-36 border-b border-white/10 p-4 text-left sm:border-b-0 sm:border-r"><div className="flex items-center gap-2"><FolderOpen className="h-4 w-4 text-cyan-200"/><span className="text-[9px] font-black uppercase tracking-[.14em]">Pro</span></div><p className="mt-5 text-sm font-black">Negotiated company offer</p><p className="mt-2 text-[9px] leading-5 text-stone-400">Pro Folder sales and company-granted employee Pro access follow separately verified offers.</p></div>
                <button type="button" disabled={Boolean(purchase)||Boolean(usdtQuote)||quoteLoading||savedTerms||busy} onClick={()=>setTier('premium')} className={`min-h-36 border-b border-white/10 p-4 text-left sm:border-b-0 sm:border-r ${tier==='premium'?'bg-orange-300/[.07]':'bg-black/15'}`}><div className="flex items-center gap-2"><Crown className="h-4 w-4 text-orange-200" /><span className="text-[9px] font-black uppercase tracking-[.14em]">Premium</span></div><p className="mt-5 text-2xl font-black">{FILE_FOLDER_PRICING.premiumFlameCoin.toLocaleString()}</p><p className="mt-1 text-[9px] text-stone-500">System Switch · fixed · same amount in TRX</p></button>
                <button type="button" disabled={Boolean(purchase)||Boolean(usdtQuote)||quoteLoading||savedTerms||busy} onClick={()=>setTier('plus')} className={`min-h-36 border-t border-white/10 p-4 text-left sm:col-span-2 ${tier==='plus'?'bg-emerald-300/[.07]':'bg-black/15'}`}><div className="flex items-center gap-2"><Crown className="h-4 w-4 text-emerald-200" /><span className="text-[9px] font-black uppercase tracking-[.14em]">Plus · Completed systems</span></div><p className="mt-3 text-2xl font-black">{FILE_FOLDER_PRICING.plusFlameCoin.toLocaleString()} System Switch</p><p className="mt-1 text-[10px] text-stone-300">Reference {FILE_FOLDER_PRICING.plusTrx.toLocaleString()} TRX · {FILE_FOLDER_PRICING.plusUsdt.toLocaleString()} USDT reference</p><p className="mt-1 text-[9px] text-stone-500">Administrations-defined references, not live payment instructions. Send nothing without an enabled quote.</p></button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3">
                <button type="button" aria-pressed={showTierModel}
                  onClick={()=>setShowTierModel(value=>!value)}
                  className="min-h-11 rounded-lg border border-sky-200/30 px-4 text-sm font-bold text-sky-100 hover:bg-sky-100/10">
                  {showTierModel?'Close 3D model':'Preview selected tier in mechanized 3D'}
                </button>
                <Link href={fileFolderReferralPreviewHref(bridgeCode)} className="text-xs font-bold text-amber-200 underline">
                  Compare all four File Folder environments
                </Link>
                <p className="w-full text-xs leading-5 text-slate-400">
                  Architectural model only. Your personal business systems appear after verified purchase and construction.
                </p>
              </div>
              {showTierModel&&<div className="mt-3 h-[330px] overflow-hidden rounded-2xl border border-white/10"
                data-public-purchase-tier-model={tier}>
                <FileFolderMechanizedPreview tier={tier}/>
              </div>}

                            {tier === 'standard' && <label className="mt-4 block"><span className="text-[9px] font-bold uppercase tracking-[.12em] text-stone-500">Standard amount · {FILE_FOLDER_PRICING.standardMinimumFlameCoin.toLocaleString()} to {FILE_FOLDER_PRICING.standardMaximumFlameCoin.toLocaleString()}</span><input inputMode="decimal" type="number" step="0.000001" min={FILE_FOLDER_PRICING.standardMinimumFlameCoin} max={FILE_FOLDER_PRICING.standardMaximumFlameCoin} value={standardAmount} onChange={e=>setStandardAmount(e.target.value)} disabled={Boolean(purchase)||Boolean(usdtQuote)||quoteLoading||savedTerms||busy} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm outline-none" /></label>}


              {referralNotice&&!purchase&&<p role="status" className="mt-4 rounded-xl border border-sky-300/30 p-3 text-sm text-slate-200" data-file-folder-referral-status>{referralNotice}</p>}
              {!purchase&&<div className="mt-5 rounded-2xl border border-emerald-300/10 bg-emerald-300/[.035] p-4">
                <p className="text-[8px] font-black uppercase tracking-[.16em] text-emerald-200">WEAVE company TRON receiving address</p><p className="mt-2 text-xs leading-5 text-stone-200">{transferWarning}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant={asset==='trx'?'default':'outline'} disabled={Boolean(purchase)||Boolean(usdtQuote)||quoteLoading||retryProof||proofOnly||busy} onClick={()=>setAsset('trx')}>TRX</Button>
                  {(usdtAvailable||Boolean(usdtQuote))&&<Button type="button" variant={asset==='usdt'?'default':'outline'} disabled={Boolean(purchase)||quoteLoading||retryProof||proofOnly||busy} onClick={()=>setAsset('usdt')}>USDT · TRC-20</Button>}
                </div>
                {asset==='usdt'&&!purchase&&!usdtQuote&&usdtAvailable&&!retryProof&&<Button type="button" className="mt-3" disabled={!wallet||!validAmount||quoteLoading||busy||Boolean(reference.trim())||proofOnly} onClick={requestUsdtQuote}>{quoteLoading?'Quoting…':'Get exact USDT quote'}</Button>}
                {(asset==='trx'||usdtQuote)&&<div className="mt-3 flex gap-2"><div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-[10px] text-slate-300 break-all">{showTransfer?wallet:walletLoading?'Loading wallet…':retryProof||proofOnly||reference.trim()?'Keep the original proof. Do not pay again.':'No verified receiving address. Do not send funds.'}</div><Button type="button" variant="outline" disabled={!showTransfer} onClick={copyWallet}><Copy className="h-4 w-4" /> {copied&&showTransfer?'Copied':'Copy'}</Button></div>}
                {asset==='trx'?<p className="mt-3 text-[10px] leading-5 text-slate-300">{showTransfer?<>Send exactly <strong className="text-white">{formatTransfer(amount)} TRX</strong> on TRON.</>:(retryProof||proofOnly||reference.trim()?'Payment instructions are hidden while you submit existing proof. Do not send another payment.':'No receiving address has been verified. Do not send funds.')}</p>:usdtQuote&&quoteMatches?<div className="mt-3 text-xs leading-5 text-slate-200">{showTransfer?'Quoted amount: ':'Original quote for verification: '}<strong>{formatTransfer(usdtQuote.quote.amountUsdt)} USDT (TRC-20)</strong>. {showTransfer?<>Pay by {new Date(usdtQuote.quote.expiresAt).toLocaleString()}.</>:'Do not send payment.'} Submit an already-paid original hash. After expiry or referral interruption, do not send another payment. {!purchase&&!retryProof&&!reference.trim()&&<Button variant="ghost" className="mt-2 block" onClick={releaseUsdtQuote}>Discard only if unpaid</Button>}</div>:<p className="mt-3 text-xs text-slate-300">{usdtAvailable&&!retryProof?'Get a quote before sending USDT. Use only TRON / TRC-20, not another network.':'USDT checkout is unavailable. Keep the original quote and hash if already paid; contact Forensics if the quote was lost.'}</p>}
              </div>}

              {!purchase&&asset==='trx'&&!wallet&&!originalRetry&&!walletLoading&&!invalidReferral&&validAmount&&<label className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-200"><input type="checkbox" checked={proofOnly} onChange={e=>setProofOnly(e.target.checked)} disabled={busy}/>I already paid using the original Weave payment instructions. Submit existing proof only, not a new payment.</label>}
              <label className="mt-5 block"><span className="text-[9px] font-bold uppercase tracking-[.12em] text-stone-500">TRON transaction hash</span><div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 px-3"><FileKey2 className="h-4 w-4 text-orange-200" /><input value={reference} onChange={e=>setReference(e.target.value)} disabled={Boolean(purchase)||busy||Boolean(originalRetry)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" placeholder="Paste TxID or TRONSCAN link" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-white/20 disabled:opacity-50" /></div></label>

              {!purchase && <p className="mt-2 text-xs text-slate-400">Submitting the hash sends a pending payment request to Administrations for manual Forensics verification. It does not verify payment or issue a File Number yet.</p>}
              {!purchase && <Button onClick={submitPurchase} disabled={busy || !canSubmit} className="mt-5 h-12 w-full bg-white font-black text-[#090605] hover:bg-stone-100">{busy?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<ArrowRight className="mr-2 h-4 w-4"/>}{busy ? 'Submitting purchase…' : 'Submit File Folder purchase'}</Button>}

              {purchase?.paymentAsset==='USDT'&&purchase.amountUsdt!=null&&<p className="mt-4 text-sm text-emerald-200">Recorded proof: {purchase.amountUsdt.toLocaleString('en-US',{maximumFractionDigits:6})} USDT (TRC-20).</p>}
              {message && <div role="status" aria-live="polite" className={`mt-5 rounded-2xl border p-4 text-xs leading-5 ${purchase?.status==='confirmed'?'border-emerald-300/20 bg-emerald-300/[.06] text-emerald-100':purchase?.status==='rejected'?'border-rose-300/20 bg-rose-300/[.05] text-rose-100':'border-amber-300/15 bg-amber-300/[.04] text-amber-100'}`}>{message}</div>}

              {registerUrl && purchase?.fileNumber && <div className="mt-5 rounded-2xl border border-emerald-300/20 bg-emerald-300/[.06] p-5"><CheckCircle2 className="h-7 w-7 text-emerald-300" /><p className="mt-3 text-lg font-black">File Number {purchase.fileNumber}</p><p className="mt-2 text-xs leading-5 text-slate-300">{returningClient ? (tier==='plus' ? 'Your Plus File Folder is attached to your Client account; its completed systems and Customer Door should now be available.' : 'Your verified File Folder is attached to your Client account and its included Customer Door formation has started.') : 'Your File Folder has been verified. Create your Client account with the issued File Number to enter your System Switch environment.'}</p><Link href={registerUrl}><Button className="mt-4 w-full bg-emerald-300 font-black text-[#02110b] hover:bg-emerald-200">{returningClient ? 'Enter File Folder' : 'Become a Client'} <ArrowRight className="ml-2 h-4 w-4" /></Button></Link></div>}

              {purchase?.status==='rejected' && <Button variant="outline" onClick={resetRejected} className="mt-4 w-full border-white/10">Start a new purchase</Button>}
            </section>
          </div>
        </section>
      </div>
    </main>
  )
}
