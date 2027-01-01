'use client'
import {SunshineEntryDebtDesk} from '@/components/sunshine/sunshine-entry-debt-desk'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { presenceKinds, type PresenceKind, type PresenceState } from '@/lib/sunshine-presence'

type SupportCase = {
  id: string; kind: PresenceKind; summary: string; state: PresenceState
  review_note: string | null; private_reflection?: string | null; revision: number
}
const kinds: Record<PresenceKind,string> = {education:'Education', accommodation:'Accommodation', livelihood:'Livelihood', regional_work:'Starting work in a new area', other:'Another need'}
const states: Record<PresenceState,string> = {private:'Private draft', submitted:'Waiting for Administrations', reviewing:'Under review', answered:'Next step available', withdrawn:'Closed by you'}
const endpoint = '/api/sunshine/presence'
const control = 'w-full rounded-lg border border-border bg-background p-3'
const button = 'min-h-11 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium disabled:opacity-50'

function CaseDesk({token, reviewer}: {token:string; reviewer:boolean}) {
  const [cases,setCases] = useState<SupportCase[]>([])
  const [kind,setKind] = useState<PresenceKind>('education')
  const [summary,setSummary] = useState('')
  const [notes,setNotes] = useState<Record<string,string>>({})
  const [busy,setBusy] = useState(false)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const attempt = useRef<{id:string; key:string} | null>(null)
  const lock = useRef(false)
  const load = useCallback(async (signal?:AbortSignal) => {
    const res = await fetch(endpoint+(reviewer?'?view=queue':''), {headers:{Authorization:'Bearer '+token},cache:'no-store',signal})
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Cases are unavailable.')
    if (!signal?.aborted) setCases(data.cases)
  }, [token,reviewer])
  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal).catch(e => {if (!controller.signal.aborted) setError(e.message)}).finally(() => {if (!controller.signal.aborted) setLoading(false)})
    return () => controller.abort()
  }, [load])

  async function act(payload: Record<string,unknown>, success: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true);setError('');setNotice('')
    try {
      const res = await fetch(endpoint, {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)})
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 409) await load().catch(() => {})
        throw new Error(data.error || 'Change not confirmed.')
      }
      if (payload.action === 'create') {attempt.current=null;setSummary('')}
      if (payload.action === 'answer' || payload.action === 'reflect') {
        const id = String(payload.id)
        setNotes(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== id)))
      }
      setNotice(success)
      try { await load() } catch { setError('The change was saved. Refresh to see the current case.') }
    } catch(e) {setError(e instanceof Error ? e.message : 'Change not confirmed. Refresh before retrying.')}
    finally {setBusy(false);lock.current=false}
  }
  function create() {
    const key = JSON.stringify([kind,summary.trim()])
    if (attempt.current?.key !== key) attempt.current = {id:crypto.randomUUID(),key}
    return act({action:'create',id:attempt.current.id,kind,summary},'Private draft saved. Nothing was sent.')
  }
  return <section id="sunshine-support-case" className="space-y-6 scroll-mt-24" aria-label={reviewer?'Sunshine review queue':'Your Sunshine cases'}>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {!reviewer&&<form className="space-y-3 rounded-xl border border-border p-4" onSubmit={e=>{e.preventDefault();void create()}}>
      <h2 className="text-lg font-semibold">Describe the next step you need help with</h2>
      <label className="block text-sm">What kind of support?<select value={kind} onChange={e=>setKind(e.target.value as PresenceKind)} className={control}>
        {presenceKinds.map(item=><option key={item} value={item}>{kinds[item]}</option>)}
      </select></label>
      <label className="block text-sm">Your summary<textarea className={control} value={summary} onChange={e=>setSummary(e.target.value)} rows={4} minLength={12} maxLength={1200} required /></label>
      <p className="text-sm text-muted-foreground">Include only what you would be comfortable sharing. Leave out addresses, payment details and private conversations.</p>
      <button className={button} disabled={busy}>Save private draft</button>
    </form>}
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{reviewer?'Cases awaiting a decision':'Your cases'}</h2>
      <button className={button} disabled={busy || loading} onClick={()=>{setError('');void load().catch(e=>setError(e.message))}}>Refresh cases</button>
    </div>
    {loading&&<p role="status">Loading cases…</p>}
    {!loading&&!cases.length&&<p className="text-sm text-muted-foreground">{reviewer?'No cases are awaiting review.':'You haven’t saved any cases yet.'}</p>}
    {cases.map(item=>{
      const change = (action:string, extra:Record<string,unknown>, message:string) =>
        act({action,id:item.id,revision:item.revision,...extra},message)
      return <article className="space-y-3 rounded-xl border border-border p-4" key={item.id}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{kinds[item.kind]}</h3><span className="text-sm text-muted-foreground">{states[item.state]}</span></div>
        <p className="text-xs text-muted-foreground">Case {item.id.slice(0,8)}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{item.summary}</p>
        {item.review_note&&<p className="whitespace-pre-wrap break-words border-l-2 border-border pl-3 text-sm"><strong>Administrations’ next step:</strong> {item.review_note}</p>}
        {reviewer&&item.state==='submitted'&&<button className={button} disabled={busy} onClick={()=>void change('start_review',{},'Review started.')}>Start review</button>}
        {reviewer&&item.state==='reviewing'&&<label className="block space-y-2 text-sm">Next step for the participant
          <textarea className={control} rows={3} value={notes[item.id]??''} onChange={e=>setNotes({...notes,[item.id]:e.target.value})} maxLength={1200} />
          <button className={button} disabled={busy||(notes[item.id]||'').trim().length<12} onClick={()=>void change('answer',{note:notes[item.id]},'Next step saved for the participant.')}>Send next step</button>
        </label>}
        {!reviewer&&<>
          {item.state==='private'&&<div className="space-y-2">
            <p className="text-sm text-muted-foreground">This sends only the category and summary above to Administrations. Your Flame conversation and reflection are not included.</p>
            <button className={button} disabled={busy} onClick={()=>void change('share',{shareWithAdministrations:true},'Shared with Administrations. No funding or work was approved.')}>Share this summary with Administrations</button>
          </div>}
          {item.state!=='withdrawn'&&<button className={button} disabled={busy} onClick={()=>void change('withdraw',{},'Case closed. It no longer appears in Administrations’ queue.')}>{item.state==='private'?'Close private draft':'Close case and stop sharing'}</button>}
          <details className="space-y-2 border-t border-border pt-3">
            <summary className="min-h-8 cursor-pointer text-sm">Private reflection from participation</summary>
            <label className="block text-sm">What did you do or discover you could do?
              <textarea className={control} rows={3} maxLength={1200} value={notes[item.id]??item.private_reflection??''} onChange={e=>setNotes({...notes,[item.id]:e.target.value})} />
            </label>
            <p className="text-sm text-muted-foreground">Only visible to your account here.</p>
            <button className={button} disabled={busy} onClick={()=>void change('reflect',{reflection:notes[item.id]??item.private_reflection??''},'Private reflection saved.')}>Save reflection</button>
          </details>
        </>}
      </article>
    })}
  </section>
}

export default function SunshinePresencePage() {
  const {user,token,isInitialized} = useAuth()
  const [queue,setQueue] = useState(true)
  const reviewer = user?.role==='admin' && queue
  return <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
    <Link href={reviewer?'/admin/dashboard':'/weave/lifestyles/sunshine'} className="text-sm underline">{reviewer?'Back to Administrations':'Back to Sunshine'}</Link>
    <header className="space-y-2">
      <p className="text-sm text-muted-foreground">Sunshine · Mechanized Wealth</p>
      <h1 className="text-3xl font-semibold">{reviewer?'Support review':'A place to start'}</h1>
      <p className="text-sm text-muted-foreground">{reviewer?'Review only the summary the participant has chosen to share. Return a practical next step.':'Start with a need. Choose what to share. Come back to see the next step.'} This is not a loan, job offer, or repayment agreement.</p>
      {user?.role==='admin'&&<button className={button} onClick={()=>setQueue(!queue)}>{reviewer?'Open my private cases':'Open Administrations queue'}</button>}
    </header>
    {isInitialized&&token&&user&&(['agent','bridger'].includes(user.role||'')||reviewer)&&<SunshineEntryDebtDesk key={'returning-package:'+user.id+':'+reviewer} token={token} admin={reviewer}/>}
    {!isInitialized?<p role="status">Opening Sunshine…</p>:token&&user
      ?<CaseDesk key={'support-cases:'+user.id+':'+reviewer} token={token} reviewer={reviewer} />
      :<Link className="underline" href="/login">Sign in to continue</Link>}
  </main>
}
