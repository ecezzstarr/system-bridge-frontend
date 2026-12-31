'use client'

import { FLAME_PREPAID_DISCLOSURE } from '@/lib/flame-usage-policy'
import { useState, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth-provider'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Eye, EyeOff, Lock, Mail, User, Briefcase, Handshake, Gift, ShieldCheck, ScrollText, Target, ArrowLeft, CheckCircle2, MessageCircle, ShieldAlert, Key, Loader2 } from 'lucide-react'
import { WeaveLogo } from '@/components/weave-logo'
import { DepartmentEntryTicketGate } from '@/components/department-entry-ticket-gate'
import { departmentEntryTicketPrice } from '@/lib/department-entry-pricing'
import { WEAVE_WRITING } from '@/lib/weave-writing'
import { WEAVE_SYSTEM_MAP } from '@/lib/weave-system-map'
import { FLAME_EVENT_INTRO } from '@/lib/weave-event'
import { isFlameEventActive } from '@/lib/flame-event-landing'

type Step = 'role' | 'dept-gate' | 'notice' | 'terms' | 'guide' | 'details'
const BRIDGER_DRAFT_KEY = 'weave:staff:registration-draft:v1'

function RegisterContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { register, isLoading } = useAuth()

  const [step, setStep] = useState<Step>('role')
  const [saturdayFreeOpen, setSaturdayFreeOpen] = useState(false)
  const [referredBy, setReferredBy] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    name: '',
    gender: '' as 'male' | 'female' | '',
    password: '',
    confirmPassword: '',
    role: '' as 'agent' | 'bridger' | '',
    departmentalCode: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isValidatingCode, setIsValidatingCode] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [termsScrolledToEnd, setTermsScrolledToEnd] = useState(false)
  const [fullNameConfirm, setFullNameConfirm] = useState('')
  const [approvedLoanApplicant, setApprovedLoanApplicant] = useState<{name:string;email:string}|null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const submissionLock = useRef(false)

  useEffect(() => {
    let mounted = true
    const check = async () => {
      try {
        const response = await fetch('/api/department-entry/saturday-free', { cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json()
        if (mounted) setSaturdayFreeOpen(Boolean(data.active))
      } catch {}
    }
    void check()
    const interval = window.setInterval(() => { void check() }, 60_000)
    return () => { mounted = false; window.clearInterval(interval) }
  }, [])

  // Retain the applicant's non-secret details within this tab. Never put
  // passwords or the typed Terms confirmation into browser storage.
  useEffect(() => {
    const ref = searchParams.get('ref')
    const roleParam = searchParams.get('role')
    try {
      const stored = sessionStorage.getItem(BRIDGER_DRAFT_KEY)
      const draft = stored ? JSON.parse(stored) : null
      const desiredRole: 'agent' | 'bridger' | '' =
        roleParam === 'bridger' || roleParam === 'agent'
          ? roleParam
          : draft?.role === 'bridger' || draft?.role === 'agent' ? draft.role : ''
      const sameRole = desiredRole && draft?.role === desiredRole
      setReferredBy(ref || (sameRole ? draft.referredBy || null : null))
      if (desiredRole) setFormData(prev => ({
        ...prev,
        role: desiredRole,
        departmentalCode: sameRole ? String(draft.departmentalCode || '') : '',
        email: sameRole ? String(draft.email || '') : '',
        username: sameRole ? String(draft.username || '') : '',
        name: sameRole ? String(draft.name || '') : '',
        gender: sameRole && ['male','female'].includes(draft.gender) ? draft.gender : '',
      }))
      if (searchParams.get('entry') !== 'loan' && !new URLSearchParams(window.location.hash.slice(1)).has('entry-reconciliation') && sameRole && ['notice','terms','guide','details'].includes(draft.step) && draft.departmentalCode) {
        setStep(draft.step)
      } else if (desiredRole) {
        setStep('dept-gate')
      }
    } catch {
      if (roleParam === 'bridger' || roleParam === 'agent') {
        setFormData(prev => ({...prev, role: roleParam}))
        setStep('dept-gate')
      }
    } finally {
      setDraftReady(true)
    }
  // Read referral parameters once, not on every render while someone types.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!draftReady || !formData.role) return
    try {
      sessionStorage.setItem(BRIDGER_DRAFT_KEY, JSON.stringify({
        step, role:formData.role, departmentalCode:formData.departmentalCode,
        email:formData.email, username:formData.username, name:formData.name, gender:formData.gender,
        referredBy,
      }))
    } catch {}
  }, [draftReady,step,formData.role,formData.departmentalCode,formData.email,formData.username,formData.name,formData.gender,referredBy])

  const handleRoleSelect = (role: 'agent' | 'bridger') => {
    setError(null)
    setApprovedLoanApplicant(null)
    setFormData(prev => ({ ...prev, role, departmentalCode: prev.role===role?prev.departmentalCode:'' }))
    setStep('dept-gate')
  }

  const handleVerifyCode = async () => {
    if (!formData.departmentalCode) {
      setError('Please enter your departmental code.')
      return
    }

    setIsValidatingCode(true)
    setError(null)
    try {
      const response = await fetch('/api/auth/validate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: formData.departmentalCode,
          department: formData.role.toUpperCase()
        })
      })

      const result = await response.json()
      if (result.valid) {
        setStep('notice')
      } else {
        setError(result.error || 'Invalid code.')
      }
    } catch (err) {
      setError('Connection error. Please try again.')
    } finally {
      setIsValidatingCode(false)
    }
  }

  const handleTermsScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 20) {
      setTermsScrolledToEnd(true)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submissionLock.current) return
    setError(null)

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match')
      return
    }
    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    if (!formData.gender) {
      setError('Choose your gender at registration')
      return
    }
    if (!formData.role) {
      setError('Please select a role')
      return
    }
    if (approvedLoanApplicant && formData.email.trim().toLowerCase() !== approvedLoanApplicant.email) {
      setError('Use the email address on your approved entry-loan application. Your code is assigned to that applicant.')
      return
    }
    if (fullNameConfirm.trim().toLowerCase() !== formData.name.trim().toLowerCase()) {
      setError('Your typed name must match the Full Name field exactly to confirm the Terms of Service.')
      return
    }

    submissionLock.current = true
    setIsSubmitting(true)
    try {
      await register({
        email: formData.email,
        username: formData.username,
        name: formData.name,
        gender: formData.gender,
        password: formData.password,
        role: formData.role as 'agent' | 'bridger',
        department: formData.role.toUpperCase(),
        departmentalCode: formData.departmentalCode,
        referredBy: referredBy || undefined,
        termsAccepted: true,
        fullNameConfirmed: fullNameConfirm.trim(),
      } as any)
      try { sessionStorage.removeItem(BRIDGER_DRAFT_KEY) } catch {}
      // Once the one-use code is committed, remove only this role's cached
      // entry-ticket token. Never delete another department's application.
      try { sessionStorage.removeItem('weave_department_entry_' + formData.role.toUpperCase()) } catch {}
      try { localStorage.removeItem('weave_department_entry_' + formData.role.toUpperCase() + '_approved_loan_resume'); localStorage.removeItem('weave_department_entry_' + formData.role.toUpperCase() + '_reconciliation_resume') } catch {}
      // Preserve WEAVE's shared Company Loop arrival while keeping the actual
      // Agent/Bridger workspaces as the route when the event is not active.
      router.replace(await isFlameEventActive() ? '/event' : formData.role === 'bridger' ? '/bridger/dashboard' : '/agent/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Your information remains on this page; you can retry.')
      submissionLock.current = false
      setIsSubmitting(false)
    }
  }

  // Step 1: Role Selection
  if (step === 'role') {
    return (
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardHeader className="text-center flex flex-col items-center">
          <WeaveLogo size="md" className="mb-2" />
          <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">{WEAVE_WRITING.positionAccess.chooseTitle}</CardTitle>
          <CardDescription>{WEAVE_WRITING.positionAccess.chooseDetail} Optional Lifestyle access costs 11 System Switch once for either role. Choose in-person work with Stability or online work with Hope. For either role, working for a Client requires accepting a Legion position through Lifestyle.{' '}
            <Link href="/company-overview" className="underline">Compare the roles and learn about Legion employment</Link></CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => handleRoleSelect('agent')}
              className="p-5 sm:p-6 rounded-lg border-2 border-slate-600 bg-slate-700/30 hover:border-blue-500 hover:bg-blue-500/10 transition-all text-left group"
            >
              <Briefcase className="h-8 w-8 text-blue-400 mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="font-bold text-white mb-2 uppercase tracking-wide">Agent</h3>
              <p className="text-xs text-slate-400 mb-3">{WEAVE_SYSTEM_MAP.positions.agent.description}</p>
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-md p-2">
                <p className="text-[10px] text-blue-300 font-black uppercase">Product sales + qualifying commissions</p>
              </div>
            </button>
            <button
              onClick={() => handleRoleSelect('bridger')}
              className="p-5 sm:p-6 rounded-lg border-2 border-slate-600 bg-slate-700/30 hover:border-green-500 hover:bg-green-500/10 transition-all text-left group"
            >
              <Handshake className="h-8 w-8 text-green-400 mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="font-bold text-white mb-2 uppercase tracking-wide">Bridger</h3>
              <p className="text-xs text-slate-400 mb-3">{WEAVE_SYSTEM_MAP.positions.bridger.description}</p>
              <div className="bg-green-500/10 border border-green-500/30 rounded-md p-2">
                <p className="text-[10px] text-green-300 font-black uppercase">Verified Client crossing share</p>
              </div>
            </button>
          </div>
          <section data-department-event-explanation="true" className="space-y-2 rounded-lg border border-amber-300/25 bg-amber-300/[.06] p-4 text-left">
            <p className="text-xs font-black uppercase tracking-wide text-amber-200">{FLAME_EVENT_INTRO.name}</p>
            <p className="text-xs font-bold text-slate-200">{FLAME_EVENT_INTRO.period} · Same event for both departments</p>
            <p className="text-xs leading-5 text-slate-300">{FLAME_EVENT_INTRO.summary}</p>
            <p className="text-xs leading-5 text-slate-400">{FLAME_EVENT_INTRO.next}</p>
            <p className="text-[11px] font-semibold text-amber-100">Agent entry: $5 · Bridger entry: $10 outside the offer. Every Saturday during Burning River, both are FREE from 8:00–10:00 a.m. UTC+01:00. Their daily work differs. Entry alone does not create earnings.</p>
          </section>
          <div className="text-center text-sm pt-2">
            <span className="text-slate-500">{WEAVE_WRITING.positionAccess.existing} </span>
            <Link href="/login" className="text-cyan-400 hover:text-cyan-300 font-bold uppercase text-xs tracking-widest">{WEAVE_WRITING.positionAccess.signIn}</Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  // Step 2: Departmental Entry Ticket Gate
  if (step === 'dept-gate') {
    return (
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardHeader className="text-center flex flex-col items-center">
          <ShieldAlert className="h-10 w-10 text-amber-500 mb-2" />
          <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">Department Entry Ticket</CardTitle>
          <CardDescription>
            {saturdayFreeOpen
              ? 'Saturday free entry is open now (8:00–10:00 a.m. UTC+01:00). No entry payment is required.'
              : <>{formData.role === 'agent' ? 'Agent' : 'Bridger'} entry is released through a verified ${departmentEntryTicketPrice(formData.role === 'agent' ? 'AGENT' : 'BRIDGER')} USD ticket. Saturday entry is free from 8:00–10:00 a.m. UTC+01:00 during Burning River.</>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DepartmentEntryTicketGate
            department={formData.role.toUpperCase() as 'AGENT' | 'BRIDGER'}
            prioritizeLoan={searchParams.get('entry') === 'loan'}
            onCodeReady={(code, applicant) => {
              if (applicant?.email) {
                const approved = { name: applicant.name.trim(), email: applicant.email.trim().toLowerCase() }
                setApprovedLoanApplicant(approved)
                setFormData(prev => ({
                  ...prev, departmentalCode: code,
                  email: approved.email, name: approved.name || prev.name,
                }))
              } else {
                setApprovedLoanApplicant(null)
                setFormData(prev => ({ ...prev, departmentalCode: code }))
              }
              setError(null)
              setStep('notice')
            }}
            onBack={() => {
              setError(null)
              setStep('role')
            }}
          />
        </CardContent>
      </Card>
    )
  }

  // Step 3: WEAVE Paid Platform Notice
  if (step === 'notice') {
    return (
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardHeader className="text-center flex flex-col items-center">
          <WeaveLogo size="md" className="mb-2" />
          <ShieldCheck className="h-10 w-10 text-amber-400 mb-2" />
          <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">Authorized Entry</CardTitle>
          <CardDescription className="text-green-400 font-bold">Code Validated: {formData.departmentalCode}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 space-y-2">
            <p className="text-sm text-amber-200 font-semibold">WEAVE is a company platform.</p>
            <p className="text-sm text-slate-300">
              Most services on this platform are paid. As {formData.role === 'agent' ? 'an Agent' : 'a Bridger'}, you are entering an authorized WEAVE position, not a Client position.
            </p>
          </div>
          <ul className="text-sm text-slate-400 space-y-2">
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-green-400 flex-shrink-0 mt-0.5" /> Your account activity, earnings, and client dealings happen under WEAVE's terms.</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-green-400 flex-shrink-0 mt-0.5" /> Bridgers have no recurring subscription. Agentic-Bridger is an optional permanent 11 System Switch Lifestyle purchase.</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-green-400 flex-shrink-0 mt-0.5" /> You will be asked to review and accept our Terms of Service next.</li>
          </ul>
          <Button onClick={() => setStep('terms')} className="w-full bg-amber-600 hover:bg-amber-700 font-bold uppercase tracking-widest h-11">
            I Understand, Continue
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep('dept-gate')} className="w-full text-slate-400">
            <ArrowLeft className="h-3 w-3 mr-2" /> Back
          </Button>
        </CardContent>
      </Card>
    )
  }

  // Step 4: Terms of Service
  if (step === 'terms') {
    return (
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardHeader className="text-center flex flex-col items-center">
          <ScrollText className="h-8 w-8 text-cyan-400 mb-2" />
          <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">{WEAVE_WRITING.positionAccess.termsTitle}</CardTitle>
          <CardDescription>{WEAVE_WRITING.positionAccess.termsDetail}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            onScroll={handleTermsScroll}
            className="h-64 overflow-y-auto bg-slate-900/60 border border-slate-700 rounded-lg p-4 text-xs text-slate-400 space-y-3"
          >
            <p><strong className="text-slate-300">1. Platform Nature.</strong> WEAVE is a paid operational platform. Access to Arena, Casino, the Enterprise Systems Exchange, and related paid functions may require an active balance, subscription, contract, or company approval.</p>
            <p><strong className="text-slate-300">2. Role Responsibilities.</strong> {formData.role === 'agent' ? 'Agents sell and distribute food produced by Stability in person. An Agent may work for a Client only through Legion employment in Lifestyle. Qualifying commission earnings and any separately approved salaried appointments are recorded under their own terms.' : `Bridgers work in Hope through digital Prospect outreach and introduce File Folders to interested people worldwide. File Folder sales commissions depend on verified Client crossings, and Bridge AI templates cost 8 System Switch per opening. ${FLAME_PREPAID_DISCLOSURE} Agentic-Bridger is a one-time 11 System Switch Lifestyle purchase.`}</p>
            <p><strong className="text-slate-300">3. Financial Conduct.</strong> All deposits, withdrawals, and client fund handling must go through WEAVE's official channels. Off-platform arrangements with clients are not covered or protected by WEAVE.</p>
            <p><strong className="text-slate-300">4. Continuance & Access.</strong> Bridger positions do not expire due to monthly fees. Lifestyle job access for Agents and Bridgers follows permanent Agentic-Bridger ownership.</p>
            <p><strong className="text-slate-300">5. Conduct.</strong> Misrepresentation of WEAVE, fraudulent client dealings, or circumventing platform fees may result in immediate suspension.</p>
            <p><strong className="text-slate-300">6. Data & Communication.</strong> Your registered contact details may be used by WEAVE Administrations for account verification, payouts, and platform notices.</p>
            <p><strong className="text-slate-300">7. Changes.</strong> WEAVE may update these terms; continued use of the platform after an update constitutes acceptance.</p>
            <p className="text-slate-500 italic pt-2 text-center">— End of Terms —</p>
          </div>
          {!termsScrolledToEnd && (
            <p className="text-[10px] text-amber-500 text-center font-bold uppercase tracking-widest">Review the complete terms to continue</p>
          )}
          <Button
            onClick={() => setStep('guide')}
            disabled={!termsScrolledToEnd}
            className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:opacity-40 font-bold uppercase tracking-widest h-11"
          >
            {WEAVE_WRITING.positionAccess.acceptTerms}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep('notice')} className="w-full text-slate-400">
            <ArrowLeft className="h-3 w-3 mr-2" /> Back
          </Button>
        </CardContent>
      </Card>
    )
  }

  // Step 5: Client Acquisition Guide
  if (step === 'guide') {
    return (
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardHeader className="text-center flex flex-col items-center">
          <Target className="h-8 w-8 text-green-400 mb-2" />
          <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">{formData.role === 'agent' ? 'Stability · First Agent Activities' : 'Hope · First Bridger Activities'}</CardTitle>
          <CardDescription>{formData.role === 'agent' ? 'Sell and distribute company products, provide services and complete approved physical jobs in person. Bridger coordination is a separate commission stream.' : 'Explore online jobs, connect with people online and explain File Folders to interested prospects.'}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-3 text-sm text-slate-300" data-role-first-activities={formData.role}>
            {(formData.role === 'agent' ? [
              'Open Agent Work: check available company products, prices and order rules. Existing food lines include Agility, Electrolyte, Ember and Daisy Pastries. Physical Jobs lists released errands for eligible regional Agents.',
              'For products, verify the order and payment before promising delivery. For a released physical job, check its fee, transport and instructions, then return the required evidence for review.',
              'To supply shops, order allowed carton quantities through the Distribution Route. Record your stock, outlet supply and collection.',
              'Work with your attached Bridgers through their authorized programs and review qualifying commissions separately from food sales.',
            ] : [
              'Open Prospect Market, Email Outreach or Number Bay. A candidate is not a verified person, contact or customer.',
              'Reach out respectfully to interested people through digital channels worldwide, including Europe, and listen to their actual needs.',
              'Explain the File Folder, its cloud-based building possibilities, real prices and authorized Bridge AI entrance before requesting a decision.',
              'A File Folder sales commission requires a qualifying purchase. For a separate paid Bridging assignment, check what counts as a completed connection before starting.',
            ]).map((instruction,index)=>(
              <div key={instruction} className="flex gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500/20 text-green-400 text-xs font-bold flex items-center justify-center">{index+1}</span>
                <p className="text-xs leading-5">{instruction}</p>
              </div>
            ))}
            <p className="border-t border-amber-300/20 pt-3 text-xs text-amber-100">These activities belong to {FLAME_EVENT_INTRO.name}, {FLAME_EVENT_INTRO.period}. The event is shared; your department determines your daily work.</p>
          </div>
          <Button onClick={() => setStep('details')} className="w-full bg-green-600 hover:bg-green-700 mt-2 font-bold uppercase tracking-widest h-11">
            Complete Registration
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep('terms')} className="w-full text-slate-400">
            <ArrowLeft className="h-3 w-3 mr-2" /> Back
          </Button>
        </CardContent>
      </Card>
    )
  }

  // Step 6: Account Details
  return (
    <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-md mx-4 sm:mx-0">
      <CardHeader className="text-center">
        <CardTitle className="text-xl sm:text-2xl uppercase tracking-tighter">{WEAVE_WRITING.positionAccess.identityTitle}</CardTitle>
        <CardDescription className="flex items-center justify-center gap-2">
          {formData.role === 'agent' ? (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-black uppercase tracking-wider">
              <Briefcase className="h-3 w-3" /> Agent
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-green-500/10 border border-green-500/20 text-green-400 text-[10px] font-black uppercase tracking-wider">
              <Handshake className="h-3 w-3" /> Bridger
            </div>
          )}
          <span className="text-slate-500 font-mono text-[10px]">{formData.departmentalCode}</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" data-staff-registration="resumable">
          {error && (
            <div role="alert" aria-live="assertive" className="bg-red-500/10 border border-red-500/50 text-red-200 px-4 py-3 rounded-md text-xs leading-5 font-semibold">
              {error}
              <p className="mt-2 text-slate-300">Your entered details are still here. If the request timed out after payment or you think the account was created, <Link href="/login" className="underline text-cyan-200">try signing in</Link> before submitting again.</p>
            </div>
          )}

          {formData.role === 'bridger' && (
            <div className="relative">
              <Gift className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <Input
                type="text"
                placeholder="Referral code (optional)"
                value={referredBy || ''}
                onChange={(e) => setReferredBy(e.target.value.trim() || null)}
                className="pl-10 bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
                disabled={isSubmitting || isLoading}
              />
            </div>
          )}

          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <Input
              type="email"
              placeholder="Email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="pl-10 bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
              required
              disabled={isSubmitting || isLoading}
              readOnly={Boolean(approvedLoanApplicant)}
            />
          </div>

          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <Input
              type="text"
              placeholder="Username"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              className="pl-10 bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
              required
              disabled={isSubmitting || isLoading}
            />
          </div>

          <Input
            type="text"
            placeholder="Full Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
            required
            disabled={isSubmitting || isLoading}
          />

          <label className="block text-xs font-semibold text-slate-300">
            Gender
            <select required value={formData.gender} onChange={e=>setFormData({...formData,gender:e.target.value as 'male' | 'female' | ''})} className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-800 p-3 text-sm text-white">
              <option value="">Select gender</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>

          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <Input
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="pl-10 pr-10 bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
              required
              disabled={isSubmitting || isLoading}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <Input
            type="password"
            placeholder="Confirm Password"
            value={formData.confirmPassword}
            onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
            className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
            required
            disabled={isSubmitting || isLoading}
          />

          <div className="border-t border-slate-800 pt-4 space-y-2">
            <label className="text-[10px] text-slate-500 uppercase font-black tracking-widest ml-1">
              Type full name to confirm the Terms
            </label>
            <Input
              type="text"
              placeholder="Type your full name here"
              value={fullNameConfirm}
              onChange={(e) => setFullNameConfirm(e.target.value)}
              className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-600 text-xs"
              required
              disabled={isSubmitting || isLoading}
            />
          </div>

          <Button
            type="submit"
            className={`w-full font-black uppercase tracking-widest h-11 ${formData.role === 'agent' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-600 hover:bg-green-700'}`}
            disabled={isSubmitting || isLoading}
          >
            {isSubmitting || isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : `Commit as ${formData.role === 'agent' ? 'Agent' : 'Bridger'}`}
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep('guide')}
            className="w-full text-slate-500"
            disabled={isSubmitting || isLoading}
          >
            <ArrowLeft className="h-3 w-3 mr-2" /> Back
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function RegisterPage() {
  return (
    <Suspense fallback={
      <Card className="border-slate-700 bg-slate-800/50 backdrop-blur max-w-lg mx-4 sm:mx-0">
        <CardContent className="p-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-600 mx-auto" />
        </CardContent>
      </Card>
    }>
      <RegisterContent />
    </Suspense>
  )
}
