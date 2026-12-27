'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import {useEffect,useRef,useState} from 'react'
import {ArrowRight,FolderOpen,Globe2,ShieldCheck} from 'lucide-react'
import FileFolderPurchase from '@/components/bridge/file-folder-purchase'
import {normalizeWeaveTopic} from '@/lib/weave-architecture'
import {fileFolderReferralHref,fileFolderReferralPreviewHref} from '@/lib/file-folder-referral'

const BridgeRadianceWorld=dynamic(()=>import('@/components/bridge/bridge-radiance-world'),{ssr:false})
type Crossing={topic:string;flame_name?:string|null;provider_key?:string|null;provider_name?:string|null;crossing_state?:string|null}

/** A prospect can choose the actual service before making any payment. Legacy
 * negotiated purchases can still be recovered from their original session. */
export default function ChatGptBridgeArrival({code,crossing}:{code:string;crossing:Crossing}){
 const [instruments,setInstruments]=useState(false),[negotiated,setNegotiated]=useState(false)
 const purchaseRef=useRef<HTMLElement|null>(null)
 useEffect(()=>{try{if(new URLSearchParams(window.location.search).get('negotiated')==='1'||window.sessionStorage.getItem('weave:bridge-purchase:'+code))setNegotiated(true)}catch{}},[code])
 return <main className="mx-auto min-h-dvh max-w-5xl px-4 py-6 text-[#183438] sm:px-8 sm:py-10" data-chatgpt-referral-arrival>
  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#9aafa6] pb-4">
   <Link href="/" className="flex items-center gap-3 font-semibold"><img src="/icon.svg?v=4" alt="" width={42} height={42}/>Weave of Presence Ltd</Link>
   <Link href="/company-overview" className="text-sm font-semibold underline">About Weave</Link>
  </header>
  <section ref={purchaseRef} className="mt-5 rounded-2xl border border-[#9cabaa] bg-[linear-gradient(135deg,#fdfdf8,#e4ebe4)] p-5 shadow-[inset_0_2px_2px_white,0_4px_0_#9aa69b] sm:p-8">
   <p className="text-xs font-bold uppercase tracking-widest text-[#305d5c]">Bridge of Radiance</p>
   <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Give your business a place to operate.</h1>
   <p className="mt-3 max-w-xl text-sm leading-6 sm:text-base">Choose a File Folder to develop your website, products and operating systems. Your private business and its public customer entrance are separate.</p>
   <div className="mt-5 flex flex-wrap gap-3">
    <Link href={fileFolderReferralHref(code,'standard')} data-referral-checkout className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#143e45] px-4 py-3 font-semibold !text-white"><FolderOpen size={20}/>Buy a File Folder <ArrowRight size={17}/></Link>
    <Link href={fileFolderReferralPreviewHref(code)} className="inline-flex min-h-12 items-center rounded-xl border border-[#78948e] bg-white px-4 py-3 font-semibold">Explore File Folders</Link>
   </div>
   <p className="mt-4 flex items-start gap-2 text-xs leading-5"><ShieldCheck size={17} className="shrink-0"/>Your referral stays attached to the checkout. Administrations verifies the original payment hash and issues the File Number before registration. Do not send a second payment if a connection is interrupted.</p>
  </section>
  <nav className="mt-5 flex flex-wrap gap-3" aria-label="Other ways to continue">
   <Link href="/company-overview" className="min-h-11 rounded-lg border border-[#91a49b] bg-white px-3 py-2 text-sm font-semibold">Company services</Link>
   <button type="button" className="min-h-11 rounded-lg border border-[#91a49b] bg-white px-3 py-2 text-sm font-semibold" onClick={()=>setNegotiated(v=>!v)}>{negotiated?'Hide negotiated crossing':'Negotiated Pro or existing crossing'}</button>
   <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#91a49b] bg-white px-3 py-2 text-sm font-semibold" onClick={()=>setInstruments(v=>!v)}><Globe2 size={17}/>{instruments?'Hide Bridge instrument':'Explore the Bridge instrument'}</button>
  </nav>
  {instruments&&<div className="mt-4"><BridgeRadianceWorld initialMovement={null} flameName={crossing.flame_name||null} topic={normalizeWeaveTopic(crossing.topic)} onCrossingRequest={()=>purchaseRef.current?.scrollIntoView({behavior:'smooth',block:'start'})}/></div>}
  {negotiated&&<div className="mt-5"><FileFolderPurchase bridgeCode={code} providerKey={crossing.provider_key||undefined} providerName={crossing.provider_name||undefined} flameName={crossing.flame_name||undefined}/></div>}
 </main>
}
