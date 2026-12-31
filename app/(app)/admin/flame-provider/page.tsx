'use client'
import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import type {FlameTreasuryState} from '@/lib/flame-treasury'
import type {readFlameProviderRevenue,readFlameProviderActivities} from '@/lib/flame-provider-report'
import {FLAME_USAGE_COST,FLAME_PLANS} from '@/lib/flame-usage-policy'

type Overview={days:number;settlement?:FlameTreasuryState;usage:{completed:string;used_units:string;released_units:string;reserved_units:string}|null;prepaid:{purchases:string;purchased_units:string}|null;inbox:{unread:string}|null;revenue:Awaited<ReturnType<typeof readFlameProviderRevenue>>|null;activities:Awaited<ReturnType<typeof readFlameProviderActivities>>|null}
const style='min-w-0 rounded-lg border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]'
const link='inline-flex min-h-11 items-center text-sm font-semibold text-[#19344e] underline'
const show=(value:string)=>new Intl.NumberFormat('en-NG').format(BigInt(value))
const usd=(cents:string)=>{const n=BigInt(cents);return '$'+new Intl.NumberFormat('en-US').format(n/BigInt(100))+'.'+String(n%BigInt(100)).padStart(2,'0')}
const names:Record<string,string>={native_reply:'Native reply',model_reply:'Advanced reply',workshop_operation:'Workshop operation',creative_image:'Image creation',creative_text:'Writing',other:'Other recorded activity'}
const stations=[
  ['/admin/flame-training','Flame Training and Deployment','Review, evaluate or deactivate the private Workshop pilot. Separate Workshop appointment required.'],
  ['/admin/notification-health','Notification Health','Inspect existing delivery and device diagnostics under their own permission rules.'],
  ['/notifications','My notifications','Open your own Administrations inbox. No other account’s messages appear here.'],
] as const

export default function FlameProviderOverview(){
  const {user,token,isInitialized}=useAuth()
  const [data,setData]=useState<Overview|null>(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const admin=user?.role==='admin'
  useEffect(()=>{
    if(!admin)return
    const controller=new AbortController()
    setData(null);setError('')
    fetch('/api/admin/flame-provider',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',signal:controller.signal})
      .then(async response=>{
        const result=await response.json()
        if(!response.ok)throw Error(result.error||'Provider overview unavailable.')
        if(!controller.signal.aborted)setData(result)
      })
      .catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Provider overview unavailable.')})
    return ()=>controller.abort()
  },[token,admin,revision])
  if(!isInitialized)return <main className="p-5">Opening Flame Provider…</main>
  if(!admin)return <main className="p-5">Administrations access required.</main>
  return <main className="mx-auto max-w-5xl space-y-4 px-4 py-6" data-flame-provider-overview>
    <header className={style}>
      <Link href="/admin/dashboard" className={link}>Return to A Time</Link>
      <p className="text-sm font-semibold text-[#76531d]">A TIME · ADMINISTRATIONS</p>
      <h1 className="text-2xl font-bold sm:text-3xl">Flame Provider</h1>
      <p className="mt-2 text-sm">Administrations makes and operates Flame. This read-only overview reports recorded prepaid usage, allowance purchases, and your inbox without showing anyone’s conversations.</p>
      <button type="button" className="mt-3 min-h-11 rounded-md border border-[#817565] px-3 text-sm font-semibold" onClick={()=>setRevision(n=>n+1)}>Refresh overview</button>
    </header>
    {error?<p className={style} role="alert">{error}</p>:!data?<p role="status" className={style}>Loading provider records…</p>:<section aria-label="Flame provider records" className="grid gap-3 sm:grid-cols-3">
      <article className={style}><h2 className="font-bold">Recorded usage · last {data.days} days</h2>
        {data.usage?<dl className="mt-2 space-y-2 text-sm">
          <div><dt>Completed metered operations</dt><dd className="font-semibold">{show(data.usage.completed)}</dd></div>
          <div><dt>Units used</dt><dd className="font-semibold">{show(data.usage.used_units)}</dd></div>
          <div><dt>Units released back</dt><dd className="font-semibold">{show(data.usage.released_units)}</dd></div>
          <div><dt>Units currently reserved · all dates</dt><dd className="font-semibold">{show(data.usage.reserved_units)}</dd></div>
        </dl>:<p className="mt-2 text-sm">Usage records unavailable.</p>}
        <p className="mt-3 text-xs">Free and exempt work is not shown if it creates no metered movement. Units are allowances, not money.</p>
      </article>
      <article className={style}><h2 className="font-bold">Prepaid Flame subscriptions · last {data.days} days</h2>
        {data.prepaid?<dl className="mt-2 space-y-2 text-sm">
          <div><dt>Recorded allowance purchases</dt><dd className="font-semibold">{show(data.prepaid.purchases)}</dd></div>
          <div><dt>Units purchased</dt><dd className="font-semibold">{show(data.prepaid.purchased_units)}</dd></div>
        </dl>:<p className="mt-2 text-sm">Purchase records unavailable.</p>}
        <p className="mt-3 text-xs">Purchases are not recurring enrolments, active subscribers, external settlements or wallet balances. Administrations is exempt from Flame usage charges.</p>
      </article>
      <article className={style}><h2 className="font-bold">My inbox · all dates</h2>
        <p className="mt-2 text-sm">{data.inbox?show(data.inbox.unread)+' unread in-app notifications':'Inbox count unavailable.'}</p>
        <p className="mt-3 text-xs">Includes all your Administrations notices, not just Flame. It does not certify delivery to a phone.</p>
      </article>
    </section>}
    {data&&<section className={style} aria-label="Flame checkout readiness"><h2 className="font-bold">Flame checkout readiness</h2>
      <p className="mt-2" role="status">{data.settlement==='ready'?'Ready · verified active Administrations account and unique primary settlement wallet.':data.settlement==='configuration_invalid'?'Blocked · the approved settlement destination configuration is invalid.':data.settlement==='identity_unavailable'?'Blocked · the configured settlement identity is not an active Administrations account.':data.settlement==='primary_wallet_unavailable'?'Blocked · the configured settlement identity needs one usable primary wallet.':'Settlement readiness could not be verified.'}</p>
      {data.settlement!=='ready'&&<p className="mt-2 text-sm">Purchases remain blocked before debit. Administrations must verify the intended company settlement account before correcting its configuration. Do not ask users to deposit again.</p>}
    </section>}
    {data&&<section className={style} aria-label="Recorded Flame provider income"><h2 className="text-xl font-bold">Provider income · verified internal settlement</h2>
      <p className="mt-2 text-sm">Only purchases with matching wallet debit and company ledger credit are counted. These are gross internal settlements, not external cash withdrawals or profit.</p>
      {data.revenue?<><div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border p-3"><h3 className="font-bold">Last {data.days} days</h3><p className="text-2xl font-bold">{usd(data.revenue.usd_cents)}</p><p>{data.revenue.amount_trx} TRX · {show(data.revenue.reconciled_purchases)} packs</p><p className="text-xs">{show(data.revenue.unmatched_purchases)} recorded purchases require reconciliation.</p></div><div className="rounded-lg border p-3"><h3 className="font-bold">{data.revenue.month} · UTC+01:00</h3><p className="text-2xl font-bold">{usd(data.revenue.month_usd_cents)}</p><p>{data.revenue.month_trx} TRX · {show(data.revenue.month_purchases)} packs</p><p className="text-xs">{show(data.revenue.month_unmatched)} require reconciliation.</p></div></div>
      <h3 className="mt-4 font-bold">Confirmed plans · last {data.days} days</h3><div className="mt-2 space-y-2">{data.revenue.plans.length?data.revenue.plans.map(p=><div className="flex flex-wrap justify-between gap-2 rounded-md border p-3" key={p.plan}><span>{FLAME_PLANS.find(v=>v.id===p.plan)?.name||'Other'} · {show(p.packs)} packs · {show(p.units)} units</span><span className="font-semibold">{usd(p.usd_cents)} · {p.amount_trx} TRX</span></div>):<p>No reconciled packs in this period.</p>}</div></>:<p role="status" className="mt-2">Settlement evidence unavailable. Do not report this as zero income.</p>}
      <h3 className="mt-5 font-bold">What the units are used for</h3><p className="text-sm">Last {data.days} days, excluding zero-unit work; reservations include all dates.</p>
      {data.activities?<div className="space-y-2 mt-2">{data.activities.map(a=><div key={a.activity} className="rounded-md border p-3"><p className="font-semibold">{names[a.activity]||'Other'} {a.activity in FLAME_USAGE_COST?('· '+FLAME_USAGE_COST[a.activity as keyof typeof FLAME_USAGE_COST]+' units each'):''}</p><p className="text-sm">{show(a.completed)} completed · {show(a.units_used)} used · {show(a.units_released)} returned · {show(a.units_reserved)} reserved</p></div>)}</div>:<p role="status">Activity evidence unavailable.</p>}
      <p className="mt-3 text-xs">Administrations is exempt. Free browsing, task lookup and zero-unit operations do not consume allowances. Usage does not itself create a new payment.</p>
    </section>}
    <nav aria-label="Provider workshops" className="grid gap-3 sm:grid-cols-3">{stations.map(([href,title,detail])=><article className={style} key={href}><Link href={href} className={link}>{title}</Link><p className="text-sm">{detail}</p></article>)}</nav>
  </main>
}
