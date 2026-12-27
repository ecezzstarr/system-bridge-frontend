import Link from 'next/link'
import { WeaveAppLinks } from '@/components/weave/eco-app-links'
import { WEAVE_LIFESTYLE_CATALOG } from '@/lib/weave-lifestyle-catalog'

export const metadata = { title: 'Lifestyle · WEAVE', description: 'Explore the ways to work and participate in WEAVE.', applicationName:'Lifestyle', manifest:'/lifestyle/manifest.webmanifest', alternates:{canonical:'/lifestyle'} }

export default function PublicLifestylePage() {
  return <main className="min-h-dvh bg-[#061322] px-4 py-6 text-white" data-public-lifestyle-catalog data-weave-machine-surface="lifestyle">
    <div className="mx-auto max-w-5xl">
      <nav className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-amber-100"><Link href="/">← Open WEAVE</Link><Link href="/flame-event">Burning River →</Link></nav>
      <WeaveAppLinks current="lifestyle" className="mt-4"/>
      <header className="py-8">
        <p className="text-xs font-black uppercase tracking-widest text-amber-200">Open WEAVE · Ways to participate</p>
        <h1 className="mt-3 text-4xl font-black">Lifestyle</h1>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">Start with your position in Weave. Lifestyle shows what else you can do, from running a Farm to Family sale to applying for a company appointment or working for a Client.</p>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">Public Carrier is free to open from Lifestyle. Carrier business and Ace operations retain their existing eligibility. Agents and Bridgers pay 11 System Switch once for Agentic-Bridger. Through Carrier, Agents sell their stock and Bridgers host games in Arena for fun. Client access follows Client subscription and eligibility. Employment and departmental work require the relevant approval.</p>
        <div className="mt-5 flex flex-wrap gap-3"><Link href="/carrier" data-lifestyle-public-carrier className="rounded-lg border border-cyan-200/50 px-4 py-3 text-sm font-bold">Open public Carrier · free</Link><Link href="/weave/lifestyles" data-weave-machine-cta className="rounded-lg bg-amber-200 px-4 py-3 text-sm font-black text-slate-950">Open my Lifestyle</Link><Link href="/register" className="rounded-lg border border-white/20 px-4 py-3 text-sm font-bold">Join WEAVE</Link><Link href="/client/login" className="px-4 py-3 text-sm font-bold text-sky-100">Client entrance →</Link></div>
              <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Install Lifestyle (optional)</summary><p className="mt-2">Choose Install app or Add to Home Screen in your browser. One Weave ecosystem installation is enough; existing membership requirements still apply.</p></details>
      </header>
      <section className="grid gap-4 sm:grid-cols-2" aria-label="WEAVE Lifestyles" data-weave-machine-section>
        {Object.values(WEAVE_LIFESTYLE_CATALOG).map(lifestyle=><article data-weave-machine-module key={lifestyle.key} className="rounded-xl border border-amber-200/20 bg-white/[.04] p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200">{lifestyle.roles.join(' · ')}</p>
          <h2 className="mt-2 text-xl font-black">{lifestyle.label}</h2>
          <p className="mt-3 text-sm leading-6 text-slate-300">{lifestyle.summary}</p>
          <Link href={lifestyle.route} className="mt-4 inline-flex min-h-10 items-center text-sm font-bold text-amber-100">Enter through my position →</Link>
        </article>)}
        <article data-weave-machine-module className="rounded-xl border border-amber-200/20 bg-white/[.04] p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-amber-200">Client enterprise employment</p><h2 className="mt-2 text-xl font-black">Legion</h2><p className="mt-3 text-sm leading-6 text-slate-300">A File Folder comes without staff. A Client can recruit both Agents and Bridgers through Legion Quarters. Each person must accept the role and written earnings terms before work begins. While employed, they work exclusively for that Client inside Weave. Their usual departmental work pauses and their account remains intact.</p><Link href="/weave/lifestyles/legion" className="mt-4 inline-flex min-h-10 items-center text-sm font-bold text-amber-100">Open Legion through my position →</Link></article>
      </section>
    </div>
  </main>
}
