'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {recoverySnapshot,type RecoverySnapshot} from '@/lib/recovery-cockpit-view'

const panel='min-w-0 space-y-3 rounded-lg border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439] sm:p-5'
const link='inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-[#19344e] underline'
const statusText={passed:'Passed this check',failed:'Needs attention',unavailable:'Unavailable',unknown:'Not verified'}
const statusStyle={passed:'bg-[#e8f4eb] text-[#184835]',failed:'bg-[#faebe6] text-[#842d1c]',unavailable:'bg-[#fff0cf] text-[#6a430c]',unknown:'bg-[#fff0cf] text-[#6a430c]'}

export default function RecoveryCockpitPage(){
  const {user,token,isInitialized}=useAuth()
  const allowed=user?.role==='admin'
  const [snapshot,setSnapshot]=useState<RecoverySnapshot|null>(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!allowed)return
    const controller=new AbortController()
    setSnapshot(null)
    setError('')
    fetch('/api/admin/recovery-cockpit',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw Error('The cockpit could not confirm a diagnostic snapshot.')
        const parsed=recoverySnapshot(await response.json())
        if(!parsed)throw Error('The diagnostic response was incomplete or unavailable.')
        if(!controller.signal.aborted)setSnapshot(parsed)
      })
      .catch(()=>{if(!controller.signal.aborted)setError('No checks verified. Try again or ask the authorized laptop operator to inspect the host.')})
    return ()=>controller.abort()
  },[token,allowed,revision])
  if(!isInitialized)return <main className="p-5">Opening Recovery Cockpit…</main>
  if(!allowed)return <main className="space-y-2 p-5">
    <p>Administrations access required.</p>
    <p className="text-sm">If your account cannot be verified during an outage, ask the authorized Windows host operator to follow the offline recovery runbook. No private checks are shown without verification.</p>
  </main>

  const failed=snapshot?.checks.some(check=>check.status==='failed')
  const unverified=snapshot?.checks.some(check=>check.status==='unknown'||check.status==='unavailable')
  const app=snapshot?.checks.find(check=>check.id==='app')
  const db=snapshot?.checks.find(check=>check.id==='database')
  return <main className="mx-auto max-w-5xl space-y-4 px-3 py-6 sm:px-5" data-recovery-cockpit>
    <Link href="/admin/dashboard" className={link+' bg-[#fffdf6]'}>Return to A Time</Link>
    <header className="rounded-xl border border-[#b69a65] bg-[#ede4d1] bg-[repeating-linear-gradient(135deg,transparent,transparent_5px,#b69a6533_5px,#b69a6533_6px)] p-2">
      <div className={panel}>
        <p className="text-sm font-semibold tracking-wide text-[#76531d]">A TIME · ADMINISTRATIONS</p>
        <h1 className="text-2xl font-bold sm:text-3xl">Server &amp; Database Recovery</h1>
        <p className="text-sm">Check the application, database and the records Flame needs. This cockpit cannot run commands, edit the database, approve a release or start a repair.</p>
        <button type="button" className="min-h-11 rounded-md bg-[#19344e] px-4 text-sm font-semibold text-white" onClick={()=>setRevision(n=>n+1)}>Refresh checks</button>
      </div>
    </header>
    {error?<p role="alert" className={panel}>{error}</p>:!snapshot?<p role="status" className={panel}>Checking application and database compatibility…</p>:<section className={panel} aria-labelledby="recovery-results">
      <h2 id="recovery-results" className="text-lg font-bold">Diagnostic snapshot</h2>
      <p role="status" className="text-sm">{failed?'At least one check needs attention. Do not proceed on this snapshot.':unverified?'Some checks are not verified. Do not treat this snapshot as clearance.':'All listed checks passed at this snapshot. This is not a release approval or a full health check.'}</p>
      <p className="text-xs">Checked: <time dateTime={snapshot.observedAt}>{new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'}).format(new Date(snapshot.observedAt))} UTC+01:00</time> · Active release: {snapshot.activeRelease?<code className="break-all">{snapshot.activeRelease}</code>:'Not verified'}</p>
      {app?.status==='passed'&&db?.status!=='passed'&&<p className="text-sm">The application answered but its database was not verified. The two checks are independent.</p>}
      <div className="grid gap-2 sm:grid-cols-2">{snapshot.checks.map(check=><article key={check.id} className="min-w-0 rounded-md border border-[#b69a65] p-3">
        <h3 className="font-semibold">{check.label}</h3>
        <p className={'mt-1 inline-block rounded px-2 py-1 text-xs font-semibold '+statusStyle[check.status]}>{statusText[check.status]}</p>
        <p className="mt-2 break-words text-sm">{check.detail}</p>
      </article>)}</div>
    </section>}
    <section className={panel} aria-labelledby="offline-diagnostic">
      <h2 id="offline-diagnostic" className="text-lg font-bold">When the cockpit won’t open</h2>
      <p className="text-sm">Keep the operator runbook available on the Windows laptop. The authorized host operator can run the packaged read-only diagnostic from a retained, verified Windows release:</p>
      <p><code className="break-all rounded bg-[#ede4d1] px-2 py-1 text-sm">{'.\\node.exe .\\recovery-status.cjs'}</code></p>
      <p className="text-sm">It compares local and public release identifiers and reports database, account and media check flags. Missing results stay unverified. It does not restart services, run a migration or promote a package. A Time does not run this command.</p>
      <a href="https://github.com/ecezzstarr/system-bridge-frontend/blob/main/docs/a-time-database-server-recovery.md" className={link}>Operator recovery runbook</a>
    </section>
    <section className={panel} aria-labelledby="recovery-next">
      <h2 id="recovery-next" className="text-lg font-bold">Safe next steps</h2>
      <ol className="list-decimal space-y-3 pl-5 text-sm">
        <li><strong>Application or host not verified:</strong> Ask the authorized laptop operator to inspect the Windows host and the local app. A working public fallback is not proof that private workspaces, payments or the database are available. <Link href="/admin/hosting-continuity" className={link}>Hosting Continuity Workshop</Link></li>
        <li><strong>Database reachable but a compatibility check fails:</strong> Stop the cutover. Record the affected check and exact candidate SHA. In disposable staging, have the database owner restore a verified backup, apply the versioned migration, and rehearse using the normal restricted app role. Do not grant extra privileges or try an unreviewed change on production. <Link href="/admin/infrastructure" className={link}>Infrastructure Workshop</Link></li>
        <li><strong>Only after rehearsal passes:</strong> In Release Workshop, <strong>Approve verified package</strong> for the exact checked commit, then <strong>Confirm laptop is ready</strong> once the authorized operator has verified backups and rollback readiness. After an approved cutover, use <strong>Verify the live release</strong> and refresh these checks. If the active release or required checks do not match, halt further promotion and follow the approved rollback process. <Link href="/admin/release-workshop" className={link}>Release Workshop</Link></li>
      </ol>
    </section>
  </main>
}
