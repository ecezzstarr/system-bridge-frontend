'use client'

import { useEffect, useState } from 'react'
import { Gift, MessageCircle, Phone, CheckCircle2, RefreshCw, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getAuthHeaders } from '@/lib/auth-client'
import { openWhatsAppWithNumber } from '@/components/external-apps-nav'
import { emitWeaveMotion } from '@/lib/weave-interaction-motion'
import { visiblePoll } from '@/lib/visible-poll'

export function DailyProspectClaim({onOpenProspects}:{onOpenProspects:()=>void}) {
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const [claim, setClaim] = useState<any>(null)
  const [error, setError] = useState('')

  const load = async (silent = false, signal?: AbortSignal) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/bridger/daily-prospect', { headers: getAuthHeaders(), cache: 'no-store', signal })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load daily prospect')
      setClaimed(Boolean(data.claimed))
      setClaim(data.claim || null)
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      setError(err?.message || 'Unable to load daily prospect')
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    const refresh=()=>void load(true)
    window.addEventListener('weave:flame-workshop-confirmed',refresh)
    const stop=visiblePoll(signal => load(true, signal), 60000, false)
    return ()=>{stop();window.removeEventListener('weave:flame-workshop-confirmed',refresh)}
  }, [])

  const claimToday = async () => {
    setClaiming(true)
    setError('')
    try {
      const response = await fetch('/api/bridger/daily-prospect', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({}),
      })
      const data = await response.json()
      if (!response.ok || data.success !== true || !data.claim) throw new Error(data.error || 'No free prospect is available')
      setClaimed(true)
      setClaim(data.claim || null)
      if (data.already_claimed === false) emitWeaveMotion({kind:'route',label:'Daily Prospect entered Bridger outreach',intensity:1.15,confirmed:true,source:'daily-prospect'})
    } catch (err: any) {
      const label=err?.message||'Unable to claim daily prospect'
      emitWeaveMotion({kind:'interruption',label,intensity:.6,confirmed:true,source:'daily-prospect'})
      setError(label)
    } finally {
      setClaiming(false)
    }
  }

  const phone = claim?.whatsapp || claim?.whatsapp_number || claim?.phone
  const name = claim?.name || claim?.full_name || 'Daily Prospect'
  const outreachMessage =
    claim?.message_sent ||
    `Hello ${name}. My name is your Bridger from WEAVE. I work with people around something they are already trying to build, sell, organize or move forward in their life or work. Can I ask what you currently do, or what you're trying to make work better?`

  return (
    <section className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-5 sm:p-6 shadow-lg">
      <div className="absolute right-0 top-0 h-32 w-32 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15">
              <Gift className="h-6 w-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-white">Hope · Daily Prospect Claim</h2>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300">
                  1 FREE / DAY
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                Claim one unverified Prospect candidate each day and farm for a real interaction through Bridger outreach.
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">A claim confirms your candidate assignment only. It does not verify the person, number, WhatsApp account, interest, response or conversion.</p>
            </div>
          </div>

          {!claimed && !loading && (
            <Button
              data-presence-output="Claim Daily Prospect into Bridger outreach"
              onClick={claimToday}
              disabled={claiming}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {claiming ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Gift className="mr-2 h-4 w-4" />}
              Claim Today&apos;s Prospect
            </Button>
          )}
        </div>

        {loading && (
          <div className="mt-5 h-20 animate-pulse rounded-xl bg-slate-800/60" />
        )}

        {!loading && error && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void load()} className="border-amber-400/20 text-amber-100"><RefreshCw className="mr-2 h-4 w-4"/>Refresh intake</Button>
          </div>
        )}

        {!loading && claimed && claim && (
          <div className="mt-5 rounded-xl border border-slate-700 bg-slate-950/60 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-emerald-400">Candidate claimed for today</span>
                </div>
                <p className="text-lg font-semibold text-white">{name}</p>
                {phone && <p className="text-sm text-slate-400">{phone}</p>}
                <p className="mt-2 text-xs text-slate-500">
                  This unverified candidate is also in My Prospects with its WEAVE outreach record. Real response is what begins verification.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:items-end">
                {phone && (
                  <Button
                    onClick={() => openWhatsAppWithNumber(phone, outreachMessage)}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <MessageCircle className="mr-2 h-4 w-4" />
                    Message Prospect
                  </Button>
                )}
                <Button type="button" onClick={onOpenProspects} variant="outline" className="border-slate-700">
                    <Users className="mr-2 h-4 w-4" />
                    Open My Prospects
                </Button>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Your daily free claim is used. The next free prospect candidate becomes available on the next calendar day.
            </p>
          </div>
        )}

        {!loading && !claimed && !error && (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-sm text-slate-400">
            <Phone className="h-4 w-4 text-emerald-400" />
            Claim once each day, then take the unverified candidate directly into your outreach.
          </div>
        )}
      </div>
    </section>
  )
}
