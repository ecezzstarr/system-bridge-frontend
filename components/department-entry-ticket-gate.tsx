'use client'

import { useEffect, useState } from 'react'
import { visiblePoll } from '@/lib/visible-poll'
import { DepartmentEntryLoanSupport } from '@/components/department-entry-loan-support'
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  Loader2,
  Music2,
  ShieldCheck,
  Ticket,
  Volume2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { departmentEntryTicketPrice } from '@/lib/department-entry-pricing'

type Department = 'AGENT' | 'BRIDGER'

type EntryTicket = {
  id: string
  ticketNumber: string
  department: Department
  status: 'PRESENTED' | 'PAYMENT_PENDING' | 'VERIFYING' | 'CODE_ISSUED' | 'REJECTED' | 'EXPIRED'
  loanPrincipal?: number
  priceUsd?: number | null
  usdNgnRate?: number | null
  priceFlameCoin: number
  saturdayFreeEntry?: boolean
  trxNgnRate: number
  amountNgn: number
  reconciliationCreditNgn?: number | null
  reconciliationBalanceNgn?: number | null
  reconciliationCheckoutUrl?: string | null
  opayAccountNumber: string
  payerName?: string | null
  payerEmail?: string | null
  payerPhone?: string | null
  paymentReference?: string | null
  verifiedAt?: string | null
  departmentalCode?: string | null
  rejectedReason?: string | null
  expiresAt: string
  codeExpired?: boolean
}

const ENTRY_DOCUMENTATION = {
  BRIDGER: {
    department: 'Hope',
    account: 'Bridger',
    purpose: 'Hope is the department through which a Bridger introduces people to Weave, communicates its services and connects prospective clients with the company. Your entry ticket authorizes the registration process for a Bridger account, not the purchase of a job or a promise of income.',
    access: 'After authorized registration, your account gives you role-based access to Hope’s available prospect, outreach, publicity and File Folder sales workflows, with regional guidance and company rules. Some tools or services may have separate charges or eligibility requirements.',
    responsibilities: 'A Bridger studies the company, communicates accurately, approaches prospective clients respectfully, records outreach and follows up. Earnings depend on eligible, verified transactions and applicable commission terms, not merely on owning an account.',
  },
  AGENT: {
    department: 'Stability',
    account: 'Agent',
    purpose: 'Stability is the department through which an Agent connects company products and services with customers through physical distribution. Your entry ticket authorizes the registration process for an Agent account, not the purchase of a job or a promise of income.',
    access: 'After authorized registration, your account gives you role-based access to Stability’s available product, customer, order and distribution workflows, with regional guidance and company rules. Products, transport and other services may involve separate costs.',
    responsibilities: 'An Agent learns the products, communicates prices accurately, serves customers, fulfills physical deliveries and records transactions. Earnings depend on eligible, verified sales or services under applicable compensation terms, not merely on owning an account.',
  },
} as const

function DepartmentEntryDocumentation({ department }: { department: Department }) {
  const doc = ENTRY_DOCUMENTATION[department]
  const price = departmentEntryTicketPrice(department)
  return (
    <section aria-label={doc.account + ' account entry documentation'} className="rounded-2xl border border-amber-400/25 bg-slate-950/70 p-4 text-left sm:p-5">
      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">The Weave of Presence Ltd · {doc.department}</p>
      <h4 className="mt-2 text-base font-bold text-white">Why does {department === 'AGENT' ? 'an' : 'a'} {doc.account} account cost ${price} USD?</h4>
      <p className="mt-2 text-sm leading-6 text-slate-200">{doc.purpose}</p>
      <details className="mt-3 rounded-xl border border-white/10">
        <summary className="cursor-pointer rounded-xl px-3 py-3 text-sm font-semibold text-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">Read the full entry documentation</summary>
        <div className="space-y-4 border-t border-white/10 p-3 text-sm leading-6 text-slate-300">
          <div><h5 className="font-bold text-white">1. What does the ticket provide?</h5><p>{doc.access}</p></div>
          <div><h5 className="font-bold text-white">2. Why is there a fee?</h5><p>The standard ticket is a one-time charge for departmental entry and its authorization process. It is a company entry receipt, not a wallet deposit, investment, equity purchase or payment for guaranteed employment. For qualifying paid referred registrations, 30% of the ticket amount is allocated to the regional distribution bonus pool. The ticket does not guarantee that you will recover its cost.</p></div>
          <div><h5 className="font-bold text-white">3. What is expected of you?</h5><p>{doc.responsibilities}</p></div>
          <div><h5 className="font-bold text-white">4. How does entry work?</h5><p>Review your ticket and its naira quote, use the official checkout, and wait for verification. Once authorized, a one-use departmental code enables you to complete registration. An approved entry loan carries repayment obligations. When an official free-entry offer applies, no ticket payment is required. For a previously verified payment, use the authorized reconciliation process rather than paying twice.</p></div>
          <div><h5 className="font-bold text-white">5. Before you decide</h5><p>Ask Administrations about compensation, any additional costs, employment status and applicable refund terms before paying if anything is unclear. Entry is voluntary. You may decline or return to select another role. Payment does not guarantee salary, sales, profit or employment.</p></div>
        </div>
      </details>
    </section>
  )
}

export function DepartmentEntryTicketGate({
  department,
  onCodeReady,
  onBack,
  prioritizeLoan = false,
}: {
  department: Department
  onCodeReady: (code: string, applicant?: { name: string; email: string }) => void
  onBack: () => void
  prioritizeLoan?: boolean
}) {
  const [loanFirst, setLoanFirst] = useState(prioritizeLoan)
  const [entered, setEntered] = useState(false)
  const [entering, setEntering] = useState(false)
  const [musicTitle, setMusicTitle] = useState('WEAVE Live Broadcast')
  const [musicPlaying, setMusicPlaying] = useState(false)
  const [ticket, setTicket] = useState<EntryTicket | null>(null)
  const [promotionActive, setPromotionActive] = useState(false)
  const [accessToken, setAccessToken] = useState('')
  const [loanStatus,setLoanStatus] = useState<string|null>(null)
  const [loanApplicant, setLoanApplicant] = useState<{name:string;email:string}|null>(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState('')
  const [form, setForm] = useState({
    payerName: '',
    payerEmail: '',
    payerPhone: '',
  })

  const storageKey = `weave_department_entry_${department}`
  const loanStorageKey = `${storageKey}_approved_loan_resume`
  const reconciliationStorageKey = storageKey + '_reconciliation_resume'
  const linkToken = () => new URLSearchParams(window.location.hash.slice(1)).get('entry-reconciliation') || ''
  const persistedTicket = () => {
    const linked = linkToken()
    if (linked) return linked
    try { const token = localStorage.getItem(reconciliationStorageKey); if (token) return token } catch {}
    // An unavailable storage area must not prevent reading the other one.
    let loanToken = ''
    let tabToken = ''
    try { loanToken = localStorage.getItem(loanStorageKey) || '' } catch {}
    try { tabToken = sessionStorage.getItem(storageKey) || '' } catch {}
    return loanToken || tabToken
  }
  const saveLoanResume = () => {
    if (!accessToken) return
    try { localStorage.setItem(loanStorageKey, accessToken) } catch {
      // Storage can be restricted by private-browser settings; current tab still works.
    }
  }
  const clearStoredTicket = () => {
    try { sessionStorage.removeItem(storageKey) } catch {}
    try { localStorage.removeItem(loanStorageKey); localStorage.removeItem(reconciliationStorageKey) } catch {}
  }

  const refreshPromotion = async () => {
    try {
      const response = await fetch('/api/department-entry/saturday-free', { cache: 'no-store' })
      if (!response.ok) return false
      const data = await response.json()
      setPromotionActive(Boolean(data.active))
      return Boolean(data.active)
    } catch {
      return false
    }
  }

  useEffect(() => {
    void refreshPromotion()
    const interval = window.setInterval(() => { void refreshPromotion() }, 60_000)
    return () => window.clearInterval(interval)
  // Only the server determines whether a free ticket can be issued.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onDjState = (event: Event) => {
      const detail = (event as CustomEvent<{ playing?: boolean }>).detail
      setMusicPlaying(Boolean(detail?.playing))
    }
    const onPlaybackResult = (event: Event) => {
      const detail = (event as CustomEvent<{ playing?: boolean; title?: string }>).detail
      setMusicPlaying(Boolean(detail?.playing))
      if (detail?.title) setMusicTitle(detail.title)
    }

    window.addEventListener('weave:dj-audio-state', onDjState as EventListener)
    window.addEventListener('weave:dj-playback-result', onPlaybackResult as EventListener)
    return () => {
      window.removeEventListener('weave:dj-audio-state', onDjState as EventListener)
      window.removeEventListener('weave:dj-playback-result', onPlaybackResult as EventListener)
    }
  }, [])

  const startRequiredMusic = async () => {
    return new Promise<boolean>(resolve => {
      let settled = false
      const finish = (playing: boolean, title?: string) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        window.removeEventListener('weave:dj-playback-result', onResult as EventListener)
        setMusicPlaying(playing)
        if (title) setMusicTitle(title)
        resolve(playing)
      }
      const onResult = (event: Event) => {
        const detail = (event as CustomEvent<{ playing?: boolean; title?: string }>).detail
        finish(Boolean(detail?.playing), detail?.title)
      }
      const timeout = window.setTimeout(() => finish(false), 2500)

      window.addEventListener('weave:dj-playback-result', onResult as EventListener, { once: true })
      window.dispatchEvent(new CustomEvent('weave:dj-request-play', {
        detail: { source: 'department-entry' },
      }))
    })
  }

  const loadTicket = async (token: string) => {
    const res = await fetch('/api/department-entry/ticket', {
      headers: { 'x-entry-ticket-token': token },
    })
    const data = await res.json()
    if (!res.ok || !data.success || data.ticket?.department !== department) return null
    if (data.ticket.reconciliationCreditNgn != null) {
      try { sessionStorage.setItem(storageKey, token); localStorage.setItem(reconciliationStorageKey, token) } catch {}
      if (linkToken()) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    setAccessToken(token)
    setTicket(data.ticket)
    setForm(prev => ({
      payerName: data.ticket.payerName || prev.payerName,
      payerEmail: data.ticket.payerEmail || prev.payerEmail,
      payerPhone: data.ticket.payerPhone || prev.payerPhone,
    }))
    return data.ticket as EntryTicket
  }

  const createTicket = async () => {
    const res = await fetch('/api/department-entry/ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ department }),
    })
    const data = await res.json()
    if (!res.ok || !data.success) throw new Error(data.error || 'Unable to present ticket')

    setAccessToken(data.accessToken)
    setTicket(data.ticket)
    try { sessionStorage.setItem(storageKey, data.accessToken) } catch {}
  }

  // On a returning phone session, reopen the original application automatically.
  // Approval is never tied to the audio player's success or a fresh ticket.
  useEffect(() => {
    const saved = persistedTicket()
    if (!saved) return
    let mounted = true
    void (async () => {
      try {
        const existing = await loadTicket(saved)
        if (!mounted) return
        if (existing && existing.status !== 'EXPIRED') setEntered(true)
        else if (existing?.status === 'EXPIRED') clearStoredTicket()
        else if (linkToken()) setError('This reconciliation link is unavailable. Contact Administrations for a renewed link; do not buy another ticket.')
      } catch {
        // Keep the ticket credential: network errors must not erase an approved loan.
      }
    })()
    return () => { mounted = false }
  // Reopen on role changes only; no new ticket is created by this effect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [department])

  const enterDepartment = async (intent: 'ticket' | 'loan' = 'ticket') => {
    setLoanFirst(intent === 'loan')
    setEntering(true)
    setError('')
    try {
      // Music accompanies Department Entry but cannot veto a registration.
      // Audio is often blocked in browser WebViews, background tabs and muted phones.
      if (intent === 'ticket') void startRequiredMusic().catch(() => {})
      const saved = persistedTicket()
      if (saved) {
        const existing = await loadTicket(saved)
        if (existing && existing.status !== 'EXPIRED') {
          // Once a visitor has requested a loan, keep their original ticket
          // even if the Saturday promotion starts during human review.
          let loanResume = false
          try { loanResume = localStorage.getItem(loanStorageKey) === saved } catch {}
          const offerActive = intent === 'ticket' && await refreshPromotion()
          if (existing.reconciliationCreditNgn != null || loanResume || !offerActive || existing.status !== 'PRESENTED' || existing.priceFlameCoin === 0) {
            setEntered(true)
            return
          }
        }
        let savedReconciliation = false
        try { savedReconciliation = Boolean(localStorage.getItem(reconciliationStorageKey)) } catch {}
        if (linkToken() || savedReconciliation) throw new Error('Reconciliation link unavailable. Contact Administrations; do not buy another ticket.')
        clearStoredTicket()
      }
      await createTicket()
      setEntered(true)
    } catch (err: any) {
      setEntered(false)
      setError(err?.message || 'Unable to enter Department Ticket Center')
    } finally {
      setEntering(false)
    }
  }

  const refreshTicket = async () => {
    if (!accessToken) return
    try {
      const latest = await loadTicket(accessToken)
      if (!latest) throw new Error('Ticket not found. Reopen your saved application or contact Administrations.')
      if (latest.status === 'CODE_ISSUED' && latest.departmentalCode) setError('')
      else if (latest.status === 'CODE_ISSUED') setError('This issued code is no longer available. Check loan status and request a verified reissue.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ticket status temporarily unavailable. Retry.')
    }
  }

  useEffect(() => {
    if (!entered || !accessToken || !ticket) return
    if (!['PAYMENT_PENDING', 'VERIFYING'].includes(ticket.status)) return

    const stop = visiblePoll(() => refreshTicket(), 5000)
    return stop
  }, [entered, accessToken, ticket?.status])

  const submitPayment = async () => {
    if (!accessToken) return
    if (!form.payerName.trim() || !form.payerEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.payerEmail.trim())) {
      setError('Enter your name and a valid email for Paystack checkout.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/department-entry/ticket/paystack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-entry-ticket-token': accessToken },
        body: JSON.stringify({ payerName: form.payerName, payerEmail: form.payerEmail, payerPhone: form.payerPhone }),
      })
      const data = await res.json()
      if (!res.ok || !data.success || !data.paymentLink) throw new Error(data.error || 'Unable to start Paystack checkout')
      window.location.assign(data.paymentLink)
    } catch (err: any) {
      setError(err?.message || 'Checkout status is uncertain. Keep the original ticket; do not start another payment or loan.')
      // A provider may have accepted the checkout before a response was lost.
      // Refresh the original ticket so a durable reservation is reflected.
      await refreshTicket()
      setSubmitting(false)
    }
  }

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value)
    setCopied(label)
    window.setTimeout(() => setCopied(''), 1400)
  }

  const resetTicket = () => {
    clearStoredTicket()
    setLoanApplicant(null)
    setTicket(null)
    setAccessToken('')
    setForm({ payerName: '', payerEmail: '', payerPhone: '' })
    setError('')
    createTicket().catch((err: any) => {
      setEntered(false)
      setError(err?.message || 'Unable to present new ticket. Try opening the gate again.')
    })
  }

  if (!entered) {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-cyan-400/20 bg-cyan-400/10">
          <Music2 className="h-7 w-7 text-cyan-300" />
        </div>
        <div>
          <h3 className="text-xl font-black uppercase tracking-tight text-white">
            {department === 'AGENT' ? 'Agent' : 'Bridger'} Department Entry
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Open your ticket to apply, check a loan decision, or complete registration. Sound plays when available but does not block entry.
          </p>
        </div>

        <DepartmentEntryDocumentation department={department} />

        <p className="rounded-xl border border-amber-300/25 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
          Burning River Saturday offer: Agent and Bridger entry is free from 8:00 to 10:00 a.m. (UTC+01:00). {promotionActive ? 'Free entry is open now.' : 'Outside the window, normal entry tickets apply.'}
        </p>
        {error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs font-bold text-red-300">{error}</p>}

        <div className="grid gap-2">
          <Button type="button" onClick={() => void enterDepartment('loan')} disabled={entering}
            className="min-h-12 w-full bg-cyan-600 font-semibold hover:bg-cyan-500">
            {entering && loanFirst ? <Loader2 aria-label="Opening loan support" className="h-5 w-5 animate-spin" /> : 'Open Entry Loan Support'}
          </Button>
          <p className="text-xs text-slate-400">Apply or check an existing request. This does not start a payment.</p>
          <Button type="button" variant="outline" onClick={() => void enterDepartment('ticket')} disabled={entering}
            className="min-h-11 w-full border-slate-600">
            {entering && !loanFirst ? <Loader2 aria-label="Opening ticket" className="h-5 w-5 animate-spin" /> : 'Open Entry Ticket'}
          </Button>
        </div>
        <Button type="button" variant="ghost" onClick={onBack} className="w-full text-slate-500">
          <ArrowLeft className="mr-2 h-3 w-3" /> Select Different Role
        </Button>
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="py-10 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-cyan-400" />
        <p className="mt-3 text-xs uppercase tracking-widest text-slate-500">Presenting ticket</p>
      </div>
    )
  }

  const awaitingVerification = ['PAYMENT_PENDING', 'VERIFYING'].includes(ticket.status)
  const codeIssued = ticket.status === 'CODE_ISSUED' && Boolean(ticket.departmentalCode)
  const freeTicket = ticket.priceFlameCoin === 0
  const reconciled = ticket.reconciliationCreditNgn != null
  const paymentHeldForLoan = !reconciled && ['pending','reviewing','contacted','approved','registered'].includes(loanStatus||'')

  return (
    <div className="space-y-5">
      {!freeTicket && !reconciled && <DepartmentEntryLoanSupport key={ticket.id} accessToken={accessToken}
        ticketStatus={ticket.status} ticketValue={ticket.loanPrincipal ?? ticket.priceFlameCoin}
        ticketPriceUsd={ticket.priceUsd} ticketAmountNgn={ticket.amountNgn} initiallyOpen={loanFirst}
        onLoanRequested={saveLoanResume} onApplicantConfirmed={setLoanApplicant} onLoanStatus={setLoanStatus}
        onCodeIssued={code => {
          if (code) { setTicket(prev => prev ? { ...prev, status:'CODE_ISSUED', departmentalCode:code } : prev); setError('') }
          else void refreshTicket()
        }} />}
      <div className="flex items-center justify-between rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-4 py-3">
        <div className="flex items-center gap-3">
          <Volume2 className="h-4 w-4 text-cyan-300" />
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-300">Entry Music</p>
            <p className="text-xs text-white">{musicTitle}</p>
          </div>
        </div>
        <span className={`text-[9px] font-black uppercase tracking-widest ${musicPlaying?'text-green-400':'text-amber-300'}`}>
          {musicPlaying?'Playing':'Ready'}
        </span>
      </div>

      <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-b from-amber-400/10 to-slate-950 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.25em] text-amber-300">Department Entry Ticket</p>
            <h3 className="mt-1 text-lg font-black text-white">{ticket.ticketNumber}</h3>
            <p className="mt-1 text-xs text-slate-400">{department} · valid for this entry process</p>
          </div>
          <Ticket className="h-7 w-7 text-amber-300" />
        </div>

        {freeTicket ? (
          <div className="mt-5 rounded-xl border border-green-400/30 bg-green-400/10 p-4">
            <p className="text-base font-black text-green-200">Free Saturday Entry</p>
            <p className="mt-2 text-xs leading-5 text-slate-200">
              No payment is required. Your one-use registration code is ready. Complete registration before 10:00 a.m. UTC+01:00.
            </p>
          </div>
        ) : (
          <>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-black/25 p-3">
            <p className="text-[9px] uppercase tracking-widest text-slate-500">Ticket Price</p>
            <p className="mt-1 text-xl font-black text-white">{ticket.priceUsd != null ? '$'+ticket.priceUsd.toFixed(2)+' USD' : ticket.priceFlameCoin+' TRX'}</p>
            <p className="mt-1 text-[10px] text-slate-500">{ticket.priceUsd == null ? ticket.priceFlameCoin+' TRX value' : 'Payable in naira'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3">
            <p className="text-[9px] uppercase tracking-widest text-slate-500">Pay in Naira</p>
            <p className="mt-1 text-xl font-black text-white">₦{ticket.amountNgn.toLocaleString()}</p>
            <p className="mt-1 text-[10px] text-slate-500">₦{(ticket.usdNgnRate ?? ticket.trxNgnRate).toLocaleString()} per {ticket.usdNgnRate != null ? 'USD' : 'TRX'}</p>
          </div>
        </div>

        {reconciled && <div className="mt-4 space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="text-sm font-bold text-emerald-200">Administrations-authorized reconciliation</p>
          <p className="text-xs text-slate-200">Original verified payment: ₦{ticket.reconciliationCreditNgn!.toFixed(2)}</p>
          <p className="text-lg font-bold text-white">Remaining payment: ₦{ticket.reconciliationBalanceNgn!.toFixed(2)}</p>
          <p className="text-xs text-slate-400">Only the outstanding balance is charged. Both payments must be verified before your registration code is released.</p>
        </div>}
        {!paymentHeldForLoan && <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-green-400" />
            <p className="text-xs font-black uppercase tracking-widest text-white">WEAVE Payment Center · Paystack</p>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-400">
            Pay securely through Paystack checkout. {reconciled ? 'You will only be charged the authorized outstanding balance.' : 'This is your ' + (ticket.department === 'AGENT' ? 'Agent' : 'Bridger') + ' Department Entry Ticket, not a wallet top-up.'}
          </p>
        </div>}
          </>
        )}
      </div>

      <DepartmentEntryDocumentation department={department} />

      {['PRESENTED', 'VERIFYING'].includes(ticket.status) && !ticket.verifiedAt && !freeTicket && paymentHeldForLoan && (
        <p className="rounded-xl border border-amber-300/30 p-4 text-sm text-amber-100">
          Your original entry loan is awaiting manual review by Administrations. No new payment or Paystack verification is required for the loan. Keep this ticket.
        </p>
      )}
      {ticket.status === 'PRESENTED' && !freeTicket && !paymentHeldForLoan && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-950/60 p-5">
          <p className="text-xs font-black uppercase tracking-widest text-slate-300">Submit Payment for Verification</p>
          <Input
            value={form.payerName}
            onChange={e => setForm(prev => ({ ...prev, payerName: e.target.value }))}
            placeholder="Full name used for payment"
            className="border-slate-700 bg-slate-900 text-white"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              value={form.payerEmail}
              readOnly={reconciled}
              onChange={e => setForm(prev => ({ ...prev, payerEmail: e.target.value }))}
              placeholder="Email"
              type="email"
              className="border-slate-700 bg-slate-900 text-white"
            />
            <Input
              value={form.payerPhone}
              onChange={e => setForm(prev => ({ ...prev, payerPhone: e.target.value }))}
              placeholder="Phone / WhatsApp"
              className="border-slate-700 bg-slate-900 text-white"
            />
          </div>
          <Button
            type="button"
            onClick={submitPayment}
            disabled={submitting}
            className="h-11 w-full bg-green-600 font-black uppercase tracking-widest hover:bg-green-500"
          >
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : reconciled ? 'Pay Outstanding Balance' : 'Submit Payment'}
          </Button>
        </div>
      )}

      {awaitingVerification && !(paymentHeldForLoan && ticket.status === 'VERIFYING' && !ticket.verifiedAt) && (
        <div className="rounded-2xl border border-purple-400/20 bg-purple-400/5 p-6 text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-purple-300" />
          <p className="mt-3 text-sm font-black uppercase tracking-widest text-white">Administrations Verification</p>
          <p className="mt-2 text-xs leading-5 text-slate-400">
            {ticket.status === 'VERIFYING' ? 'Waiting for Paystack to confirm this checkout. Keep your original reference; do not start another payment or entry loan.' : 'Administrations has been notified.'}  This page checks automatically; your departmental code will appear here after the payment is approved.
          </p>
          {ticket.status === 'VERIFYING' && ticket.paymentReference && <p className="mt-2 break-all text-xs text-slate-300">Original checkout reference: {ticket.paymentReference}</p>}
          {ticket.status === 'VERIFYING' && reconciled && ticket.reconciliationCheckoutUrl && <Button type="button" variant="outline" className="mt-3 w-full" onClick={()=>window.location.assign(ticket.reconciliationCheckoutUrl!)}>Resume existing Paystack checkout</Button>}
          <Button type="button" variant="ghost" onClick={refreshTicket} className="mt-3 text-xs text-purple-300">
            Check now
          </Button>
        </div>
      )}

      {codeIssued && (
        <div className="rounded-2xl border border-green-400/30 bg-green-400/10 p-6 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-green-400" />
          <p className="mt-3 text-[10px] font-black uppercase tracking-[0.22em] text-green-300">{freeTicket ? 'Saturday Free Entry · Code Released' : 'Entry Authorized · Code Released'}</p>
          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-green-400/20 bg-black/30 p-4">
            <KeyRound className="h-4 w-4 text-green-400" />
            <code className="break-all font-mono text-sm font-black tracking-wider text-white">{ticket.departmentalCode}</code>
            <button type="button" onClick={() => copy(ticket.departmentalCode!, 'code')} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white">
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400">This code is one-use and belongs to the {department} department.{freeTicket ? ' Free Saturday codes expire at 10:00 a.m. UTC+01:00.' : ''}</p>
          <Button
            type="button"
            onClick={() => onCodeReady(ticket.departmentalCode!, reconciled && ticket.payerEmail ? {name:ticket.payerName || '',email:ticket.payerEmail} : loanApplicant || undefined)}
            className="mt-5 h-11 w-full bg-green-600 font-black uppercase tracking-widest hover:bg-green-500"
          >
            <ShieldCheck className="mr-2 h-4 w-4" /> {freeTicket ? 'Continue Free Registration' : 'Use Code & Continue Registration'}
          </Button>
        </div>
      )}

      {ticket.status === 'CODE_ISSUED' && !codeIssued && (
        <div role="alert" className="space-y-3 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-center">
          <p className="text-sm font-bold text-amber-100">
            Your registration was authorized, but its one-use code is currently unavailable.
          </p>
          <p className="text-xs leading-5 text-slate-200">
            {ticket.codeExpired
              ? 'The code has expired. If your entry loan was approved, use Restore my approved registration code above.'
              : 'Please check your ticket status again. If it remains unavailable, contact Administrations with your ticket number.'}
            Do not create another loan or pay for the same approved ticket.
          </p>
          <Button type="button" variant="outline" onClick={() => void refreshTicket()}
            className="min-h-11 w-full border-amber-200/40 text-amber-100">
            Check released code again
          </Button>
        </div>
      )}

      {ticket.status === 'REJECTED' && (
        <div className="rounded-2xl border border-red-400/20 bg-red-400/5 p-5 text-center">
          <p className="text-sm font-black uppercase tracking-widest text-red-300">Payment Not Verified</p>
          <p className="mt-2 text-xs text-slate-400">{ticket.rejectedReason || 'Administrations could not verify this payment.'}</p>
          {reconciled ? <p className="mt-3 text-xs text-slate-300">Contact Administrations before making any further payment.</p> : <Button type="button" onClick={resetTicket} className="mt-4 bg-slate-700 hover:bg-slate-600">Present a New Ticket</Button>}
        </div>
      )}

      {ticket.status === 'EXPIRED' && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-5 text-center">
          <p className="text-sm font-black uppercase tracking-widest text-amber-300">Ticket Expired</p>
          {ticket.paymentReference || reconciled || paymentHeldForLoan ? <p className="mt-3 text-xs text-slate-300">Keep this ticket and contact Administrations for review. Do not create another payment or entry loan.</p> : <Button type="button" onClick={resetTicket} className="mt-4 bg-slate-700 hover:bg-slate-600">Present a New Ticket</Button>}
        </div>
      )}

      {error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-center text-xs font-bold text-red-300">{error}</p>}

      <Button type="button" variant="ghost" onClick={onBack} className="w-full text-slate-500">
        <ArrowLeft className="mr-2 h-3 w-3" /> Select Different Role
      </Button>
    </div>
  )
}
