'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {ArrowUpRight,Globe2,RefreshCw,Users} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'

type Runtime={state:'not_started'|'private_draft'|'published';publicPath:string|null;membersOpen:boolean;memberCount:number;unpublishedChanges:boolean}
const states={not_started:'Not started',private_draft:'Private draft',published:'Published'}
export default function WebsiteOperatingInstrument({fileNumber,showHardware=false}:{fileNumber:string;showHardware?:boolean}){
 const [runtime,setRuntime]=useState<Runtime|null>(null),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0)
 useEffect(()=>{
  const controller=new AbortController()
  let mounted=true
  const timeout=window.setTimeout(()=>{controller.abort();if(mounted){setRuntime(null);setLoading(false)}},12000)
  setLoading(true);setRuntime(null)
  const token=getClientToken()
  if(!token){window.clearTimeout(timeout);setLoading(false);return()=>{mounted=false;controller.abort()}}
  fetch('/api/client/website-studio?view=operating',{cache:'no-store',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+token}})
   .then(async r=>{const d=await r.json();if(!r.ok||d.success!==true||!Object.hasOwn(states,d.operating?.state))throw Error('Unavailable');return d.operating as Runtime})
   .then(r=>{if(!controller.signal.aborted)setRuntime(r)})
   .catch(()=>{if(!controller.signal.aborted)setRuntime(null)})
   .finally(()=>{window.clearTimeout(timeout);if(mounted&&!controller.signal.aborted)setLoading(false)})
  return()=>{mounted=false;window.clearTimeout(timeout);controller.abort()}
 },[fileNumber,attempt])
 const publicPath=runtime?.state==='published'&&runtime.publicPath&&/^\/web\/[a-z0-9-]{1,64}$/.test(runtime.publicPath)?runtime.publicPath:null
 return <section data-website-operating-instrument className="min-w-0 rounded-xl border border-[#91a5a0] bg-[#f5f7f1] p-3 text-[#183737] shadow-[inset_0_1px_2px_white,0_3px_0_#9ca9a5]" aria-label="Website hosting instrument">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-base font-bold"><Globe2 size={18}/> Website & member hosting</h3><button type="button" disabled={loading} aria-label="Refresh hosting status" onClick={()=>setAttempt(n=>n+1)} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#91a5a0] bg-white disabled:opacity-50"><RefreshCw size={17}/></button></div>
  {showHardware&&<div className="ff-hosting-photo-frame"><img src="/weave/file-folder/assets/website-hosting-instrument.webp" width={560} height={560} alt="" loading="lazy" decoding="async"/><div><strong>Website hosting instrument</strong><p>Private design → reviewed publication → independent member access.</p></div></div>}
  <div aria-live="polite" className="mt-2 grid grid-cols-2 gap-2 text-sm">
   <div className="rounded-lg border border-[#b5c5bc] bg-white p-3"><div className="text-xs text-[#415c58]">Website</div><strong>{loading?'Checking…':runtime?states[runtime.state]:'Not verified'}</strong></div>
   <div className="rounded-lg border border-[#b5c5bc] bg-white p-3"><div className="flex items-center gap-1 text-xs text-[#415c58]"><Users size={14}/> Member portal</div><strong>{loading?'Checking…':runtime?runtime.membersOpen?'Open':'Closed':'Not verified'}</strong>{runtime&&<p className="text-xs">{runtime.memberCount} registered</p>}</div>
  </div>
  {runtime?.unpublishedChanges&&runtime.state==='published'&&<p className="mt-2 text-xs text-amber-900">Saved private edits are not yet published.</p>}
  <div className="mt-3 flex flex-wrap gap-2">
   <Link href="/client/website-studio" className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-[#17484a] px-3 py-2 text-sm font-semibold !text-white">{runtime?.state==='not_started'?'Create website':'Operate Website Studio'} <ArrowUpRight size={15}/></Link>
   {publicPath&&<Link href={publicPath} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#668982] bg-white px-3 py-2 text-sm font-semibold !text-[#183737]">Open public site <ArrowUpRight size={15}/></Link>}
  </div>
  <p className="mt-2 text-xs text-[#415c58]">One site per File Folder. Published status reflects the saved record, not a network uptime check. Custom domain and merchant payments are separate.</p>
 </section>
}
