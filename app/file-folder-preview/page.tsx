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
    subtitle: 'Your website and platform workshop',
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
    subtitle: 'The operations campus',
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
    subtitle: 'The fabrication estate',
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
    subtitle: 'The connected enterprise',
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
    action: 'Continue to Plus checkout',
  },
] as const

const paymentTrx: Record<Exclude<FileFolderTier, 'pro'>, number> = {
  standard: FILE_FOLDER_PRICING.standardMinimumFlameCoin,
  premium: FILE_FOLDER_PRICING.premiumFlameCoin,
  plus: FILE_FOLDER_PRICING.plusTrx,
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
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-700 sm:text-base">Explore the private mechanized operating environment and the independent public systems that Clients publish. Look inside before you choose.</p>
        </header>

        <FileFolderDesignTour />
        <section id="inspect" className="scroll-mt-6 pb-8" aria-labelledby="inspect-heading">
          <h2 id="inspect-heading" className="mb-3 mt-6 text-xl font-semibold">Compare the four File Folder tiers</h2>
          <div role="group" aria-label="File Folder tiers" className="grid grid-cols-4 gap-1.5 rounded-2xl border border-stone-300 bg-[#eeeae0] p-1.5 sm:gap-2">
            {tiers.map(option => (
              <button key={option.id} type="button" aria-pressed={option.id === selected} aria-controls="folder-inspection"
                onClick={() => { if (option.id !== selected) { setSelected(option.id); setMechanizedTier(null) } }}
                className="min-h-11 min-w-0 rounded-[.65rem] border border-transparent px-1 py-2 text-center text-xs font-bold hover:border-stone-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-800 aria-pressed:border-[#293a30] aria-pressed:bg-[#293a30] aria-pressed:text-white sm:px-3 sm:text-sm">
                {option.name}
              </button>
            ))}
          </div>

          <article id="folder-inspection" data-file-folder-tier={tier.id} className="mt-3 overflow-hidden rounded-2xl border border-stone-300 bg-[#fffefa] shadow-sm lg:grid lg:grid-cols-[1.6fr_1fr]">
            <details className={`relative min-w-0 items-center ${materials[tier.id]}`} open={mechanizedTier===tier.id}>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-stone-800">Tier artwork and 3D reference (optional)</summary>
              {mechanizedTier===tier.id ? (
                <div className="relative h-[min(66vh,480px)] min-h-72 w-full overflow-hidden" aria-label={tier.name + ' 3D architectural concept'}>
                  <FileFolderMechanizedPreview key={tier.id} tier={tier.id} />
                </div>
              ) : (
                <img key={tier.id} src={tier.image} alt={tier.imageAlt} width={762} height={506}
                  className="aspect-[3/2] w-full object-cover object-center sm:aspect-[1.85/1] lg:aspect-[3/2]" decoding="async" />
              )}
              <span className="block px-4 py-2 text-xs font-bold text-stone-700">Architectural concept reference · not a Client account</span>
            </details>
            <div data-file-folder-inspection-copy className="grid gap-5 bg-[#fffefa] px-4 py-5 sm:px-6 md:grid-cols-[1.2fr_1fr] lg:grid-cols-1 lg:gap-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.17em] text-emerald-900">{tier.name} File Folder</p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{tier.subtitle}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-700">{tier.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" aria-pressed={mechanizedTier===tier.id}
                    onClick={() => setMechanizedTier(current => current===tier.id ? null : tier.id)}
                    className={primary}>
                    {mechanizedTier===tier.id ? 'View tier artwork' : 'Explore mechanized 3D'}
                  </button>
                  {tier.id === 'standard' ? <a href="#plan" className={secondary}>Plan costs in USD</a>
                    : <Link href={tierCheckout(tier.id)} className={secondary}>{tier.action}</Link>}
                </div>
                <p className="mt-2 text-xs leading-5 text-stone-600">{mechanizedTier===tier.id
                  ? 'The 3D model is a public concept. Inspect the owner workshop to see the equipment at rest.'
                  : 'Concept artwork. Your actual systems depend on the tier and what is commissioned.'}</p>
              </div>
              <div>
                <details className="border-y border-stone-300">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">Systems in this environment</summary>
                  <dl className="grid gap-3 pb-4">
                    {tier.systems.map(([name, detail]) => <div key={name}><dt className="text-sm font-bold">{name}</dt><dd className="text-sm leading-5 text-stone-700">{detail}</dd></div>)}
                  </dl>
                </details>
                <p className="mt-3 text-xs font-bold uppercase tracking-wide text-emerald-900" aria-live="polite">
                  {pro ? 'USD quote from Weave'
                    : quoteUsd !== null ? `${tier.id === 'standard' ? 'Starts at ≈' : '≈'} ${formatPreviewUsd(quoteUsd)} USD`
                    : rate === undefined ? 'Checking USD estimate…' : 'USD estimate unavailable'}</p>
                <p className="mt-1 text-sm leading-6 text-stone-700">{quoteTrx !== null && <>{quoteTrx.toLocaleString('en-US')} TRX{tier.id === 'standard' ? ' starting amount' : ' for this tier'}. USD is an estimate, not a payment amount. </>}
                  {tier.id==='standard' ? 'Your Customer Door opens only after it is commissioned.'
                    : pro ? 'Confirm scope, price and terms with Weave. Pro is not instant checkout.'
                    : tier.id==='premium' ? 'Check the required blueprints and materials before purchase.'
                    : 'Plus uses its separate package price and verification process.'}</p>
                {officialReferences[tier.id] && <a href={officialReferences[tier.id]} className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold underline underline-offset-4">View official {tier.name} reference</a>}
              </div>
            </div>
          </article>
        </section>

        <section id="standard-business" className="scroll-mt-6 border-t border-stone-300 py-8" aria-labelledby="standard-business-heading">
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

        <FileFolderBusinessPlanner standardUsd={standardUsd} />

        <section className="border-t border-stone-300 py-8" aria-labelledby="before-you-buy">
          <h2 id="before-you-buy" className="text-2xl font-bold tracking-tight">Before you buy Standard</h2>
          <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <p className="text-sm leading-6 text-stone-700"><strong className="text-stone-950">Included:</strong> Your first Customer Door and its required parts. Formation and publication are separate from payment verification. No automatic customers or earnings.</p>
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
            <Link href={tierCheckout('standard')} className={primary}>Continue to Standard checkout <ArrowRight className="size-4" aria-hidden="true" /></Link>
            <p className="text-sm text-stone-700">Pay in TRX. Administrations verifies the transaction before issuing the File Number.</p>
          </div>
        </section>
      </div>
    </main>
  )
}
