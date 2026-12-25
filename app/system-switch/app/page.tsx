import Link from 'next/link'
import { ArrowRight, Boxes } from 'lucide-react'
export default function SystemSwitchApp(){
 return <main className="min-h-screen bg-[#04101f] px-5 py-8 text-white" data-system-switch-app-entrance><div className="mx-auto max-w-3xl">
  <nav className="flex flex-wrap items-center justify-between gap-4 text-sm"><a href="/">Weave</a><a href="/carrier">Carrier</a><Link href="/system-store">Apps &amp; systems</Link></nav>
  <section className="mt-7 rounded-2xl border border-amber-200/20 bg-[#101d2d] p-6 sm:p-10"><img src="/icon.svg?v=4" alt="Weave" className="size-16 rounded-xl"/>
   <p className="mt-5 text-sm font-semibold text-amber-200">A Weave of Presence app</p><h1 className="mt-2 text-4xl font-black">System Switch</h1>
   <p className="mt-4 text-slate-200">Bridge of Radiance. Enter the shared world of Weave systems through your existing participation and account permissions.</p>
   <Link href="/system-switch" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-amber-100 px-5 font-bold text-slate-900">Enter System Switch <ArrowRight className="size-5"/></Link>
   <p className="mt-4 text-sm text-slate-300">Free to install. Membership, private File Folders and paid services retain their established access rules.</p>
   <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Install System Switch</summary><p className="mt-2">Choose Install app or Add to Home Screen from your browser menu on this page. System Switch has its own app identity.</p></details>
  </section>
  <Link href="/system-store" className="mt-5 inline-flex min-h-11 items-center gap-3 text-sm text-amber-100"><Boxes className="size-5"/>Discover the Weave ecosystem</Link>
 </div></main>
}
