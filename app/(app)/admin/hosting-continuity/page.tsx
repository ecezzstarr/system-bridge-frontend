'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useAuth } from '@/lib/auth-provider'
import {
  CONTINUITY_HOST, LIVE_FILE_FOLDER_PREVIEW, MAIN_ORIGIN, PUBLIC_FALLBACK, PUBLIC_FILE_FOLDERS,
  type HostingContinuityEvidence,
} from '@/lib/weave-hosting-continuity'

const modes = {
  live: ['Full app ready', 'The laptop serves both main-domain pages. The independent public site also responds.'],
  public_only: ['Public fallback verified', 'Both main-domain pages redirected to the public site. The full app did not pass its readiness check.'],
  partial: ['Partial availability', 'Some services responded. Read the individual checks before reporting the full app or the fallback as working.'],
  unverified: ['Availability not verified', 'This check could not confirm that the app or public fallback is ready. Test from a separate connection.'],
} as const

const pageStates = {
  live: 'Page responded',
  fallback: 'Verified public redirect',
  unavailable: 'Not reachable on this check',
  unexpected: 'Unexpected response',
} as const

const appStates = {
  ready: 'Ready',
  blocked: 'App reports a readiness problem',
  unavailable: 'Readiness not reachable',
  unexpected: 'Unexpected readiness response',
} as const

const checks = [['database', 'Database'], ['accounts', 'Accounts'], ['media', 'Media'], ['fileFolders', 'File Folder entrances']] as const
const steps = [
  'Check the homepage and File Folder preview from a clean browser on mobile data. Use the bookmarked independent page if the main site does not redirect.',
  'At the laptop, check power and internet, then sign into Windows. The existing recovery tasks start the database, app, and Cloudflare connector.',
  'Run the live checks again. Close the incident only after the database, accounts, media, and File Folder entrance checks pass, and the public sign-in page opens from another connection.',
  'If those checks fail, keep the public fallback available and hand the timestamped report to the laptop operator. Use Release Workshop only for a verified app release or rollback.',
]

function windowTime(checkedAt: string) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Africa/Lagos',
  }).format(new Date(checkedAt)) + ' UTC+01:00'
}

function httpLabel(status: number | null) {
  return status === null ? 'No HTTP response' : 'HTTP ' + status
}

function reportRows(report: HostingContinuityEvidence) {
  return [
    { label: 'Company app readiness', result: appStates[report.live.state], status: report.live.status },
    { label: 'Main-domain homepage', result: pageStates[report.home.state], status: report.home.status },
    { label: 'Main-domain File Folder preview', result: pageStates[report.fileFolders.state], status: report.fileFolders.status },
    { label: 'Independent public site', result: pageStates[report.independent.state], status: report.independent.status },
  ]
}

function downloadText(lines: string[], fileName: string) {
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadRecoveryChecklist() {
  downloadText([
    'WEAVE OF PRESENCE LTD | A TIME | WINDOWS RECOVERY CHECKLIST', '',
    'Production host: ' + CONTINUITY_HOST,
    'Independent public site: ' + PUBLIC_FALLBACK,
    'Public File Folder information: ' + PUBLIC_FILE_FOLDERS,
    'Post-recovery sign-in page: ' + MAIN_ORIGIN + '/login', '',
    ...steps.map((step, index) => (index + 1) + '. ' + step),
  ], 'weave-windows-recovery-checklist.txt')
}

function downloadReport(report: HostingContinuityEvidence) {
  const lines = [
    'WEAVE OF PRESENCE LTD | A TIME | HOSTING CONTINUITY', '',
    'Observation: ' + windowTime(report.checkedAt),
    'Host: ' + CONTINUITY_HOST,
    'Overall: ' + modes[report.mode][0],
    ...(report.live.sha ? ['Verified app release: ' + report.live.sha] : []),
    '',
    ...reportRows(report).map(row => row.label + ': ' + row.result + ' (' + httpLabel(row.status) + ')'),
    ...checks.map(([key, label]) => label + ': ' + checkLabel(report.live.checks[key])),
    '', 'Independent public page: ' + PUBLIC_FALLBACK,
    'Public File Folder information: ' + PUBLIC_FILE_FOLDERS,
    'Read-only observations. No traffic, data, or laptop settings changed.',
  ]
  downloadText(lines, 'weave-continuity-' + report.checkedAt.slice(0, 10) + '.txt')
}

function checkLabel(value: boolean | null) {
  return value === true ? 'Passed' : value === false ? 'Blocked' : 'Not reported'
}

const panel = 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7'
const linkStyle = 'inline-flex min-h-11 items-center underline decoration-stone-400 underline-offset-4 hover:decoration-amber-700'
const action = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700'
const outside = { target: '_blank', rel: 'noreferrer' } as const

export default function HostingContinuityWorkshop() {
  const { user, token, isInitialized } = useAuth()
  const [report, setReport] = useState<HostingContinuityEvidence | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drill, setDrill] = useState(false)

  async function check() {
    if (busy) return
    setBusy(true)
    setError('')
    setReport(null)
    try {
      const response = await fetch('/api/admin/hosting-continuity', {
        cache: 'no-store',
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        signal: AbortSignal.timeout(12000),
      })
      if (response.status === 401 || response.status === 403) {
        setError('Sign into an Administrations account again to run this check.')
        return
      }
      if (!response.ok) throw new Error('Check failed')
      setReport(await response.json())
    } catch {
      setError('The workshop could not complete the check. This does not prove an outage. Try the independent public link.')
    } finally {
      setBusy(false)
    }
  }

  if (!isInitialized) return <main className="p-6">Opening Hosting Continuity…</main>
  if (user?.role !== 'admin') return <main className="p-6">Administrations required.</main>

  return (
    <main className="min-h-dvh bg-stone-100 px-4 py-7 text-stone-950 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-5">
        <nav aria-label="Infrastructure workshops" className="flex flex-wrap items-center gap-x-5 text-sm">
          <Link href="/admin/sovereign-server" className={linkStyle}>Server Formation</Link>
          <Link href="/admin/release-workshop" className={linkStyle}>Release Workshop</Link>
        </nav>
        <header className="rounded-2xl bg-[#18272b] px-5 py-7 text-stone-50 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-200">A Time · Administrations</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Hosting Continuity Workshop</h1>
          <p className="mt-3 max-w-2xl text-stone-200">
            Weave’s only production machine is its Windows laptop. Cloudflare Pages keeps public information available, not the company app.
          </p>
        </header>

        <section className={panel} aria-labelledby="live-check-title">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="live-check-title" className="text-xl font-bold">Live connection check</h2>
              <p className="mt-1 text-sm text-stone-600">Separate proof for the laptop, both public routes, and the independent page.</p>
            </div>
            <button type="button" onClick={() => void check()} disabled={busy}
              className={action + ' bg-[#18272b] text-white disabled:opacity-60'}>
              {busy ? 'Checking…' : 'Run live checks'}
            </button>
          </div>
          {!report && !error && <p className="mt-4 text-sm text-stone-600" role="status">
            {busy ? 'Checking four public endpoints without sending sign-in details.' : 'Not checked in this session.'}
          </p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{error}</p>}
          {report && <>
            <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-4" role="status">
              <p className="font-bold">{modes[report.mode][0]}</p>
              <p className="mt-1 text-sm text-stone-700">{modes[report.mode][1]}</p>
              <p className="mt-2 text-xs text-stone-600">{windowTime(report.checkedAt)} · Read-only check</p>
            </div>
            <dl className="mt-4 divide-y divide-stone-200">
              {reportRows(report).map(row => (
                <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[1fr_1fr_auto] sm:gap-3">
                  <dt className="font-medium">{row.label}</dt>
                  <dd className="text-sm text-stone-700">{row.result}</dd>
                  <dd className="font-mono text-xs text-stone-600">{httpLabel(row.status)}</dd>
                </div>
              ))}
            </dl>
            <dl className="mt-2 grid gap-2 sm:grid-cols-3">
              {checks.map(([key, label]) => (
                <div key={key} className="rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <dt className="font-semibold">{label}</dt>
                  <dd>{checkLabel(report.live.checks[key])}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              {report.live.sha && <p className="min-w-0 text-sm">Verified release: <code>{report.live.sha.slice(0, 12)}</code></p>}
              <button type="button" onClick={() => downloadReport(report)}
                className={action + ' border border-stone-300 bg-white text-sm'}>
                Download check report
              </button>
            </div>
          </>}
        </section>

        <section className={panel} aria-labelledby="visitor-title">
          <h2 id="visitor-title" className="text-xl font-bold">What visitors can use</h2>
          <p className="mt-2 text-sm text-stone-700">
            On an outage, only clean public visits to the homepage and exact File Folder preview can redirect. Visits with sign-in cookies or tracking parameters may not redirect. Share the direct public link when the laptop is unavailable.
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 text-sm font-medium">
            <a href={MAIN_ORIGIN + '/'} className={linkStyle} {...outside}>Main homepage</a>
            <a href={LIVE_FILE_FOLDER_PREVIEW} className={linkStyle} {...outside}>Main File Folder preview</a>
            <a href={PUBLIC_FALLBACK} className={linkStyle} {...outside}>Independent public site</a>
            <a href={PUBLIC_FILE_FOLDERS} className={linkStyle} {...outside}>Public File Folder link to share</a>
          </div>
          <p className="mt-2 text-sm font-semibold text-stone-800">Sign-in, private File Folders, live orders, payments, and workshops still require the laptop.</p>
        </section>

        <section className={panel} aria-labelledby="recovery-title">
          <h2 id="recovery-title" className="text-xl font-bold">Operator recovery checklist</h2>
          <p className="mt-2 text-sm text-stone-700">This Workshop also needs the laptop. Bookmark the independent page and save the checklist before an outage.</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">{steps.map(step => <li key={step}>{step}</li>)}</ol>
          <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={downloadRecoveryChecklist} className={action + ' border border-stone-300 bg-white text-sm'}>
            Download recovery checklist
          </button>
          <button type="button" aria-expanded={drill} aria-controls="laptop-drill"
            onClick={() => setDrill(value => !value)} className={action + ' border border-stone-300 bg-white text-sm'}>
            {drill ? 'Close laptop-off rehearsal' : 'Rehearse a laptop outage'}
          </button>
          </div>
          <div id="laptop-drill" hidden={!drill} className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-bold">Simulation only. No laptop or traffic changes.</p>
            <p className="mt-1">A visitor can read File Folder information or find the company contact. A staff member must wait for Windows sign-in and a passing health check before resuming live work.</p>
          </div>
        </section>
      </div>
    </main>
  )
}
