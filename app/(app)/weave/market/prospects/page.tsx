'use client'
import { useUsdValue } from '@/components/usd-value'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BridgingWorkspace } from '@/components/bridger/bridging-workspace'
import { candidateNumber, NUMBER_BRIDGING_REWARD_NGN } from '@/lib/hope-bridging-policy'
import { DailyProspectClaim } from '@/components/bridger/daily-prospect-claim'
import { getAuthHeaders } from '@/lib/auth-client'
import { fetchJsonWithTimeout } from '@/lib/fetch-with-timeout'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, Package, ShoppingCart, CheckCircle2, AlertCircle, Wallet, Send, MessageCircle, Users, BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth-provider'

interface ProspectPackage {
  id: string
  title: string
  description: string
  price_trx: string
  created_at: string
}

interface MyProspect {
  outreachId: string
  status: 'pending' | 'sent' | 'responded' | 'opened' | 'converted' | 'invalid_number'
  messageSent: string
  sentAt: string | null
  lastActivityAt: string
  name: string
  country: string | null
  prospectWhatsapp: string
  phone: string
  bridgeUrl: string | null
}

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  pending: { label: 'Unverified · Not Sent Yet', color: 'bg-slate-500/10 text-slate-400 border-slate-500/20' },
  sent: { label: 'Sent · Awaiting Response', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  opened: { label: 'Opened Link', color: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
  responded: { label: 'Responded · Real Interaction', color: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' },
  converted: { label: 'Converted — Client', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  invalid_number: { label: 'Not on WhatsApp', color: 'bg-red-500/10 text-red-400 border-red-500/20' },
}

export default function ProspectMarketPage() {
  const { user, updateBalance } = useAuth()
  const router = useRouter()
  const personalBuilding = usePathname() === '/bridger/my-prospects'
  const usd = useUsdValue()
  const [marketTab, setMarketTab] = useState<'browse' | 'mine'>('browse')
  const [marketView,setMarketView]=useState<'profiles'|'numbers'>('profiles')
  const showProfiles=user?.role==='bridger'&&marketView==='profiles'
  useEffect(()=>{if(!personalBuilding&&new URLSearchParams(window.location.search).get('view')==='numbers')setMarketView('numbers')},[personalBuilding])
  const tab = personalBuilding ? 'mine' : marketTab

  function setTab(next: 'browse' | 'mine') {
    if (user?.role === 'bridger') {
      router.push(next === 'mine' ? '/bridger/my-prospects' : '/weave/market/prospects')
    } else {
      setMarketTab(next)
    }
  }

  const openedOutreach = useRef('')
  // Browse tab state
  const [packages, setPackages] = useState<ProspectPackage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [purchasingId, setPurchasingId] = useState<string | null>(null)

  // My Prospects tab state
  const [myProspects, setMyProspects] = useState<MyProspect[]>([])
  const [replacementQuota, setReplacementQuota] = useState({ limit: 10, used: 0, remaining: 10 })
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [numberInput, setNumberInput] = useState('')
  const [mineLoading, setMineLoading] = useState(true)
  const [savingNumber, setSavingNumber] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [pendingWhatsAppIds, setPendingWhatsAppIds] = useState<string[]>([])
  const [bridgePermissionIds,setBridgePermissionIds]=useState<string[]>([])
  const [packagesError,setPackagesError]=useState('')
  const [prospectsError,setProspectsError]=useState('')
  const [reportingId, setReportingId] = useState<string | null>(null)
  const [startingJobId,setStartingJobId]=useState<string|null>(null)

  useEffect(() => {
    if (!personalBuilding&&!showProfiles) void fetchPackages()
  }, [personalBuilding,showProfiles])
  useEffect(() => {
    if (personalBuilding || !user || new URLSearchParams(window.location.search).get('tab') !== 'mine') return
    if (user.role === 'bridger') router.replace('/bridger/my-prospects')
    else setMarketTab('mine')
  }, [personalBuilding, user?.role, router])
  useEffect(()=>{
    if(!user?.id)return
    try{
      const saved=JSON.parse(localStorage.getItem('weave:outreach-pending-whatsapp:'+user.id)||'[]')
      if(Array.isArray(saved))setPendingWhatsAppIds(saved.filter((id):id is string=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id)).slice(0,80))
    }catch{setPendingWhatsAppIds([])}
  },[user?.id])
  const rememberPendingWhatsApp=(ids:string[])=>{
    const unique=[...new Set(ids)].slice(0,80)
    setPendingWhatsAppIds(unique)
    if(user?.id)try{localStorage.setItem('weave:outreach-pending-whatsapp:'+user.id,JSON.stringify(unique))}catch{}
  }

  useEffect(() => {
    if (tab === 'mine') fetchMine()
  }, [tab])

  const fetchPackages = async () => {
    setIsLoading(true)
    setPackagesError('')
    try {
      const {response:res,data} = await fetchJsonWithTimeout('/api/market/prospects', { headers:getAuthHeaders(),cache:'no-store' })
      if (!res.ok || !data.success) throw new Error(data.error||'Prospect packages could not load')
      setPackages(Array.isArray(data.packages)?data.packages:[])
    } catch (error) {
      setPackagesError(error instanceof Error?error.message:'Prospect packages could not load')
      toast.error('Failed to load marketplace')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (tab !== 'mine' || mineLoading || prospectsError) return
    const id = new URLSearchParams(window.location.search).get('outreach')
    if (!id || openedOutreach.current === id || !myProspects.some(person => person.outreachId === id)) return
    const record = document.getElementById('outreach-'+id)
    if (!record) return
    record.focus({preventScroll:true})
    record.scrollIntoView({block:'center'})
    openedOutreach.current = id
  }, [tab, mineLoading, prospectsError, myProspects])

  const fetchMine = async () => {
    setMineLoading(true)
    setProspectsError('')
    try {
      const {response:res,data} = await fetchJsonWithTimeout('/api/bridger/prospects', { headers:getAuthHeaders(),cache:'no-store' })
      if(!res.ok||!data.success)throw new Error(data.error||'Your prospect records could not load')
      if (data.success) {
        setMyProspects(Array.isArray(data.prospects)?data.prospects:[])
        if (data.replacementQuota) setReplacementQuota(data.replacementQuota)
        setWhatsappNumber(data.whatsappNumber || '')
        setNumberInput(data.whatsappNumber || '')
      }
    } catch (error) {
      setProspectsError(error instanceof Error?error.message:'Your prospects could not load')
      toast.error('Failed to load your prospects')
    } finally {
      setMineLoading(false)
    }
  }

  const startNumberJob=async(p:MyProspect)=>{
    if(startingJobId)return
    setStartingJobId(p.outreachId)
    try{
      const {response,data}=await fetchJsonWithTimeout('/api/hope/bridging',{
        method:'POST',headers:getAuthHeaders(),
        body:JSON.stringify({action:'start_number_job',outreachId:p.outreachId}),
      })
      if(!response.ok||!data.id)throw Error(data.error||'Could not open the number Bridging job')
      router.push('/weave/market/prospects?job='+encodeURIComponent(data.id))
    }catch(error){toast.error(error instanceof Error?error.message:'Could not open the number job. Retry safely.')}
    finally{setStartingJobId(null)}
  }

  const handlePurchase = async (packageId: string) => {
    setPurchasingId(packageId)
    try {
      const res = await fetch('/api/market/prospects/purchase', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ packageId })
      })
      const data = await res.json()
      if (data.success) {
        toast.success('Package claimed! Check "My Prospects" to send your first message.'); if (typeof data.newBalance === 'number') updateBalance(data.newBalance)
        fetchPackages()
      } else if(data.purchaseCompleted){
        toast.warning('Package purchase was recorded, but Agent commission or receipt reconciliation needs attention. You have not been charged twice. Your candidates remain in My Prospects.')
        setTab('mine')
        await fetchMine()
        await fetchPackages()
      } else {
        toast.error(data.error || 'Purchase not completed')
      }
    } catch (error) {
      toast.error('Could not confirm the purchase result. Check My Prospects and receipts before buying again.')
    } finally {
      setPurchasingId(null)
    }
  }

  const handleSaveNumber = async () => {
    if (!numberInput.trim()) return
    setSavingNumber(true)
    try {
      const res = await fetch('/api/bridger/prospects', {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ whatsappNumber: numberInput.trim() }),
      })
      const data = await res.json().catch(()=>({}))
      if(!res.ok||!data.success)throw new Error(data.error||'WhatsApp number could not be saved')
      setWhatsappNumber(data.whatsappNumber)
      setNumberInput(data.whatsappNumber)
      toast.success('WhatsApp number saved')
    } catch (error) {
      toast.error(error instanceof Error?error.message:'Failed to save number')
    } finally {
      setSavingNumber(false)
    }
  }

  const handleReportInvalid = async (p: MyProspect) => {
    setReportingId(p.outreachId)
    try {
      const res = await fetch(`/api/bridger/prospects/${p.outreachId}/report-invalid`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })
      const data = await res.json()
      if (data.success) {
        toast.success(data.message || 'Prospect report recorded.')
        await fetchMine()
      } else {
        toast.error(data.error || 'Failed to report prospect')
      }
    } catch (error) {
      toast.error('Failed to report')
    } finally {
      setReportingId(null)
    }
  }

  const normalizeWhatsAppTarget = (p: MyProspect) =>
    (p.prospectWhatsapp || p.phone || '').replace(/\D/g, '')

  const openWhatsApp = (target: string, message: string) => {
    const waUrl = `https://wa.me/${target}?text=${encodeURIComponent(message)}`
    // Same-tab navigation is deliberate: Android/PWA webviews can suppress
    // window.open popups, while a direct navigation reliably hands off to
    // WhatsApp and returns the Bridger to WEAVE through normal app history.
    window.location.assign(waUrl)
  }

  // Opening wa.me does NOT confirm sending a message. WhatsApp may be
  // unavailable, closed, or abandoned before the user presses Send.
  const handleSend = (p: MyProspect) => {
    const target = normalizeWhatsAppTarget(p)
    if (!/^[1-9]\d{6,14}$/.test(target)) {
      toast.error('This Prospect needs a valid international WhatsApp number')
      return
    }
    if(!p.messageSent?.trim()){
      toast.error('No prepared first message is available for this Prospect')
      return
    }
    rememberPendingWhatsApp([...pendingWhatsAppIds,p.outreachId])
    openWhatsApp(target, p.messageSent)
  }

  const handleConfirmSent = async (p:MyProspect)=>{
    if(!pendingWhatsAppIds.includes(p.outreachId))return
    setSendingId(p.outreachId)
    try{
      const res=await fetch(`/api/bridger/prospects/${p.outreachId}/send`,{
        method:'POST',headers:getAuthHeaders(),
        body:JSON.stringify({confirmedSent:true}),
        keepalive:true,
      })
      const data=await res.json().catch(()=>({}))
      if(!res.ok||!data.success)throw new Error(data.error||'Could not confirm your message')
      rememberPendingWhatsApp(pendingWhatsAppIds.filter(id=>id!==p.outreachId))
      toast.success('Your WhatsApp send confirmation has been recorded. This is not proof of a reply.')
      await fetchMine()
    }catch(error){
      toast.error(error instanceof Error?error.message:'Could not record your confirmation')
    }finally{setSendingId(null)}
  }

  const handleSendBridge = (p: MyProspect) => {
    if (!p.bridgeUrl) {
      toast.error('Create or activate Bridge AI before sending this prospect into the Bridge')
      return
    }
    const target = normalizeWhatsAppTarget(p)
    if (!/^[1-9]\d{6,14}$/.test(target)) {
      toast.error('This Prospect needs a valid international WhatsApp number')
      return
    }
    if(!bridgePermissionIds.includes(p.outreachId)){
      toast.error('Confirm that this person asked to receive their Bridge first')
      return
    }
    const message = `I've opened your WEAVE Bridge. Enter with the movement we were discussing; you do not need to understand every part of WEAVE at once. ${p.bridgeUrl}`
    openWhatsApp(target, message)
  }

  return (
    <div className="container mx-auto py-10 space-y-8">
      {!personalBuilding && !showProfiles && user?.role === 'bridger' && <div id="daily-candidate" className="scroll-mt-24"><DailyProspectClaim onOpenProspects={()=>{
        if(tab==='mine') void fetchMine()
        else setTab('mine')
        document.getElementById('prospect-tabs')?.scrollIntoView({block:'start'})
      }}/></div>}
      {!personalBuilding && <><div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="bg-blue-600 p-3 rounded-xl shadow-lg shadow-blue-900/20">
            <ShoppingCart className="h-8 w-8 text-white" />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-[.16em] text-sky-300">Hope · Bridger Department</p>
            <h1 className="text-3xl font-black tracking-tighter text-white uppercase italic">Prospect Marketplace</h1>
            <p className="text-slate-400 font-medium">Find published profile jobs (₦300–₦10,000) or claim free unverified numbers for ₦300 Bridging jobs.</p>
          </div>
        </div>

        <Card className="bg-slate-900/50 border-slate-700 backdrop-blur-xl shrink-0">
          <CardContent className="p-4 flex items-center gap-3">
            <Wallet className="h-5 w-5 text-[#e8b93f]" />
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Your Balance</p>
              <p className="text-lg font-black text-white">{usd(user?.platform_wallet_balance)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {!showProfiles&&<><section className="rounded-2xl border border-emerald-300/25 bg-emerald-300/[.045] p-5" data-bridger-outreach-quick-start="true">
        <h2 className="text-xl font-bold text-white">Start real outreach · Three actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm leading-6 text-slate-200">
          <p><strong className="text-emerald-200">1. Find a candidate.</strong> Claim today's free contact or claim a published package for free. Numbers and interest are unverified. In My Prospects, start a ₦300 Bridging job for an assigned number.</p>
          <p><strong className="text-emerald-200">2. Contact personally.</strong> Open WhatsApp and actually send the prepared message. Return here to confirm only after sending. Two genuine contacts per working hour is the company standard.</p>
          <p><strong className="text-emerald-200">3. Respond and earn.</strong> Listen, then share Bridge AI only with permission. The ₦300 Bridging reward requires a willing reply, screenshot and independent Mandate confirmation; Forensics credits TRX. Sale commissions are separate.</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm"><Link href="/bridger/email-outreach" className="min-h-11 rounded-xl border border-white/20 px-4 py-3 font-semibold text-emerald-100">Email Outreach</Link><Link href="/distribution-studio" className="min-h-11 rounded-xl border border-white/20 px-4 py-3 font-semibold text-emerald-100">Social publication drafts</Link><Link href="/bridger/river-call-outreach" className="min-h-11 rounded-xl border border-white/20 px-4 py-3 font-semibold text-emerald-100">Consent-based River calls</Link></div>
      </section>
      <Link href="/bridger/working-manual" className="flex flex-col gap-1 rounded-xl border border-sky-400/25 bg-sky-400/5 px-5 py-4 transition-colors hover:bg-sky-400/10 sm:flex-row sm:items-center sm:justify-between">
        <span><span className="block text-[10px] font-black uppercase tracking-[.16em] text-sky-300">Bridger Working Manual</span><span className="mt-1 block text-sm font-semibold text-white">Contact at least two prospects every working hour.</span></span>
        <span className="text-xs font-bold text-sky-200">Read the working standard →</span>
      </Link></>}

      </>}
      {personalBuilding&&<Link href="/weave/market/prospects" className="inline-flex min-h-11 items-center rounded-lg border border-sky-400/30 px-4 text-sm font-semibold text-sky-100">Prospect Market · Paid Bridging jobs</Link>}
      <div id="prospect-tabs" className="flex flex-wrap scroll-mt-24 gap-2 border-b border-slate-800">
        {user?.role==='bridger'&&!personalBuilding&&<button onClick={()=>{setMarketView('profiles');setTab('browse')}} className={`px-4 py-2 text-sm font-bold uppercase tracking-tight ${tab==='browse'&&showProfiles?'text-blue-400 border-b-2 border-blue-400':'text-slate-500'}`}>Paid Bridging jobs</button>}
        <button
          onClick={() => {if(personalBuilding){router.push('/weave/market/prospects?view=numbers');return};setMarketView('numbers');setTab('browse')}}
          className={`px-4 py-2 text-sm font-bold uppercase tracking-tight ${tab === 'browse' && !showProfiles ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-500'}`}
        >
          Browse Packages · Numbers
        </button>
        <button
          onClick={() => setTab('mine')}
          className={`px-4 py-2 text-sm font-bold uppercase tracking-tight flex items-center gap-1 ${tab === 'mine' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-500'}`}
        >
          <Users className="h-3 w-3" /> My Prospects
        </button>
      </div>

      {tab === 'browse' ? (showProfiles?<BridgingWorkspace scope="hope" embedded/>:(
        <>
          {packagesError&&<div role="alert" className="mb-4 rounded-xl border border-rose-300/30 bg-rose-300/5 p-4 text-sm text-rose-100">{packagesError} <button type="button" onClick={()=>void fetchPackages()} className="ml-2 underline">Retry package load</button></div>}
          {isLoading ? (
            <div className="flex justify-center py-40">
              <Loader2 className="h-12 w-12 animate-spin text-blue-500 opacity-20" />
            </div>
          ) : packagesError && packages.length===0 ? null : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {packages.length === 0 ? (
                <div className="col-span-full py-40 text-center space-y-4">
                  <Package className="h-16 w-16 text-slate-800 mx-auto" />
                  <p className="text-slate-500 font-medium italic">No prospect packages available at the moment.</p>
                </div>
              ) : (
                packages.map((pkg) => (
                  <Card key={pkg.id} className="border-slate-700 bg-slate-900/50 backdrop-blur-xl flex flex-col hover:border-blue-500/50 transition-colors">
                    <CardHeader>
                      <div className="flex justify-between items-start mb-2">
                        <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 uppercase text-[9px] font-black">Unverified candidates</Badge>
                        <span className="text-[10px] text-slate-500 font-mono">{new Date(pkg.created_at).toLocaleDateString()}</span>
                      </div>
                      <CardTitle className="text-xl font-black text-white italic">{pkg.title}</CardTitle>
                      <CardDescription className="text-slate-400 text-xs line-clamp-2">{pkg.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-4">
                      <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/50">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle className="h-3 w-3 text-amber-400" />
                          <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Candidate contact numbers</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-3 w-3 text-amber-400" />
                          <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Reachability and interest not verified</span>
                        </div>
                      </div>

                      <div className="flex items-baseline gap-1">
                        <span className="text-xl font-black text-white">Free</span>
                      </div>
                    </CardContent>
                    <CardFooter className="pt-0">
                      <Button
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-tighter"
                        disabled={purchasingId === pkg.id}
                        onClick={() => handlePurchase(pkg.id)}
                      >
                        {purchasingId === pkg.id ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                          <ShoppingCart className="h-4 w-4 mr-2" />
                        )}
                        Claim free package
                      </Button>
                    </CardFooter>
                  </Card>
                ))
              )}
            </div>
          )}

          <div className="bg-blue-900/10 border border-blue-900/20 rounded-2xl p-6 flex gap-4 items-start">
            <AlertCircle className="h-6 w-6 text-blue-400 shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-blue-400 uppercase tracking-tight">Purchase Agreement</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                By purchasing a Prospect package, you are buying access to candidate contact movement, not verified people or guaranteed leads. A candidate number may be guessed, unavailable, not on WhatsApp, uninterested, or may never respond. Verification begins only when real outreach produces a real response. Begin with human contact and recognition. Send the system-approved Bridge only after the person understands why the next step is relevant and agrees to continue. Misuse of Prospect contact information may result in Bridger status suspension.
              </p>
            </div>
          </div>
        </>
      )) : (
        <div className="space-y-6">
          <Link href="/bridger/river-call-outreach" className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/30 bg-sky-400/10 px-5 py-4 text-sm font-semibold text-sky-100">
            <span>AI River · Live Calls — pay per consenting candidate and hand over to your WhatsApp</span>
            <span aria-hidden="true">→</span>
          </Link>
          <div className="border-y border-amber-300/15 bg-amber-300/[.035] px-4 py-4 sm:px-5">
            <p className="text-[9px] font-black uppercase tracking-[.16em] text-amber-200">Hope · before outreach</p>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">The Prospect in front of you is a candidate, not a verified person or guaranteed contact. Read the Crossing Notebook one page at a time. First contact is human-first. The Bridge is a separate action only after recognition, response and permission.</p>
            <Link href="/bridger/crossing-notebook" className="mt-3 inline-flex items-center gap-2 text-[9px] font-black uppercase tracking-[.12em] text-amber-100">
              <BookOpen className="h-3.5 w-3.5" /> Open Crossing Notebook
            </Link>
          </div>

          <Card className="border-slate-700 bg-slate-900/50">
            <CardHeader>
              <CardTitle className="text-sm">Your WhatsApp Number</CardTitle>
              <CardDescription className="text-xs">Optional contact identity for your Bridger profile. Sending a Prospect no longer depends on this field.</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Input
                value={numberInput}
                onChange={(e) => setNumberInput(e.target.value)}
                placeholder="+1 555 000 0000"
                className="bg-slate-800 border-slate-700 text-white"
              />
              <Button onClick={handleSaveNumber} disabled={savingNumber || !numberInput.trim()} className="bg-blue-600 hover:bg-blue-700">
                {savingNumber ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
              </Button>
            </CardContent>
          </Card>

          <div data-whatsapp-replacement-quota="daily" className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm text-amber-100">
            <p className="font-bold">Not on WhatsApp replacements: {replacementQuota.used} / {replacementQuota.limit} today</p>
            <p className="mt-1 text-xs text-slate-400">Each reported, unverified number can receive one unused replacement candidate. At most 10 replacements are issued per day (Nigeria time). {replacementQuota.remaining} remaining. Reports after the limit will not create extra candidates.</p>
          </div>
          {prospectsError&&<div role="alert" className="rounded-xl border border-rose-300/30 bg-rose-300/5 p-4 text-sm text-rose-100">{prospectsError} <button type="button" onClick={()=>void fetchMine()} className="ml-2 underline">Retry my records</button></div>}
          {mineLoading ? (
            <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-slate-700" /></div>
          ) : prospectsError && myProspects.length===0 ? null : myProspects.length === 0 ? (
            <div className="text-center py-20 text-slate-500 text-sm">
              <p>No prospects assigned yet.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-3">
                {user?.role==='bridger' && <a href={personalBuilding ? "/weave/market/prospects#daily-candidate" : "#daily-candidate"} className="inline-flex min-h-11 items-center px-3 text-emerald-200 underline">Check today’s free candidate</a>}
                <button type="button" onClick={()=>setTab('browse')} className="min-h-11 px-3 text-blue-300 underline">Browse packages</button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {myProspects.map((p) => {
                const st = STATUS_LABEL[p.status] || STATUS_LABEL.pending
                return (
                  <Card key={p.outreachId} id={'outreach-'+p.outreachId} tabIndex={-1} className="scroll-mt-20 bg-slate-900/50 border-slate-700 focus:outline focus:outline-2 focus:outline-amber-300">
                    <CardContent className="flex items-center justify-between py-4">
                      <div>
                        <p className="text-white font-medium">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.country ? p.country+" · " : ""}{p.prospectWhatsapp || p.phone}</p>
                        <Badge variant="outline" className={`mt-1 text-[10px] ${st.color}`}>{st.label}</Badge>
                      </div>
                      {p.status === 'pending' ? (
                        <div className="flex max-w-[20rem] flex-wrap gap-2" data-whatsapp-send-requires-confirmation={p.outreachId}>
                          {pendingWhatsAppIds.includes(p.outreachId)&&<p className="w-full text-xs leading-5 text-amber-200">WhatsApp was opened. Return after actually sending; this candidate is still unverified and not marked sent.</p>}
                          <Button size="sm" onClick={()=>handleSend(p)}
                            className="min-h-11 bg-blue-600 hover:bg-blue-700">
                            <Send className="mr-1 h-3.5 w-3.5"/>{pendingWhatsAppIds.includes(p.outreachId)?'Reopen WhatsApp':'Open WhatsApp · Send'}
                          </Button>
                          {pendingWhatsAppIds.includes(p.outreachId)&&<>
                            <Button size="sm" variant="outline" disabled={sendingId===p.outreachId}
                              onClick={()=>void handleConfirmSent(p)} className="min-h-11 border-emerald-400/40 text-emerald-200">
                              {sendingId===p.outreachId?'Confirming…':'I actually sent it'}
                            </Button>
                            <Button size="sm" variant="outline" onClick={()=>rememberPendingWhatsApp(pendingWhatsAppIds.filter(id=>id!==p.outreachId))}
                              className="min-h-11 border-slate-500 text-slate-300">Did not send</Button>
                          </>}
                          <Button size="sm" variant="outline" disabled={reportingId===p.outreachId}
                            onClick={()=>handleReportInvalid(p)} className="min-h-11 border-red-500/30 text-red-400">
                            {reportingId===p.outreachId?<Loader2 className="mr-1 h-3 w-3 animate-spin"/>:'Not on WhatsApp?'}
                          </Button>
                        </div>
                      ) : p.status === 'converted' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : p.status === 'sent' ? (
                        <div className="flex flex-wrap gap-2">
                          <label className="flex items-start gap-2 text-xs leading-5 text-amber-100"><input type="checkbox" className="mt-1" checked={bridgePermissionIds.includes(p.outreachId)} onChange={event=>setBridgePermissionIds(ids=>event.target.checked?[...new Set([...ids,p.outreachId])]:ids.filter(id=>id!==p.outreachId))}/>This person requested their WEAVE Bridge</label>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!p.bridgeUrl||!bridgePermissionIds.includes(p.outreachId)}
                            onClick={() => handleSendBridge(p)}
                            className="border-amber-300/30 text-amber-200 hover:bg-amber-300/10"
                          >
                            <MessageCircle className="mr-1 h-3 w-3" />
                            Send Bridge When Ready
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={reportingId === p.outreachId}
                            onClick={() => handleReportInvalid(p)}
                            className="border-red-500/30 text-red-400 hover:bg-red-500/10"
                          >
                            {reportingId === p.outreachId ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Not on WhatsApp?'}
                          </Button>
                        </div>
                      ) : (
                        <MessageCircle className="h-5 w-5 text-slate-500" />
                      )}
                    </CardContent>
                    {user?.role==='bridger'&&['pending','sent','responded','opened'].includes(p.status)&&Boolean(candidateNumber(p.prospectWhatsapp)||candidateNumber(p.phone))&&
                      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/80 pt-3">
                        <p className="text-xs text-slate-300">Unverified number · ₦{NUMBER_BRIDGING_REWARD_NGN.toLocaleString('en-NG')} on confirmed connection</p>
                        <Button size="sm" className="min-h-11 bg-amber-700 hover:bg-amber-800" disabled={startingJobId!==null} onClick={()=>void startNumberJob(p)}>
                          {startingJobId===p.outreachId?'Opening…':'Start / open Bridging job'}
                        </Button>
                      </CardFooter>}
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
