"use client"

import { useUsdValue } from '@/components/usd-value'

import { usePathname, useRouter } from "next/navigation"
import { Search, Wallet, Settings, LogOut, Radio, Sparkles, MessageCircle, Flame } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PresenceIndicator } from "@/components/presence-indicator"
import { NotificationBell } from "@/components/notification-bell"
import { useState, useEffect, useSyncExternalStore } from "react"
import Link from "next/link"
import {flameHandoffOwner,subscribeFlameConsole,getFlameConsoleOpen,emptyFlameConsole,setFlameConsoleOpen,supportsFlameConsole} from "@/lib/flame-workshop-handoff"
import { useAuth } from "@/lib/auth-provider"
import { visiblePoll } from "@/lib/visible-poll"
import { AmbiencePreferenceControl } from '@/components/world/ambience-preference'

interface AppHeaderProps {
  user?: {
    name: string
    role: string
    avatar?: string
  }
}

export function AppHeader({ user }: AppHeaderProps) {
  const usd = useUsdValue()
  const router = useRouter()
  const [search, setSearch] = useState("")
  const { user: authUser, logout } = useAuth()
  const effectiveUser = user || (authUser ? { name: authUser.name || 'WEAVE User', role: authUser.role || 'user', avatar: authUser.avatar || undefined } : undefined)
  const [accountOpen, setAccountOpen] = useState(false)
  const pathname=usePathname()||'/'
  const owner=authUser?.id?flameHandoffOwner(authUser.id,authUser.role||''):''
  const flameOpen=useSyncExternalStore(subscribeFlameConsole,()=>getFlameConsoleOpen(owner),emptyFlameConsole)
  const inlineFlame=supportsFlameConsole(pathname)&&['admin','bridger','agent','client','legion'].includes(authUser?.role||'')
  const openPersonalFlame=()=>{setAccountOpen(false);if(inlineFlame)setFlameConsoleOpen(owner,!flameOpen);else if(pathname!=='/flame')router.push('/flame');else document.querySelector<HTMLTextAreaElement>('[data-flame-interaction="true"] textarea')?.focus()}
  useEffect(()=>setAccountOpen(false),[pathname])
  const [flameCoinBalance, setFlameCoinBalance] = useState<number | null>(null)
  const [carrierOpen, setCarrierOpen] = useState(false)

  useEffect(() => {
    if (!authUser?.id) {
      setFlameCoinBalance(null)
      return
    }

    setFlameCoinBalance(null)
    const token = localStorage.getItem('ssb_auth_token')
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
    // Balance refresh must not wait on slow/failed Paystack gateway requests.
    const refreshWallet = async (signal: AbortSignal) => {
      const result = await fetch('/api/wallet/balance', {
        headers, cache: 'no-store', signal,
      })
      if (!result.ok) return
      const data = await result.json()
      if (!signal.aborted && data.success &&
          data.flameCoinBalance != null && Number.isFinite(Number(data.flameCoinBalance))) {
        setFlameCoinBalance(Number(data.flameCoinBalance))
      }
    }
    let stopBalance = visiblePoll(refreshWallet, 20000)
    const onWalletChange=()=>{stopBalance();stopBalance=visiblePoll(refreshWallet,20000)}
    window.addEventListener('weave:flame-usage',onWalletChange)
    const stopRecovery = ['admin', 'agent', 'bridger', 'client'].includes(authUser.role || '')
      ? visiblePoll(async signal => {
          await fetch('/api/deposit/paystack/reconcile', {
            method: 'POST', headers, signal, cache: 'no-store',
          }).catch(() => {})
        }, 20000)
      : () => {}


    const carrierController=new AbortController()
    const carrierTimeout=window.setTimeout(()=>carrierController.abort(),10000)
    setCarrierOpen(false)
    fetch('/api/carrier/access', {
      headers, cache: 'no-store',signal:carrierController.signal,
    })
      .then(res => res.json())
      .then(data => {if(!carrierController.signal.aborted)setCarrierOpen(Boolean(data?.access?.active))})
      .catch(() => {})
      .finally(()=>window.clearTimeout(carrierTimeout))

    return () => { carrierController.abort();window.clearTimeout(carrierTimeout);window.removeEventListener('weave:flame-usage',onWalletChange);stopBalance(); stopRecovery() }
  }, [authUser?.id, authUser?.role])

  if (!effectiveUser) return null

  const positionLabel = effectiveUser.role === 'bridger'
    ? 'Hope · Bridger'
    : effectiveUser.role === 'agent'
      ? 'Stability · Agent'
      : effectiveUser.role === 'client'
        ? 'Client · File Folder'
        : effectiveUser.role === 'admin'
          ? 'A Time · Administrations'
          : effectiveUser.role
  const presenceLabel = effectiveUser.role === 'bridger'
    ? 'Hope'
    : effectiveUser.role === 'agent'
      ? 'Stability'
      : effectiveUser.role === 'client'
        ? 'Lord/Lady'
        : effectiveUser.role === 'admin'
          ? 'A Time'
          : 'Presence'
  const roleLabel = effectiveUser.role === 'admin'
    ? 'Administrations'
    : effectiveUser.role.charAt(0).toUpperCase() + effectiveUser.role.slice(1)
  const lifestyleVisible=['agent','bridger','client'].includes(effectiveUser.role)

  const renderAvatar = (mobile = false) => (
    <span className={`relative flex ${mobile ? 'h-8 w-8' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 p-[1px]`}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-slate-950">
        {effectiveUser.avatar ? (
          <img
            src={effectiveUser.avatar}
            alt={effectiveUser.name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span className="text-[10px] font-black text-white md:text-xs">
            {effectiveUser.name.charAt(0).toUpperCase()}
          </span>
        )}
      </span>
      <PresenceIndicator className="absolute -bottom-0.5 -right-0.5" />
    </span>
  )

  const renderAccountMenu = (align: 'left'|'right') => (
    <div
      data-weave-floating-ui="true"
      data-weave-account-menu="position-controls"
      className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-12 w-[min(14rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#030914]/96 p-2 shadow-2xl backdrop-blur-xl`}
    >
      <div className="border-b border-white/[.07] px-3 py-2">
        <p className="truncate text-[10px] font-black text-white">{effectiveUser.name}</p>
        <p className="mt-0.5 text-[8px] font-black uppercase tracking-[.14em] text-slate-500">{positionLabel} position</p>
      </div>
      {['agent', 'bridger', 'client', 'admin'].includes(effectiveUser.role) && (
        <Link href={'/' + effectiveUser.role + '/dashboard'} onClick={()=>setAccountOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Department buildings</Link>
      )}
      <Link href="/" onClick={()=>setAccountOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Open World · Company Grounds</Link>
      <Link href="/search" onClick={()=>setAccountOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Search work and systems</Link>
      <Link href="/flame" onClick={()=>setAccountOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Flame building</Link>
      <AmbiencePreferenceControl />
      <button
        type="button"
        onClick={() => { setAccountOpen(false); router.push('/weave/reach-delivery') }}
        className="mt-1 flex w-full items-center gap-3 rounded-xl border border-sky-300/10 bg-sky-300/[0.04] px-3 py-2.5 text-left text-[10px] font-black text-sky-100 hover:bg-sky-300/[0.08] hover:text-white"
        data-weave-reach-delivery-entry="account-menu"
      >
        <MessageCircle className="h-4 w-4 text-sky-300" />Reach and Delivery
      </button>
      {lifestyleVisible && (
        <button
          type="button"
          onClick={() => { setAccountOpen(false); router.push('/weave/lifestyles') }}
          className="mt-1 flex w-full items-center gap-3 rounded-xl border border-yellow-300/10 bg-yellow-300/[0.04] px-3 py-2.5 text-left text-[10px] font-black text-yellow-100 hover:bg-yellow-300/[0.08] hover:text-white"
        >
          <Sparkles className="h-4 w-4 text-yellow-300" />Lifestyle · Position Access
        </button>
      )}
      {carrierOpen && (
        <button
          type="button"
          onClick={() => { setAccountOpen(false); router.push('/weave/carrier') }}
          className="mt-1 flex w-full items-center gap-3 rounded-xl border border-sky-300/10 bg-sky-300/[0.04] px-3 py-2.5 text-left text-[10px] font-black text-sky-100 hover:bg-sky-300/[0.08] hover:text-white"
        >
          <Radio className="h-4 w-4 text-sky-300" />Carrier · Enter as Ace
        </button>
      )}
      <button
        type="button"
        onClick={() => { setAccountOpen(false); router.push(effectiveUser.role === 'client' ? '/client/settings' : '/settings') }}
        className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[10px] font-bold text-slate-300 hover:bg-white/[.04] hover:text-white"
      >
        <Settings className="h-4 w-4" />Settings
      </button>
      <button
        type="button"
        onClick={() => { setAccountOpen(false); logout(); router.replace(effectiveUser.role === 'client' ? '/client/login' : '/login') }}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[10px] font-bold text-slate-400 hover:bg-red-400/[.06] hover:text-red-200"
      >
        <LogOut className="h-4 w-4" />Sign Out
      </button>
    </div>
  )

  return (<>
    <header
      className="weave-header fixed left-2 right-2 top-[max(.5rem,env(safe-area-inset-top))] z-40 flex h-12 min-w-0 items-center rounded-2xl border border-sky-200/10 bg-[#020914] px-2 shadow-sm sm:left-3 sm:right-3 sm:px-3 md:left-5 md:right-5 md:px-4"
      data-weave-world-header="top"
      data-flame-interaction="header"
    >
      <div
        className="flex w-full min-w-0 items-center gap-1 md:hidden"
        data-weave-phone-order="presence-interaction-value-signal"
        aria-label="WEAVE phone controls"
      >
        <div className="relative min-w-0 flex-1" data-phone-chrome="presence">
          <button
            type="button"
            onClick={() => setAccountOpen(open => !open)}
            className="flex h-11 min-w-0 max-w-[9rem] items-center gap-2 rounded-full px-1 text-left hover:bg-white/[.035]"
            aria-label={`Open ${positionLabel} position controls`}
            aria-expanded={accountOpen}
          >
            {renderAvatar(true)}
            <span className="hidden min-w-0 min-[340px]:block">
              <span className="block truncate text-[9px] font-black uppercase tracking-[.08em] text-white">{presenceLabel}</span>
              <span className="mt-0.5 block truncate text-[7px] font-bold uppercase tracking-[.12em] text-slate-500">{roleLabel}</span>
            </span>
            <span
              data-weave-live-word="station"
              className="ml-0.5 flex shrink-0 items-center gap-1 text-[7px] font-black uppercase tracking-[.08em] text-orange-200"
              title="Flame Event live"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-orange-300 shadow-[0_0_10px_rgba(251,146,60,.8)]" />
              <span className="hidden min-[430px]:inline">Live</span>
            </span>
          </button>
          {accountOpen && renderAccountMenu('left')}
        </div>

        {authUser?.id&&<button type="button" data-phone-chrome="interaction" onClick={openPersonalFlame} aria-label="Operate with Flame" aria-expanded={inlineFlame?flameOpen:undefined} aria-controls={inlineFlame&&flameOpen?"weave-flame-operating-console":undefined} className={"flex h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold "+(flameOpen||pathname==='/flame'?"bg-amber-500/20 text-amber-600":"text-amber-300")}><Flame className="h-5 w-5"/><span>Flame</span></button>}

        <Button
          variant="ghost"
          size="sm"
          data-phone-chrome="value"
          className="h-11 w-11 shrink-0 rounded-full px-0 text-slate-300 hover:bg-cyan-300/[0.06] hover:text-white"
          onClick={() => router.push('/wallet')}
          aria-label={`Open wallet, balance ${usd(flameCoinBalance)}`}
        >
          <Wallet className="h-4 w-4 text-cyan-300" />
        </Button>

        <div className="shrink-0" data-phone-chrome="signal">
          <NotificationBell position="phone" />
        </div>
      </div>

      <div className="hidden w-full min-w-0 items-center justify-between gap-2 md:flex">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div data-weave-live-word="station" className="weave-flame-live-indicator max-w-[8rem] items-center gap-1.5 overflow-hidden rounded-full border border-orange-300/20 bg-orange-400/[0.07] px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-orange-100">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-300 shadow-[0_0_12px_rgba(251,146,60,.8)]" />
            Flame Live
          </div>

          <div className="relative min-w-0 flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              type="search"
              placeholder="Search WEAVE work and systems..."
              aria-label="Search WEAVE work and systems"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && search.trim()) {
                  router.push(`/search?q=${encodeURIComponent(search.trim())}`)
                }
              }}
              className="h-8 border-transparent bg-transparent pl-10 text-xs focus-visible:ring-cyan-500/30"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 lg:gap-4">
          {lifestyleVisible && <Button variant="ghost" size="sm" data-lifestyle-entry="open-weave-desktop" className="h-8 gap-2 px-3 text-xs font-black text-yellow-100" onClick={() => router.push('/weave/lifestyles')}><Sparkles className="h-4 w-4" />Lifestyle</Button>}
          <Button
            variant="outline"
            size="sm"
            className="h-8 min-w-10 gap-2 border-white/5 bg-transparent px-3"
            onClick={() => router.push('/wallet')}
            aria-label={`Open wallet, balance ${usd(flameCoinBalance)}`}
          >
            <Wallet className="h-4 w-4 text-cyan-400" />
            <span data-weave-live-word="station" className="font-mono text-xs">
              {usd(flameCoinBalance)}
            </span>
          </Button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountOpen(open => !open)}
              className="rounded-full"
              aria-label="Open position controls"
              aria-expanded={accountOpen}
            >
              {renderAvatar(false)}
            </button>
            {accountOpen && renderAccountMenu('right')}
          </div>

          {authUser?.id&&<button type="button" onClick={openPersonalFlame} aria-label="Operate with Flame" aria-expanded={inlineFlame?flameOpen:undefined} aria-controls={inlineFlame&&flameOpen?"weave-flame-operating-console":undefined} className={"flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold "+(flameOpen||pathname==='/flame'?"bg-amber-500/20 text-amber-600":"text-amber-300")}><Flame className="h-4 w-4"/>Flame</button>}
          <NotificationBell position="desktop" />
        </div>
      </div>

    </header>
    <div aria-hidden="true" data-weave-header-spacer="true" className="h-[calc(max(.5rem,env(safe-area-inset-top))+3.5rem)] shrink-0"/>
  </>)
}
