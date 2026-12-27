import Link from 'next/link'
import { ArrowRight, Building2, Globe2, Landmark, Store } from 'lucide-react'
import {
  ensureClientBusinessStoreSchema,
  getBusinessDb,
  normalizeStoreEnvironmentConfig,
} from '@/lib/client-business-store'

import {listPublishedWebsiteDirectory} from '@/lib/file-folder-website-store'

export const dynamic='force-dynamic'

export default async function PublicClientMarket({searchParams}:{searchParams:Promise<{q?:string}>}){
  const query=await searchParams
  const q=typeof query?.q==="string"?query.q.trim().slice(0,100):""
  const matching=(...fields:unknown[])=>!q||fields.some(value=>String(value||"").toLowerCase().includes(q.toLowerCase()))
  const sql=getBusinessDb()
  await ensureClientBusinessStoreSchema(sql)

  const stores=await sql`
    SELECT
      s.public_slug,s.name,s.description,s.environment_config,s.public_opened_at,
      (SELECT COUNT(*)::int FROM client_store_items i WHERE i.store_id=s.id AND i.enabled=true) AS offer_count,
      EXISTS(
        SELECT 1 FROM client_built_systems b
        WHERE b.client_id=s.client_id
          AND b.file_number=s.file_number
          AND b.system_type='commerce_storefront'
          AND b.status='active'
      ) AS has_storefront,
      EXISTS(
        SELECT 1 FROM client_built_systems b
        WHERE b.client_id=s.client_id
          AND b.file_number=s.file_number
          AND b.system_type='marketplace_network'
          AND b.status='active'
      ) AS has_market_hall
    FROM client_business_stores s
    WHERE s.enabled=true
      AND s.formation_status='selling' AND s.world_host_customer_market=true
    ORDER BY s.public_opened_at DESC NULLS LAST,s.created_at DESC
    LIMIT 120
  `

  const hosted=await listPublishedWebsiteDirectory(sql).catch(()=>null)
  const visibleStores=stores.filter((store:any)=>{const c=normalizeStoreEnvironmentConfig(store.environment_config);return matching(c.platformName,store.name,store.description,c.marketSection)})
  const visibleSites=hosted?.filter(site=>matching(site.name,site.headline,site.theme))||[]
  return <main className="min-h-screen overflow-hidden bg-[#f5f4ef] text-[#15343b]" data-public-market-world data-public-hosted-directory data-weave-machine-surface="public-market">
    <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-8">
      <div className="rounded-2xl border border-[#aaab9f] bg-[linear-gradient(120deg,#fffffff2,#e4e8e0d9),url('/weave/materials/machined-aluminum.webp')] p-5 sm:p-8 shadow-lg">
        <div className="flex items-center gap-3"><img src="/weave-app-icons/presence-20261222-192.png" alt="Weave" width={42} height={42}/><p className="text-xs font-bold tracking-widest text-[#174b51]">WEAVE · PUBLIC HOSTED SYSTEMS</p></div>
        <h2 className="mt-4 text-3xl font-bold">Discover Client enterprises</h2><p className="mt-2 text-sm">Find a business or a published website. Private Client workspaces and financial records are not included.</p>
        <form method="get" className="mt-4 flex flex-wrap gap-2" aria-label="Search public businesses"><input name="q" aria-label="Search published businesses and systems" defaultValue={q} maxLength={100} placeholder="Find a business or system" className="min-h-12 min-w-0 flex-1 rounded-lg border border-[#91a39d] bg-white p-3 text-[#17383f]"/><button type="submit" data-weave-machine-cta className="min-h-12 rounded-lg bg-[#153c44] px-5 font-semibold text-white">Search</button>{q&&<Link href="/market" className="inline-flex min-h-12 items-center px-2 text-sm underline">Clear</Link>}</form>
        <div className="mt-4 flex flex-wrap gap-3"><a href="#hosted-sites" className="font-semibold underline">Hosted websites</a><a href="#customer-doors" className="font-semibold underline">Customer Doors</a><Link href="/system-store" className="font-semibold underline">Published apps and systems</Link></div>
      </div>
    </section>
    <section data-weave-machine-section id="hosted-sites" className="mx-auto max-w-7xl p-4 sm:px-8 sm:py-6">
      <h2 className="text-2xl font-bold">Client-hosted websites</h2>
      <p className="mt-1 text-sm text-[#40585a]">Independently branded websites from the published catalogue only.</p>
      {hosted===null?<p role="status" className="mt-4 rounded-lg border border-[#abae9e] bg-white p-4">Website catalogue temporarily unavailable. You can still browse open Customer Doors.</p>:visibleSites.length===0?<p className="mt-4 rounded-lg border border-[#abae9e] bg-white p-4">{q?'No matching published websites.':'No Client websites are currently listed.'}</p>:<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visibleSites.map(site=><Link data-weave-machine-module key={site.slug} href={'/web/'+site.slug} className="rounded-xl border border-[#a4aaa2] bg-white p-4 shadow-sm hover:border-[#174b51]"><Globe2 className="text-[#28616a]"/><p className="mt-3 text-xs font-semibold uppercase tracking-wide">{site.theme}{site.membersEnabled?' · Members':''}</p><h3 className="mt-1 text-xl font-bold">{site.name}</h3><p className="mt-2 line-clamp-2 text-sm text-[#40585a]">{site.headline}</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold">Visit website <ArrowRight className="size-4"/></span></Link>)}</div>}
    </section>
    <section className="relative border-y border-[#b5b6a9] bg-[#e4e8df] px-5 py-7 md:px-8">
      <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] [background-size:54px_54px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"/>
      <div className="relative mx-auto max-w-7xl">
        <p className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.28em] text-[#24595c]"><Landmark className="h-4 w-4"/>WEAVE Customer Market</p>
        <h1 data-weave-live-word="title" className="mt-4 max-w-4xl text-4xl font-black tracking-[-0.04em] sm:text-6xl">Discover the work behind every open door.</h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-[#395254]">Each Client builds privately inside System Switch. When the Customer Door opens, the enterprise enters this public market. Visitors arrive here from the WEAVE homepage or a Client Customer Door link. They may visit the public business directly, or then enter Weave Open World through System Switch to explore the Client's public domain. No WEAVE account is required. Logged-in staff meet Client Customer Doors inside Flame Event instead of browsing the private Client path.</p>
        <Link href="/system-switch/world#domains" className="mt-6 inline-flex items-center gap-2 border border-emerald-300/30 bg-emerald-400/[.08] px-5 py-3 text-xs font-black text-[#174b51]">Enter Weave Open World <ArrowRight className="h-4 w-4"/></Link>
        <div className="mt-7 flex flex-wrap gap-2 text-[9px] font-black uppercase tracking-wider text-[#40585a]">
          <span className="rounded-full border border-white/10 bg-white/[0.035] px-4 py-2">Open internet access</span>
          <span className="rounded-full border border-white/10 bg-white/[0.035] px-4 py-2">Client-owned stores</span>
          <span className="rounded-full border border-white/10 bg-white/[0.035] px-4 py-2">Real orders</span>
          <span className="rounded-full border border-white/10 bg-white/[0.035] px-4 py-2">Persistent construction</span>
        </div>
      </div>
    </section>

    <section data-weave-machine-section id="customer-doors" className="mx-auto max-w-7xl px-5 py-10 md:px-8">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div><p className="text-[9px] font-black uppercase tracking-[0.22em] text-[#385c58]">Customer market</p><h2 data-weave-live-word="title" className="mt-2 text-3xl font-black">Open Customer Doors</h2></div>
        <p className="text-xs text-[#4a5b5b]">{visibleStores.length} open {visibleStores.length===1?'door':'doors'}</p>
      </div>

      {visibleStores.length===0?<div className="rounded-[2rem] border border-dashed border-white/10 p-12 text-center">
        <Building2 className="mx-auto h-8 w-8 text-[#4a5b5b]"/>
        <p className="mt-4 text-sm text-[#4a5b5b]">{q?"No matching open Customer Doors.":"The first Client Customer Doors are still under construction."}</p>
      </div>:<div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleStores.map((store:any,index:number)=>{
          const config=normalizeStoreEnvironmentConfig(store.environment_config)
          const doorName=config.platformName || store.name || 'Customer Door'
          const level=store.has_market_hall?'Market Hall':store.has_storefront?'Store Building':doorName
          const slug=encodeURIComponent(String(store.public_slug))
          return <article data-weave-machine-module key={store.public_slug} className="overflow-hidden rounded-xl border border-[#a6b0a6] bg-white shadow-sm">
            <div className="border-b border-[#bfc6bc] bg-[linear-gradient(125deg,#f8faf3,#e2e8df)] p-4">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#40585a]"><span>{config.marketSection}</span><span>{level}</span></div>
              <div className="mt-4 flex min-w-0 items-center gap-3">{config.logoUrl?<img src={config.logoUrl} alt={doorName+' logo'} className="size-14 shrink-0 rounded-lg border border-[#bfc6bc] bg-white object-contain"/>:<span className="grid size-14 shrink-0 place-items-center rounded-lg border border-[#a9bdb5] bg-[#eef1e9]"><Store className="size-7 text-[#24595c]"/></span>}<div className="min-w-0"><p className="text-xs font-semibold text-[#40585a]">Public Customer Door</p><h3 className="break-words text-xl font-bold">{doorName}</h3></div></div>
            </div>
            <div className="p-4"><p className="line-clamp-3 min-h-10 text-sm leading-6 text-[#40585a]">{store.description||config.tagline}</p>
              <p className="mt-3 text-xs font-semibold text-[#40585a]">{store.offer_count} published offer windows</p>
              <div className="mt-4 flex flex-wrap gap-2"><Link href={'/market/'+slug+'?via=system-switch'} data-weave-machine-cta className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#153c44] px-3 font-semibold text-white">Visit business <ArrowRight className="size-4"/></Link><Link href={'/system-switch/world?door='+slug+'#domains'} className="inline-flex min-h-11 items-center rounded-lg border border-[#99aca5] px-3 text-sm font-semibold text-[#153c44]">Public world</Link></div>
            </div>
          </article>
        })}
      </div>}
    </section>

    <footer className="border-t border-white/10 px-5 py-6 text-center text-[9px] font-black uppercase tracking-[0.18em] text-[#4a5b5b]"><span className="inline-flex items-center gap-2"><Store className="h-3.5 w-3.5"/>Customer Doors constructed from Client File Folders</span></footer>
  </main>
}
