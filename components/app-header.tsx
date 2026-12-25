"use client"

import {openEchoInWorkspace} from '@/lib/echo-workspace'
import {FLAME_BOARD_OPEN} from '@/lib/flame-model-board'
import { useUsdValue } from '@/components/usd-value'

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Search, Wallet, Settings, LogOut, Radio, Sparkles, MessageCircle, Flame } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PresenceIndicator } from "@/components/presence-indicator"
import { NotificationBell } from "@/components/notification-bell"
import { useState, useEffect } from "react"
import { useAuth } from "@/lib/auth-provider"
import {watchBalance,refreshBalance} from '@/lib/wallet-balance-client'
import { visiblePoll } from "@/lib/visible-poll"
import { AmbiencePreferenceControl } from '@/components/world/ambience-preference'
import { InlineLiveSound } from '@/components/personal-flame'
import { WEAVE_DEPARTMENT_LABELS } from '@/lib/weave-company-grounds-directory'

interface AppHeaderProps {
  user?: {
    name: string
    role: string
    avatar?: string
  }
}

export function AppHeader(_props: AppHeaderProps) {
  const usd = useUsdValue()
  const router = useRouter()
  const [search, setSearch] = useState("")
  const { user: authUser, token, logout, isAuthenticated } = useAuth()
  // Account identity belongs to the current authenticated session only; never
  // use somebody else's passed-in profile or an email address as display name.
  const accountName = [authUser?.name,authUser?.username].find(value=>typeof value==='string'&&value.trim()&&!/^\S+@\S+\.\S+$/.test(value.trim()))?.trim() || 'My account'
  const effectiveUser = isAuthenticated && authUser?.id
    ? {name:accountName,role:authUser.role || 'user',avatar:authUser.avatar}
    : undefined
  const [accountOpen, setAccountOpen] = useState(false)
  const isAdministrator=authUser?.role==='admin'
  const flameName='Flame'
  const openFlame=()=>{
    if(document.querySelector('[data-flame-primary-workspace]')){
      window.dispatchEvent(new Event(FLAME_BOARD_OPEN));return
    }
    if(isAdministrator){router.push('/admin/dashboard');return}
    if(!openEchoInWorkspace())router.push('/flame')
  }
  const [flameCoinBalance, setFlameCoinBalance] = useState<number | null>(null)
  const [carrierOpen, setCarrierOpen] = useState(false)

  useEffect(() => {
    if (!authUser?.id) {
      setFlameCoinBalance(null)
      return
    }

    setFlameCoinBalance(null)
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
    const stopBalance=watchBalance(authUser.id,token,snapshot=>setFlameCoinBalance(snapshot?.balance??null))
    let nextRecovery=0
    const resumeRecovery=()=>{nextRecovery=0}
    window.addEventListener('weave:deposit-attempt',resumeRecovery)
    const stopRecovery = ['admin', 'agent', 'bridger', 'client'].includes(authUser.role || '')
      ? visiblePoll(async signal => {
          if(Date.now()<nextRecovery)return
          const response=await fetch('/api/deposit/paystack/reconcile', {
            method: 'POST', headers, signal, cache: 'no-store',
          })
          if(!response.ok)return
          const data=await response.json()
          if(signal.aborted)return
          if(data.credited>0)refreshBalance(authUser.id,token)
          // Keep active reconciliation responsive, back off when there is no pending work.
          if(data.checked===0)nextRecovery=Date.now()+120000
        }, 20000)
      : () => {}


    fetch('/api/carrier/access', {
      headers, cache: 'no-store',
    })
      .then(res => res.json())
      .then(data => setCarrierOpen(Boolean(data?.access?.active)))
      .catch(() => setCarrierOpen(false))

    return () => {
      window.removeEventListener('weave:deposit-attempt',resumeRecovery)
      stopBalance();stopRecovery()
    }
  }, [authUser?.id, authUser?.role,token])

  if (!effectiveUser) return null

  const positionLabel = (authUser?.role && WEAVE_DEPARTMENT_LABELS[authUser.role]) || 'Weave · Account'
  const accountControlLabel = `Open ${effectiveUser.name} account controls, ${positionLabel}`
  const lifestyleVisible=['agent','bridger','client'].includes(effectiveUser.role)

  const renderAvatar = (mobile = false) => (
    <span data-weave-position-avatar className={`relative flex ${mobile ? 'h-8 w-8 max-[380px]:hidden' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 p-[1px]`}>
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
        <p className="break-words text-xs font-bold text-white">{effectiveUser.name}</p>
        <p className="mt-0.5 text-[8px] font-black uppercase tracking-[.14em] text-slate-500">{positionLabel}</p>
      </div>
      {['agent', 'bridger', 'client', 'admin'].includes(effectiveUser.role) && (
        <a href={'/' + effectiveUser.role + '/dashboard'} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Department workspace</a>
      )}
      <a href="/" className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Company Grounds</a>
      <Link href="/system-store" prefetch={false} onClick={()=>setAccountOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold">Apps &amp; systems</Link>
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
          onClick={() => { setAccountOpen(false); window.location.assign('/weave/lifestyles') }}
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

  return (
    <header
      className="weave-header relative z-40 mx-2 mt-2 mb-1 flex min-h-12 shrink-0 min-w-0 items-center rounded-full border border-border bg-background px-2 sm:mx-3 sm:px-3 md:mx-5 md:px-4"
      data-weave-world-header="top"
      data-weave-account-header="true"
    >
      <Link href="/" className="weave-company-home" aria-label="Weave of Presence Ltd · Company Grounds">
        <img src="/icon.svg?v=4" alt="" width={32} height={32} />
        <span>Weave of Presence Ltd</span>
      </Link>
      <div
        className="flex w-full min-w-0 items-center gap-1 md:hidden"
        data-weave-phone-order="presence-interaction-value-signal"
        aria-label="WEAVE phone controls"
      >
        <div className="relative min-w-0 flex-1" data-phone-chrome="presence">
          <button
            type="button"
            onClick={() => setAccountOpen(open => !open)}
            className="flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-full px-1 text-left hover:bg-muted/50"
            aria-label={accountControlLabel}
            aria-expanded={accountOpen}
          >
            {renderAvatar(true)}
            <span className="min-w-0 flex-1">
              <span data-weave-account-owner className="block truncate text-xs font-bold leading-tight text-foreground" title={effectiveUser.name}>{effectiveUser.name}</span>
              <span data-weave-account-department className="mt-0.5 block text-[10px] font-semibold leading-tight text-muted-foreground">{positionLabel}</span>
            </span>
            <span
              data-weave-live-word="station"
              className="ml-0.5 hidden shrink-0 items-center gap-1 text-[7px] font-semibold text-orange-200 min-[480px]:flex"
              title="Flame Event live"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-orange-300 shadow-[0_0_10px_rgba(251,146,60,.8)]" />
              <span className="hidden min-[430px]:inline">Live</span>
            </span>
          </button>
          {accountOpen && renderAccountMenu('left')}
        </div>

        {lifestyleVisible && <Button variant="ghost" size="sm" data-lifestyle-entry="open-weave-phone" className="hidden h-11 shrink-0 px-2 text-xs font-medium text-foreground min-[480px]:inline-flex" onClick={() => window.location.assign('/weave/lifestyles')}>Lifestyle</Button>}
        <Button
          variant="ghost"
          size="sm"
          data-phone-chrome="interaction"
          className="h-11 w-10 shrink-0 rounded-full px-0 text-foreground hover:bg-muted/50"
          onClick={() => router.push('/search')}
          aria-label="Search WEAVE work and systems"
        >
          <Search className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="sm"
          data-phone-chrome="value"
          className="h-11 w-10 shrink-0 rounded-full px-0 text-foreground hover:bg-muted/50"
          onClick={() => router.push('/wallet')}
          aria-label={`Open wallet, balance ${usd(flameCoinBalance)}`}
        >
          <Wallet className="h-4 w-4 text-cyan-300" />
        </Button>

        {authUser?.id&&<button type="button" onClick={openFlame} data-weave-flame-entry aria-label={`Open ${flameName} workspace`} className="h-11 w-10 shrink-0 rounded-full text-primary hover:bg-muted/50"><Flame className="mx-auto h-5 w-5"/></button>}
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

          <div className="relative w-full min-w-0 max-w-64 lg:max-w-96">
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
              className="flex min-h-11 items-center gap-2 rounded-full px-1 text-left hover:bg-muted/50"
              aria-label={accountControlLabel}
              aria-expanded={accountOpen}
            >
              {renderAvatar(false)}
              <span className="min-w-0 max-w-[15rem]">
                <span data-weave-account-owner className="block truncate text-xs font-bold leading-tight text-foreground" title={effectiveUser.name}>{effectiveUser.name}</span>
                <span data-weave-account-department className="mt-0.5 block text-[10px] font-semibold leading-tight text-muted-foreground">{positionLabel}</span>
              </span>
            </button>
            {accountOpen && renderAccountMenu('right')}
          </div>

          {authUser?.id&&<button type="button" onClick={openFlame} data-weave-flame-entry aria-label={`Open ${flameName} workspace`} className="flex items-center gap-1.5 text-xs font-bold text-amber-300"><Flame className="h-4 w-4"/>{flameName}</button>}
          <NotificationBell position="desktop" />
        </div>
      </div>

      {authUser?.id&&<InlineLiveSound/>}
    </header>
  )
}
