import Link from 'next/link'
import { WeaveAppLinks } from '@/components/weave/eco-app-links'
import { CarrierWebExplore } from '@/components/carrier/web-explore'
import { ArrowUpRight, Clapperboard, Compass, Globe, Boxes } from 'lucide-react'
export default function CarrierHome(){
 return <main data-carrier-public-app data-weave-machine-surface="carrier" className="min-h-screen bg-[#f4f5f7] text-slate-900">
  <header className="border-b border-slate-300 bg-white px-4 py-4"><div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
   <Link href="/carrier" className="flex items-center gap-3 font-black text-xl"><img src="/icon.svg?v=4" alt="" className="size-10 rounded-lg"/><span>Carrier <small className="block text-xs font-medium text-slate-600">A Weave app</small></span></Link>
   <WeaveAppLinks current="carrier"/>
  </div></header>
  <div className="mx-auto max-w-4xl space-y-5 px-4 py-7">
   <section data-weave-machine-section className="rounded-2xl border border-slate-300 bg-[linear-gradient(125deg,#fff,#dbe5ef)] p-6 shadow-sm sm:p-8">
    <p className="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-700"><Globe className="size-4"/> Free public web</p>
    <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Carrier</h1>
    <p className="mt-3 max-w-xl text-base leading-relaxed">A place to watch, explore and interact in your ordinary time. Open Carrier without purchasing an account, a File Folder or Flame usage.</p>
    <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Install Carrier as its own app</summary><p className="mt-2">Open this page in your browser and choose Install app or Add to Home Screen. Carrier has its own launcher identity. You can open Weave, System Switch and Lifestyle from Carrier without installing another app.</p></details>
   </section>
   <div className="grid gap-3 sm:grid-cols-2">
    <Link href="/carrier/movies" data-weave-machine-module className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm"><Clapperboard className="size-6"/><h2 className="mt-3 text-xl font-bold">Movie Center</h2><p className="mt-1 text-sm text-slate-600">Comedy, clips, creative edits and conversations.</p><span className="mt-4 inline-flex items-center gap-2 font-semibold">Watch free <ArrowUpRight className="size-4"/></span></Link>
    <Link href="/system-store" data-weave-machine-module className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm"><Boxes className="size-6"/><h2 className="mt-3 text-xl font-bold">Apps &amp; systems</h2><p className="mt-1 text-sm text-slate-600">Discover official Weave apps and Client systems.</p><span className="mt-4 inline-flex items-center gap-2 font-semibold">Explore the ecosystem <ArrowUpRight className="size-4"/></span></Link>
   </div>
   <CarrierWebExplore/>
   <section data-weave-machine-section className="rounded-2xl border border-slate-300 bg-white p-5"><h2 className="flex items-center gap-2 text-xl font-bold"><Compass className="size-5"/> Beyond Carrier</h2><p className="mt-2 text-sm text-slate-600">Navigate the whole Weave ecosystem from here. No second app download is necessary. Existing participation rules and permissions still apply.</p><div className="mt-4 flex flex-wrap gap-3"><a href="/" className="rounded-xl border border-slate-400 px-4 py-3 font-semibold">Open Weave</a><a href="/system-switch/app" className="rounded-xl border border-slate-400 px-4 py-3 font-semibold">Open System Switch</a><a href="/file-folder" data-weave-machine-cta className="rounded-xl border border-slate-400 px-4 py-3 font-semibold">Buy a File Folder</a></div></section>
  </div>
 </main>
}
