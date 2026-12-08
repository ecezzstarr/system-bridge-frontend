'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import {useState} from 'react'

const FileFolderMechanizedPreview=dynamic(
 () => import('@/components/public/file-folder-mechanized-preview'),
 {ssr:false,loading:()=> <div className="flex h-full min-h-64 items-center justify-center text-sm text-[#fbfdf8]">Preparing the 3D model…</div>}
)
import { ArrowLeft, ArrowRight, Box, DoorOpen } from 'lucide-react'
import { FileFolderBusinessPlanner } from '@/components/public/file-folder-business-planner'
import { WeaveLogo } from '@/components/weave-logo'
import { FILE_FOLDER_PRICING, type FileFolderTier } from '@/lib/file-folder-pricing'

const tiers = [
  {
    id: 'standard',
    name: 'Standard',
    subtitle: 'Living business valley',
    image: '/weave/file-folder/assets/customer-door.svg',
    imageAlt: 'Customer Door system illustration for the Standard File Folder',
    description: 'Begin with a place of your own. Shape your first business systems, publish your offers and welcome customers through your Customer Door.',
    systems: [
      ['Customer Door', 'Public entrance, published offers and customer requests.'],
      ['Food Business', 'Product offers connected to fulfilment and real orders.'],
      ['Farm to Customer', 'Agriculture, marketplace and delivery pathways.'],
      ['Boutique Brand', 'Retail identity, products and storefront systems.'],
      ['Creative Studio', 'Media, animation and production workflows.'],
      ['App & Platform', 'Software projects and platform services.'],
      ['Build Yard', 'Construction states tied to recorded Client builds.'],
    ],
    action: 'Continue to Standard checkout',
  },
  {
    id: 'pro',
    name: 'Pro',
    subtitle: 'Business operations',
    image: '/weave/file-folder/official/weave-pro-file-folder-official.webp',
    imageAlt: 'Official Pro File Folder textured blue-and-gold business campus with an owner business headquarters, App and Platform Workshop, Customer Door and connected development districts',
    description: 'Give your business a clear operating structure. Bring offers, orders, people and records into a dedicated Pro environment under your verified company offer.',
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
    subtitle: 'Black-and-gold citadel',
    image: '/weave/file-folder/assets/enterprise-expansion.svg',
    imageAlt: 'Enterprise expansion system illustration for the Premium File Folder',
    description: 'Direct your enterprise from a private black-and-gold citadel. Six working districts bring construction, materials, commissioned systems and customer access into one estate.',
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
    subtitle: 'White-and-gold complete systems',
    image: '/weave/plus-file-folder-white-official.webp',
    imageAlt: 'Approved white-and-gold Plus File Folder reference image',
    description: 'A luminous white-and-gold world for your enterprise. Bring systems, modules, tools, people and operations together, with room to extend through verified builds.',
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

const price: Record<FileFolderTier, string> = {
  standard: `From ${FILE_FOLDER_PRICING.standardMinimumFlameCoin.toLocaleString('en-NG')} TRX`,
  pro: 'Verified company offer',
  premium: `${FILE_FOLDER_PRICING.premiumFlameCoin.toLocaleString('en-NG')} TRX`,
  plus: `${FILE_FOLDER_PRICING.plusTrx.toLocaleString('en-NG')} TRX package`,
}

const appeal: Record<FileFolderTier, string> = {
  standard: 'Start with one offer and your first Customer Door.',
  pro: 'Coordinate a growing business and its people.',
  premium: 'Build and commission several enterprise systems.',
  plus: 'Operate and extend a connected enterprise.',
}

const decisions = [
  ['Dream Lovely · You, the Client', 'Choose one product or service you can deliver reliably. Set your price, how many orders you can take, and what you can promise on delivery. Ask Flame to help prepare the offer; you approve what goes public.'],
  ['Hope · Reach customers online', 'With your approval, a Bridger can prepare and promote your offer through agreed channels. Use enquiries to learn what people want, but count only completed, paid sales.'],
  ['Stability · Fulfil locally', 'When an Agent is assigned, start with a small local distribution or outlet trial. Agree on stock, transport, fees and who handles returns or unsold stock before you expand.'],
  ['A Time · Administrations', 'Administrations verifies payment and issues your File Number. As the business operates, keep a record of what was approved, delivered and paid so you can see what actually worked.'],
] as const

const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#18382b] px-4 py-2 text-sm font-bold text-[#fbfdf8] hover:bg-[#285340]'
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-400 px-4 py-2 text-sm font-bold hover:bg-white'

export default function FileFolderPreviewPage() {
  const [selected, setSelected] = useState<FileFolderTier>('standard')
  const [mechanizedTier, setMechanizedTier] = useState<FileFolderTier | null>(null)
  const tier = tiers.find(option => option.id === selected) ?? tiers[0]
  const isOfficialPoster = tier.id === 'plus' || tier.id === 'pro'
  const pro = tier.id === 'pro'

  return (
    <main className="min-h-screen bg-[#f7f6f1] text-stone-950" data-file-folder-tier-preview="four-types">
      <nav className="border-b border-stone-300 bg-[#fbfaf6]" aria-label="File Folder navigation">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-2 sm:px-6">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to Weave
          </Link>
          <Link href="/client/login" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">Client sign in</Link>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <header className="py-8 sm:py-12">
          <div className="flex items-center gap-2">
            <WeaveLogo size="sm" showText={false} />
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Weave of Presence Ltd · Dream Lovely</p>
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">Inspect a File Folder before you buy.</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-stone-700">
            A File Folder is the Client’s private workspace in Weave. Bring the business you already own and use Flame to work on it. See how customers would reach you and what it would cost to get started.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a href="#inspect" className={primary}><Box className="size-4" aria-hidden="true" /> Compare and inspect</a>
            <a href="#standard-business" className={secondary}>See how your business would work</a>
          </div>
          <p className="mt-3 text-sm text-stone-600">Public preview. No sign-in, payment or Client data required.</p>
        </header>

        <section id="inspect" className="scroll-mt-6 border-t border-stone-300 py-7" aria-labelledby="inspect-heading">
          <h2 id="inspect-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Choose a File Folder to inspect</h2>
          <div role="group" aria-label="File Folder tiers" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tiers.map(option => (
              <button key={option.id} type="button" aria-pressed={option.id === selected} aria-controls="folder-inspection"
                onClick={() => { if (option.id !== selected) { setSelected(option.id); setMechanizedTier(null) } }}
                className="min-w-0 rounded-xl border border-stone-400 bg-white px-3 py-3 text-left hover:border-emerald-800 aria-pressed:border-emerald-800 aria-pressed:bg-[#e3ede5] sm:p-4">
                <span className="block text-base font-bold">{option.name}</span>
                <span className="mt-1 block text-xs font-semibold leading-5 text-emerald-900">{price[option.id]}</span>
                <span className="mt-2 hidden text-xs leading-5 text-stone-700 sm:block">{appeal[option.id]}</span>
              </button>
            ))}
          </div>

          <article id="folder-inspection" data-file-folder-tier={tier.id} className="mt-4 overflow-hidden rounded-2xl border border-stone-400 bg-white lg:grid lg:grid-cols-[1.15fr_1fr]">
            <div className={`min-w-0 p-4 text-[#fbfdf8] sm:p-5 ${tier.id === 'standard' ? 'bg-[#183b30]' : tier.id === 'pro' ? 'bg-[#183550]' : tier.id === 'premium' ? 'bg-[#281d17]' : 'bg-[#4c3e28]'}`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-[#eef5ed]">Public tour · {tier.name}</span>
                <button type="button" aria-pressed={mechanizedTier===tier.id}
                  onClick={() => setMechanizedTier(current => current === tier.id ? null : tier.id)}
                  className="min-h-11 rounded-lg border border-white/60 px-3 text-sm font-bold hover:bg-white/15">
                  {mechanizedTier===tier.id ? 'View tier artwork' : 'Explore mechanized 3D'}
                </button>
              </div>
              {mechanizedTier===tier.id ? (
                <div className="relative h-[360px] w-full overflow-hidden rounded-xl" aria-label={tier.name + ' 3D architectural concept'}>
                  <FileFolderMechanizedPreview key={tier.id} tier={tier.id} />
                </div>
              ) : (
                <div className="flex min-h-48 items-center justify-center rounded-xl bg-black/15 px-5 py-6">
                  <img src={tier.image} alt={tier.imageAlt} className={isOfficialPoster ? 'max-h-[380px] w-full object-contain' : 'max-h-40 w-full max-w-52 object-contain'} decoding="async" />
                </div>
              )}
              <p className="mt-3 text-sm leading-6 text-[#eef5ed]">Open the 3D model, then select “Inspect owner workshop” to look inside. These are models of the spaces, not live businesses or running equipment.</p>
            </div>
            <div data-file-folder-inspection-copy className="bg-white p-4 sm:p-6">
              <h3 className="text-2xl font-bold">{tier.name} File Folder</h3>
              <p className="mt-1 text-sm font-semibold text-emerald-900">{tier.subtitle} · {price[tier.id]}</p>
              <p className="mt-3 text-sm leading-6 text-stone-700">{tier.description}</p>
              <details className="mt-4 border-y border-stone-300">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">Systems in this environment</summary>
                <dl className="grid gap-3 pb-4">
                  {tier.systems.map(([name, detail]) => <div key={name}><dt className="text-sm font-bold">{name}</dt><dd className="text-sm leading-5 text-stone-700">{detail}</dd></div>)}
                </dl>
              </details>
              {tier.id === 'standard' ? (
                <a href="#standard-business" className={`${primary} mt-4`}>See what Standard means for your business <ArrowRight className="size-4 shrink-0" aria-hidden="true" /></a>
              ) : (
                <>
                  <p className="mt-4 text-sm leading-6 text-stone-700">
                    {pro ? 'Pro is not an instant checkout. Ask Weave to confirm the scope, price and terms of your company offer.'
                      : tier.id === 'plus' ? 'The displayed Plus price is for the TRX package. Confirm the package scope and payment details before you proceed.'
                      : 'Check which blueprints, material kits and commissioned systems your business needs before you purchase.'}
                  </p>
                  <Link href={pro ? '/support' : `/file-folder?tier=${tier.id}`} className={`${secondary} mt-3`}>{tier.action} <ArrowRight className="size-4 shrink-0" aria-hidden="true" /></Link>
                </>
              )}
            </div>
          </article>
        </section>

        <section id="standard-business" className="scroll-mt-6 border-t border-stone-300 py-8" aria-labelledby="standard-business-heading">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Standard · From your business to the customer</p>
          <h2 id="standard-business-heading" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Bring the business you already run.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-700">Start with one offer you can fulfil. That could be something you make, something you buy and resell, or work a customer pays you to do. After payment verification, Standard starts the build of your first Customer Door. Once the Door is commissioned and you publish an offer, customers can use it to view the offer and send a request.</p>
          <ul aria-label="Example businesses" className="mt-5 grid gap-3 sm:grid-cols-3">
            <li className="rounded-lg border border-stone-300 bg-white p-4 text-sm leading-6"><strong>Make and sell</strong><br />Bags, food or furniture. Start with one design or batch you can produce reliably.</li>
            <li className="rounded-lg border border-stone-300 bg-white p-4 text-sm leading-6"><strong>Buy and resell</strong><br />Clothing, household goods or farm produce. Check supplier cost, stock and delivery before you price the offer.</li>
            <li className="rounded-lg border border-stone-300 bg-white p-4 text-sm leading-6"><strong>Provide a service</strong><br />Repairs, design or software support. State the scope, price and time you can commit.</li>
          </ul>
          <a href="#plan" className={`${secondary} mt-4`}>Plan the costs for your business</a>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
            <ol className="divide-y divide-stone-300 border-y border-stone-300">
              {decisions.map(([title, detail], i) => (
                <li key={title} className="flex gap-3 py-4">
                  <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e3ede5] text-xs font-bold text-emerald-950">{i+1}</span>
                  <div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-stone-700">{detail}</p></div>
                </li>
              ))}
            </ol>
            <div className="h-fit overflow-hidden rounded-xl border border-stone-400 bg-white">
              <div className="bg-[#e3ede5] px-4 py-3 text-xs font-bold uppercase tracking-wider text-emerald-900">Customer Door · Bag maker example</div>
              <div className="p-4">
                <div className="flex items-center gap-2"><DoorOpen className="size-5 text-emerald-900" aria-hidden="true" /><h3 className="font-bold">Handmade zip tote</h3></div>
                <p className="mt-2 text-sm leading-6 text-stone-700">Show the actual bag, dimensions, colours, price, lead time and pickup or delivery options. The customer sees the offer, not your costs or the private workspace.</p>
                <details className="mt-3 rounded-lg border border-stone-300 px-3">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">Preview a customer request</summary>
                  <p className="pb-3 text-sm leading-6 text-stone-700">“Can I order a black tote for pickup on Saturday?” In your workshop, check capacity and confirm price and timing before accepting. This example sends nothing.</p>
                </details>
              </div>
            </div>
          </div>
        </section>

        <FileFolderBusinessPlanner />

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
            <Link href="/file-folder?tier=standard" className={primary}>Continue to Standard checkout <ArrowRight className="size-4" aria-hidden="true" /></Link>
            <p className="text-sm text-stone-700">Review the final amount there. Opening checkout does not charge you.</p>
          </div>
        </section>
      </div>
    </main>
  )
}
