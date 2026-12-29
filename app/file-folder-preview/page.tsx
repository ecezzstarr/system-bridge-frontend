'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import {normalizeFileFolderReferral,fileFolderReferralHref} from '@/lib/file-folder-referral'

const FileFolderMechanizedPreview=dynamic(
 () => import('@/components/public/file-folder-mechanized-preview'),
 {ssr:false,loading:()=> <div className="flex h-full min-h-64 items-center justify-center text-sm text-[#fbfdf8]">Preparing the 3D model…</div>}
)
import { ArrowRight, DoorOpen } from 'lucide-react'
import FileFolderDesignTour from '@/components/public/file-folder-design-tour'
import { FileFolderBusinessPlanner } from '@/components/public/file-folder-business-planner'
import { formatPreviewUsd, previewUsdFromTrx } from '@/lib/file-folder-business-plan'
import { FILE_FOLDER_PRICING, type FileFolderTier } from '@/lib/file-folder-pricing'

const tiers = [
  {
    id: 'standard',
    name: 'Standard',
    subtitle: 'Build your own business or website',
    image: '/weave/file-folder-preview/standard.webp',
    imageAlt: 'Limestone and sage-green workshops opening onto an outdoor customer entrance and a planted courtyard',
    description: 'Start with your own website, business, portfolio or platform idea. Design privately, publish a structured site on a Weave-managed address and grow with Client-owned software projects, commerce and real construction.',
    systems: [
      ['Customer Door', 'Public entrance, published offers and customer requests.'],
      ['Food Business', 'Product offers connected to fulfilment and real orders.'],
      ['Farm to Customer', 'Agriculture, marketplace and delivery pathways.'],
      ['Boutique Brand', 'Retail identity, products and storefront systems.'],
      ['Creative Studio', 'Media, animation and production workflows.'],
      ['App & Platform', 'Website Studio for private drafts, preview and publication; custom platform construction.'],
      ['Build Yard', 'Construction states tied to recorded Client builds.'],
    ],
    action: 'Continue to Standard checkout',
  },
  {
    id: 'pro',
    name: 'Pro',
    subtitle: 'Coordinate a growing business',
    image: '/weave/file-folder-preview/pro.webp',
    imageAlt: 'Cobalt-blue and gold business campus with a glass bridge linking the operations hub and workshops',
    description: 'Give a growing operation room to coordinate its offers, orders and people. Keep the public Customer Door connected to what the team can actually deliver.',
    systems: [
      ['Customer Door', 'Bring the Client’s published business into one public entrance.'],
      ['Products & Services', 'Keep the offer connected to the system that delivers it.'],
      ['Operations', 'Coordinate assigned people, work and requests.'],
      ['Orders & Records', 'Keep actual order and activity records with the Client.'],
      ['Bridge AI', 'Continue from the entry crossing into Client support.'],
    ],
    action: 'Ask about a Pro offer',
  },
  {
    id: 'premium',
    name: 'Premium',
    subtitle: 'Construct advanced enterprise systems',
    image: '/weave/file-folder-preview/premium.webp',
    imageAlt: 'Black basalt fabrication yard with bronze gantries, materials lanes and open production bays',
    description: 'Start with what your enterprise needs next. Inspect a blueprint, identify its material kits and build the system before you commit it to customer work.',
    systems: [
      ['Build Zone', 'Inspect blueprints and their acquisition requirements.'],
      ['Materials Depot', 'Acquire the exact kits required by a selected blueprint.'],
      ['Systems', 'View commissioned technologies and their recorded status.'],
      ['Live Operations', 'Enter completed systems and inspect actual output records.'],
      ['Participation', 'Organize the Client business, team and work.'],
      ['Customer Access', 'Open the public Customer Door only when commissioned.'],
    ],
    action: 'Continue to Premium checkout',
  },
  {
    id: 'plus',
    name: 'Plus',
    subtitle: 'Operate a connected enterprise',
    image: '/weave/file-folder-preview/plus.webp',
    imageAlt: 'White-and-gold enterprise campus with curved wings, glass bridges and a public atrium',
    description: 'Bring several operating systems into one enterprise. Connect work, tools, people and records, then add capabilities through verified builds.',
    systems: [
      ['Systems', 'Enter the Client’s commissioned operating systems.'],
      ['Modules', 'Connect installed capabilities to their parent systems.'],
      ['Tools', 'Use available tools and recorded capability modules.'],
      ['People', 'Connect assigned participation to actual Client work.'],
      ['Operations', 'Follow real operating records and completed systems.'],
      ['Expansion', 'Extend the environment through verified builds and systems.'],
    ],
    action: 'View Plus quote requirements',
  },
] as const

const paymentTrx: Record<Exclude<FileFolderTier, 'pro'>, number> = {
  standard: FILE_FOLDER_PRICING.standardMinimumFlameCoin,
  premium: FILE_FOLDER_PRICING.premiumFlameCoin,
  plus: FILE_FOLDER_PRICING.plusTrx,
}

// Purchase amounts come from the same catalogue constants as checkout. The
// account illustrations use synthetic records; no private Client data is read.
const accountDetails: Record<FileFolderTier, {bestFor:string; included:string; next:string; extra:string; example:string; imageAlt:string}> = {
  standard: {
    bestFor:'An individual, small business or founder who wants their own website or platform.',
    included:'Private control room, Website Studio, Build Parts, blueprints, formation instruments and the first Customer Door with its required functional parts.',
    next:'Define your business, build and review a website or system, then publish what customers should see on its Weave-managed address.',
    extra:'Optional material kits, additional parts, boosts, metered Flame activity and business expenses. Custom domains, integrated payments and specialized membership flows require commissioning.',
    example:'A service business creates its own brand, publishes offers and receives customer requests while keeping its working records private.',
    imageAlt:'Standard account example: green and metal workshop with website publishing and construction instruments.',
  },
  pro: {
    bestFor:'An established business that needs more construction and day-to-day coordination.',
    included:'Pro operating environment with Blueprint Foundry, Materials Depot, Parts Workshop, Formation Yard, Operating Systems, development records and Customer Door.',
    next:'Agree the business scope and negotiated price with Administrations. Pro Regional Manager activation is a separate process, not included automatically.',
    extra:'Required materials, compatible components, optional acceleration, metered Flame and any agreed operating services or activation terms.',
    example:'A growing business organizes products and requests, commissions further systems and coordinates assigned work.',
    imageAlt:'Pro account example: operations console, business systems and construction controls.',
  },
  premium: {
    bestFor:'An enterprise requiring specialized technologies and substantial system construction.',
    included:'Premium enterprise environment with Build Zone, Materials Depot, Systems, Live Operations, Participation and Customer Access.',
    next:'Choose an eligible blueprint, review material requirements and build time, commission constructed systems and use their operating records.',
    extra:'Blueprint-specific kits, parts, integrations, boosts, metered Flame and business operations. The folder price does not purchase every future technology.',
    example:'An enterprise constructs a specialized production or service system and connects its output to customer operations.',
    imageAlt:'Premium account example: dedicated black-and-gold fabrication territory and its district entrances.',
  },
  plus: {
    bestFor:'An enterprise that needs a connected set of systems rather than starting each capability from scratch.',
    included:'Plus completed-systems package, subject to the approved quote and verified activation: operations board, service workflow, data room, research room, commerce storefront and campaign system. A ready Customer Door is provisioned on verified activation; publishing your own offers remains your responsibility.',
    next:'Confirm the package inventory and activation with Administrations before paying. Operate verified installed systems and extend them as needed. External banking, payment integrations and third-party accounts are not supplied automatically.',
    extra:'New modules, custom integrations, optional expansion, metered Flame and actual operating expenses beyond the agreed package.',
    example:'An enterprise coordinates its installed systems, people and operating records, then expands through additional verified builds.',
    imageAlt:'Plus account example: private console showing the six sample commissioned systems.',
  },
}

const opportunities = [
  {id: 'make', name: 'Make', title: 'Turn a product into an order', example: 'Made-to-order tote', idea: 'Show a design, set a batch size and let customers request a colour or pickup date.', private: 'Material cost, weekly capacity and which orders you can accept.', request: 'Can I order the black tote for Saturday pickup?'},
  {id: 'trade', name: 'Buy & sell', title: 'Move goods from stock to customer', example: 'Pantry stock bundle', idea: 'Group stocked items into a clear offer. Start with collection or a local outlet before expanding delivery.', private: 'Supplier price, usable stock, outlet terms and restock costs.', request: 'Do you have two bundles available for pickup today?'},
  {id: 'serve', name: 'Offer a service', title: 'Make your time available on your terms', example: 'Appliance repair visit', idea: 'Describe what you do, where you travel and what a customer should include when asking for a quote.', private: 'Travel time, spare parts, workload and jobs you decline.', request: 'Can you inspect a noisy fan on Wednesday afternoon?'},
  {id: 'create', name: 'Create & build', title: 'Bring a project into production', example: 'Product launch animation', idea: 'Show a sample, scope the deliverables and turn a customer’s brief into a job you can quote and schedule.', private: 'Production steps, tool costs, revisions and who may work on the project.', request: 'Can you quote a 15-second launch animation with captions?'},
] as const

const officialReferences: Partial<Record<FileFolderTier, string>> = {
  pro: '/weave/file-folder/official/weave-pro-file-folder-official.webp',
  plus: '/weave/plus-file-folder-white-official.webp',
}

const tierFlow: Record<FileFolderTier, {label:string; steps:readonly string[]}> = {
  standard:{label:'Establish a new business',steps:['Business idea','Website & Build Parts','Publish Customer Door']},
  pro:{label:'Coordinate work as the business grows',steps:['Business operations','Orders & assigned work','Development records']},
  premium:{label:'Construct commissioned technology',steps:['Blueprint & material requirements','Fabrication & formation','Operate completed systems']},
  plus:{label:'Begin with commissioned systems',steps:['Six ready systems','Tools, people & operations','Connect & expand']},
}

const materials: Record<FileFolderTier, string> = {
  standard: 'bg-[#e5ebe1]',
  pro: 'bg-[#dce8f3]',
  premium: 'bg-[#e9dfd2]',
  plus: 'bg-[#f0e8d9]',
}

const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#18382b] px-4 py-2 text-sm font-bold text-[#fbfdf8] hover:bg-[#285340]'
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-400 px-4 py-2 text-sm font-bold hover:bg-white'

export default function FileFolderPreviewPage() {
  const [referralCode,setReferralCode]=useState<string|null>(null)
  const [referralReady,setReferralReady]=useState(false)
  const [invalidReferral,setInvalidReferral]=useState(false)
  useEffect(()=>{const params=new URLSearchParams(window.location.search);const code=normalizeFileFolderReferral(params.get('bridgeCode'));setReferralCode(code);setInvalidReferral(params.has('bridgeCode')&&!code);setReferralReady(true)},[])
  const tierCheckout=(id:FileFolderTier)=>!referralReady?'#before-you-buy':invalidReferral?'/file-folder?bridgeCode=invalid':id==='pro'?(referralCode?'/bridge/'+encodeURIComponent(referralCode)+'?negotiated=1':'/support'):fileFolderReferralHref(referralCode,id)

  const [selected, setSelected] = useState<FileFolderTier>('standard')
  const [mechanizedTier, setMechanizedTier] = useState<FileFolderTier | null>(null)
  const [selectedOpportunity, setSelectedOpportunity] = useState<(typeof opportunities)[number]['id']>('make')
  const opportunity = opportunities.find(option => option.id === selectedOpportunity) ?? opportunities[0]
  const tier = tiers.find(option => option.id === selected) ?? tiers[0]
  const pro = tier.id === 'pro'
  const [rate, setRate] = useState<number | null | undefined>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    async function loadRate() {
      try {
        const response = await fetch('/api/rate/trx-usd', { signal: controller.signal })
        if (!response.ok) throw new Error('Quote unavailable')
        const data = await response.json()
        if (previewUsdFromTrx(paymentTrx.standard, data.usdPerTrx) === null) throw new Error('Invalid quote')
        if (!controller.signal.aborted) setRate(data.usdPerTrx)
      } catch {
        if (!controller.signal.aborted) setRate(null)
      }
    }
    void loadRate()
    return () => controller.abort()
  }, [])

  const quoteTrx = tier.id === 'pro' ? null : paymentTrx[tier.id]
  const quoteUsd = quoteTrx === null ? null : previewUsdFromTrx(quoteTrx, rate)
  const standardUsd = previewUsdFromTrx(paymentTrx.standard, rate)
  const standardMaxUsd = previewUsdFromTrx(FILE_FOLDER_PRICING.standardMaximumFlameCoin, rate)
  const proStartUsd = previewUsdFromTrx(FILE_FOLDER_PRICING.proStartingFlameCoin, rate)
  const account = accountDetails[tier.id]
  const formatTrx = (n:number) => n.toLocaleString('en-US')
  const priceLabel = tier.id==='standard'
    ? formatTrx(FILE_FOLDER_PRICING.standardMinimumFlameCoin)+'–'+formatTrx(FILE_FOLDER_PRICING.standardMaximumFlameCoin)+' TRX'
    : pro ? 'Negotiated quote' : tier.id==='plus' ? formatTrx(FILE_FOLDER_PRICING.plusFlameCoin)+' System Switch' : formatTrx(paymentTrx.premium)+' TRX'
  const estimate = tier.id==='standard' && standardUsd!==null && standardMaxUsd!==null
    ? '≈ '+formatPreviewUsd(standardUsd)+'–'+formatPreviewUsd(standardMaxUsd)+' USD'
    : pro && proStartUsd!==null ? 'Typical starting reference ≈ '+formatPreviewUsd(proStartUsd)+' USD'
    : quoteUsd!==null ? '≈ '+formatPreviewUsd(quoteUsd)+' USD'+(tier.id==='plus'?' TRX reference':'')
    : rate===undefined?'Checking USD estimate…':'USD estimate unavailable'


  return (
    <main className="min-h-screen bg-[#f7f6f1] text-stone-950" data-file-folder-tier-preview="four-types">
      <nav className="border-b border-stone-300 bg-[#fbfaf6]" aria-label="File Folder navigation">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-2 sm:px-6">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
            <img src="/weave-app-icons/presence-20261222-192.png" width={25} height={25} alt="" className="rounded-md" /> Return to Weave
          </Link>
          <Link href="/client/login" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">Client sign in</Link>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <header className="pb-5 pt-7 sm:pb-7 sm:pt-9">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex rounded-lg bg-[#081426] px-2.5 py-1">
              <img src="/weave-logo.svg?v=4" width={152} height={41}
                alt="WEAVE of Presence, System Switch, Bridge of Radiance" className="block h-[41px] w-[152px] object-contain" />
            </span>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-900 sm:text-xs">Weave of Presence Ltd · Dream Lovely</p>
          </div>
          <h1 className="mt-3 text-[clamp(1.8rem,5.2vw,3.4rem)] font-semibold leading-[1.09] tracking-tight">File Folder Preview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-700 sm:text-base">Choose the business environment you need. Compare the account, its capabilities, purchase price and the costs of putting your own business into operation.</p>
        </header>

        <section id="inspect" className="scroll-mt-6 pb-8" aria-labelledby="inspect-heading">
          <h2 id="inspect-heading" className="mb-3 mt-6 text-xl font-semibold">Compare the four File Folder tiers</h2>
          <div role="group" aria-label="File Folder tiers" className="grid grid-cols-2 gap-1.5 rounded-2xl sm:grid-cols-4 border border-stone-300 bg-[#eeeae0] p-1.5 sm:gap-2">
            {tiers.map(option => (
              <button key={option.id} type="button" aria-label={option.name} aria-pressed={option.id === selected} aria-controls="folder-inspection"
                onClick={() => { if (option.id !== selected) { setSelected(option.id); setMechanizedTier(null) } }}
                className="min-h-11 min-w-0 rounded-[.65rem] border border-transparent px-1 py-2 text-center text-xs font-bold hover:border-stone-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-800 aria-pressed:border-[#293a30] aria-pressed:bg-[#293a30] aria-pressed:text-white sm:px-3 sm:text-sm">
                <span className="block text-sm font-bold">{option.name}</span>
                <span aria-hidden="true" className="mt-1 block text-xs leading-4 font-normal">{option.id==='standard'?'Build a business':option.id==='pro'?'Coordinate operations':option.id==='premium'?'Construct technology':'Completed systems'}</span>
                <span aria-hidden="true" className="mt-1 block text-xs font-semibold leading-4">{option.id==='standard'?formatTrx(FILE_FOLDER_PRICING.standardMinimumFlameCoin)+'–'+formatTrx(FILE_FOLDER_PRICING.standardMaximumFlameCoin)+' TRX':option.id==='pro'?'Negotiated':option.id==='premium'?formatTrx(FILE_FOLDER_PRICING.premiumFlameCoin)+' TRX':formatTrx(FILE_FOLDER_PRICING.plusFlameCoin)+' System Switch'}</span>
              </button>
            ))}
          </div>

          <article id="folder-inspection" data-file-folder-tier={tier.id} className="mt-3 overflow-hidden rounded-2xl border border-stone-300 bg-[#fffefa] shadow-sm">
            <div data-file-folder-inspection-copy className="grid gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[1.1fr_.9fr]">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.17em] text-emerald-900">{tier.name} File Folder</p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{tier.subtitle}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-700">{account.bestFor}</p>
                <p className="mt-2 text-sm leading-6 text-stone-700">{tier.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={tierCheckout(tier.id)} className={primary}>{tier.id==='standard'?'Buy Standard File Folder':tier.action}<ArrowRight className="size-4" aria-hidden="true"/></Link>
                  {tier.id==='standard' && <a href="#plan" className={secondary}>Plan business costs</a>}
                </div>
              </div>
              <section className="rounded-xl border border-stone-300 bg-[#f7f4e9] p-4" aria-label="Purchase price and USD estimate">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-700">File Folder purchase price</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-stone-950" data-preview-tier-price>{priceLabel}</p>
                {tier.id==='standard' && <p className="mt-1 text-sm text-stone-700">Choose your starting building power within this range. It affects subsequent construction speed, not automatic sales.</p>}
                {pro && <p className="mt-1 text-sm text-stone-700">Normal starting reference {formatTrx(FILE_FOLDER_PRICING.proStartingFlameCoin)} TRX. Negotiated range {formatTrx(FILE_FOLDER_PRICING.proNegotiatedMinimumFlameCoin)} to below {formatTrx(FILE_FOLDER_PRICING.proMaximumExclusiveFlameCoin)} TRX.</p>}
                {tier.id==='plus' && <p className="mt-1 text-sm text-stone-700">Package references: {formatTrx(FILE_FOLDER_PRICING.plusTrx)} TRX or {formatTrx(FILE_FOLDER_PRICING.plusUsdt)} USDT. Neither is a payment instruction. Public checkout is disabled for Plus; obtain an approved quote.</p>}
                <p className="mt-3 border-t border-stone-300 pt-3 text-sm font-bold text-emerald-900" aria-live="polite" data-preview-tier-estimate>{estimate}</p>
                <p className="mt-1 text-xs leading-5 text-stone-600">USD conversion is an estimate, not a payment instruction. Standard and Premium use TRX checkout only when available. Pro and Plus require an approved quote.</p>
              </section>
            </div>
            <div className="border-t border-stone-300 p-4 sm:p-6">
              <h4 className="text-lg font-semibold">Inside your {tier.name} account</h4>
              <p className="mt-1 text-sm text-stone-600">Rendered from Weave's actual owner interface using synthetic examples. Standard, Pro and Plus share parts of the private control-room design. Premium also has a dedicated fabrication territory. The capabilities below explain what changes by tier.</p>
              <div className="mt-3 rounded-lg border border-[#9c9a86] bg-[linear-gradient(115deg,#e5e8e5e8,#f6f3e2f2),url('/weave/materials/machined-aluminum.webp')] px-3 py-3" aria-label={tierFlow[tier.id].label}>
                <p className="text-xs font-bold uppercase tracking-wide text-[#25444a]">{tierFlow[tier.id].label}</p>
                <ol className="mt-2 grid gap-1.5 sm:grid-cols-3">
                  {tierFlow[tier.id].steps.map((step,i)=><li key={step} className="flex min-w-0 items-center gap-2 rounded border border-[#9c9a86] bg-white/80 px-2 py-2 text-sm font-semibold text-[#203c41]"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded bg-[#25464a] text-xs text-white">{i+1}</span>{step}</li>)}
                </ol>
              </div>
              <figure className="mt-3 overflow-hidden rounded-xl border border-stone-300 bg-[#e9e8e0]">
                <img key={tier.id} src={'/weave/file-folder-preview/account/'+tier.id+'.webp'} alt={account.imageAlt} width={1280} height={tier.id==='standard'?518:tier.id==='premium'?530:352} className="block h-auto w-full object-contain" decoding="async"/>
                <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-300 bg-white p-3 text-xs font-semibold text-stone-700"><span>{tier.name} · Example owner interface. Sample records, not the initial inventory or a live Client. Your name, systems and records depend on your verified account.</span><a href={'/weave/file-folder-preview/account/'+tier.id+'.webp'} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">Enlarge account view</a></figcaption>
              </figure>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="text-base font-bold">What your purchase provides</h4>
                  <p className="mt-1 text-sm leading-6 text-stone-700">{account.included}</p>
                </div>
                <div>
                  <h4 className="text-base font-bold">What you do next</h4>
                  <p className="mt-1 text-sm leading-6 text-stone-700">{account.next}</p>
                </div>
                <div>
                  <h4 className="text-base font-bold">Costs to budget separately</h4>
                  <p className="mt-1 text-sm leading-6 text-stone-700">{account.extra}</p>
                </div>
                <div>
                  <h4 className="text-base font-bold">Example in practice</h4>
                  <p className="mt-1 text-sm leading-6 text-stone-700">{account.example}</p>
                </div>
              </div>
              <h4 className="mt-5 border-t border-stone-300 pt-4 text-base font-bold">Systems in this environment</h4>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {tier.systems.map(([name, detail]) => <div key={name} className="border-l-2 border-emerald-800/30 pl-3"><dt className="text-sm font-bold">{name}</dt><dd className="text-sm leading-5 text-stone-700">{detail}</dd></div>)}
              </dl>
            </div>
            <section className="grid gap-4 border-t border-stone-300 p-4 sm:p-6 lg:grid-cols-[.8fr_1.2fr]" aria-label="Public side of your File Folder">
              <div>
                <h4 className="text-lg font-semibold">Outside: your customers' experience</h4>
                <p className="mt-2 text-sm leading-6 text-stone-700">All tiers keep owner records private. Customers see only the website, Customer Door, offers and request forms you publish. Your brand and configured features determine this view, not the tier artwork.</p>
                <Link href="/market" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline">Browse published businesses</Link>
              </div>
              <figure className="mx-auto max-w-sm overflow-hidden rounded-xl border border-stone-300 bg-white">
                <img src="/weave/file-folder-preview/account/public-door.webp" alt="Example public service business Customer Door with branded services and request entry" width={393} height={800} className="block h-auto w-full" loading="lazy"/>
                <figcaption className="border-t border-stone-300 p-2 text-xs text-stone-700">Actual public interface rendered using synthetic business data. Requests are not bookings or payments.</figcaption>
              </figure>
            </section>
            <details className={`border-t border-stone-300 ${materials[tier.id]}`} open={mechanizedTier===tier.id}>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-stone-800">Tier artwork and 3D reference (optional)</summary>
              {mechanizedTier===tier.id ? (
                <div className="relative h-[min(66vh,480px)] min-h-72 w-full overflow-hidden" aria-label={tier.name + ' 3D architectural concept'}>
                  <FileFolderMechanizedPreview key={tier.id} tier={tier.id} />
                </div>
              ) : (
                <img key={tier.id} src={tier.image} alt={tier.imageAlt} width={762} height={506}
                  className="mx-auto max-h-[480px] w-full object-contain" decoding="async" />
              )}
              <span className="block px-4 py-2 text-xs font-bold text-stone-700">Architectural concept reference · not a Client account</span>
            </details>
            <div className="flex flex-wrap gap-3 p-4">
              <button type="button" aria-pressed={mechanizedTier===tier.id} onClick={() => setMechanizedTier(current => current===tier.id ? null : tier.id)} className={secondary}>{mechanizedTier===tier.id ? 'View tier artwork' : 'Explore mechanized 3D'}</button>
              {officialReferences[tier.id] && <a href={officialReferences[tier.id]} className="inline-flex min-h-11 items-center text-xs font-semibold underline underline-offset-4">View official {tier.name} reference</a>}
            </div>
          </article>
        </section>

        {selected==='standard' && <><section id="standard-business" className="scroll-mt-6 border-t border-stone-300 py-8" aria-labelledby="standard-business-heading">
          <h2 id="standard-business-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">What would you open here?</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-stone-700">Pick a kind of work and see what stays in your workshop and what a customer can see. These are examples, not limits on what you can build.</p>
          <div role="group" aria-label="Business opportunities" className="mt-4 flex flex-wrap gap-2">
            {opportunities.map(option=><button key={option.id} type="button" aria-pressed={option.id===selectedOpportunity} aria-controls="opportunity-example"
              onClick={()=>setSelectedOpportunity(option.id)}
              className="min-h-11 rounded-full border border-stone-400 px-3 text-sm font-bold hover:border-emerald-900 aria-pressed:border-emerald-800 aria-pressed:bg-[#e2ece5]">{option.name}</button>)}
          </div>
          <div id="opportunity-example" data-preview-opportunity={opportunity.id} className="mt-4 grid overflow-hidden rounded-2xl border border-stone-300 sm:grid-cols-2">
            <section className="bg-[#e7ece4] p-4 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">Inside · Your private workshop</p>
              <h3 className="mt-2 text-xl font-semibold">{opportunity.title}</h3>
              <p className="mt-2 text-sm leading-6 text-stone-700">{opportunity.idea}</p>
              <p className="mt-3 text-sm leading-6 text-stone-700"><strong>Only your business sees:</strong> {opportunity.private}</p>
            </section>
            <section className="bg-[#fffefa] p-4 sm:p-6">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-900"><DoorOpen className="size-4" aria-hidden="true" /> Outside · Customer Door example</p>
              <h3 className="mt-2 text-xl font-semibold">{opportunity.example}</h3>
              <details key={opportunity.id} className="mt-3 border-t border-stone-300">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">Preview a customer request</summary>
                <p className="text-sm leading-6 text-stone-700">“{opportunity.request}”</p>
                <p className="mt-1 text-xs leading-5 text-stone-600">Your business checks availability and terms before accepting. This example sends nothing.</p>
              </details>
            </section>
          </div>
          <p className="mt-3 max-w-2xl text-xs leading-5 text-stone-600">Flame can help prepare the offer. Where people are available and assigned, Hope can help customers find it and Stability can help it reach them. The Client chooses what goes live.</p>
        </section>

        <FileFolderBusinessPlanner standardUsd={standardUsd} /></>}

        <details className="my-6 rounded-xl border border-stone-300 bg-white" data-additional-file-folder-concepts>
          <summary className="cursor-pointer p-4 font-semibold">Additional private and public design concepts (12 views)</summary>
          <FileFolderDesignTour />
        </details>

        <section className="border-t border-stone-300 py-8" aria-labelledby="before-you-buy">
          <h2 id="before-you-buy" className="text-2xl font-bold tracking-tight">Before you purchase</h2>
          <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <p className="text-sm leading-6 text-stone-700"><strong className="text-stone-950">Your package:</strong> Review the included capabilities above. The first Customer Door is supplied with required parts after verified purchase; confirm formation and publication status before accepting customer work. No automatic customers or earnings.</p>
            <p className="text-sm leading-6 text-stone-700"><strong className="text-stone-950">Budget separately:</strong> Prepaid Flame usage, optional extra parts and compatible speed boosts. A boost can shorten a digital build; it cannot make bags or generate sales.</p>
            <p className="text-sm leading-6 text-stone-700"><strong className="text-stone-950">Confirm scope:</strong> Review what you are buying, who will do any promotion or distribution, their fees, and your terms for payment, delivery and returns.</p>
            <p className="text-sm leading-6 text-stone-700"><strong className="text-stone-950">After verification:</strong> Administrations issues the File Number. Use it to register as a Client or attach the verified Folder to your existing Client account.</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold">
            <Link href="/terms" className="py-3 underline">Terms and conditions</Link>
            <Link href="/policies" className="py-3 underline">Policies</Link>
            <Link href="/privacy" className="py-3 underline">Privacy</Link>
            <Link href="/support" className="py-3 underline">Support</Link>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Link href={tierCheckout(tier.id)} className={primary}>{tier.id==='standard'?'Continue to Standard checkout':tier.id==='pro'?'Request Pro quote':tier.id==='premium'?'Buy Premium File Folder':'Review Plus purchase requirements'} <ArrowRight className="size-4" aria-hidden="true" /></Link>
            <p className="text-sm text-stone-700">{tier.id==='pro'||tier.id==='plus'?'Confirm the approved quote before sending any funds.':'Pay in TRX only when checkout supplies verified instructions. Administrations verifies payment before issuing the File Number.'}</p>
          </div>
        </section>
      </div>
    </main>
  )
}
