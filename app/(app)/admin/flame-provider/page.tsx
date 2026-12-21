'use client'
import Link from 'next/link'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'

type Overview={days:number;usage:{completed:string;used_units:string;released_units:string;reserved_units:string}|null;prepaid:{purchases:string;purchased_units:string}|null;inbox:{unread:string}|null}
const style='min-w-0 rounded-lg border border-[#b69a65] bg-[#fffdf6] p-4 text-[#142439]'
const link='inline-flex min-h-11 items-center text-sm font-semibold text-[#19344e] underline'
const show=(value:string)=>new Intl.NumberFormat('en-NG').format(BigInt(value))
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
    <nav aria-label="Provider workshops" className="grid gap-3 sm:grid-cols-3">{stations.map(([href,title,detail])=><article className={style} key={href}><Link href={href} className={link}>{title}</Link><p className="text-sm">{detail}</p></article>)}</nav>
  </main>
}
