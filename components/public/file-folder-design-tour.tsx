'use client'

import Link from 'next/link'
import {useState} from 'react'
import {ArrowLeft, ArrowRight, Globe2, LockKeyhole} from 'lucide-react'

const cards=[
 ['01-Client-Control-Room','Control room','Your private File Number, work, system records and Customer Door.'],
 ['02-Source-and-Blueprint-Foundry','Blueprint Foundry','Plan a system from a business idea and inspect required materials.'],
 ['03-Materials-and-Build-Parts','Materials and build parts','Acquire real catalogue materials and install compatible components.'],
 ['04-Formation-Yard','Formation Yard','Inspect recorded construction, installed parts and optional boosts.'],
 ['05-Part-Systems-and-Connections','Part Systems','Connect compatible commissioned systems; runtime adapters must be verified.'],
 ['06-Flame-Operations','Flame operations','Use Flame to inspect and prepare authorized work. Metered activities use your allowance.'],
 ['07-Enterprise-Commerce-and-Earnings','Enterprise operations','Handle offers, orders, recorded settlement, fulfilment and Legion work.'],
 ['08-Publish-and-Hosting','Publish & hosting','Preview reviewed Client releases. Independent domain and payment integration remain proposed capabilities.'],
 ['09-Public-Systems-Directory','Public systems directory','Visitors discover approved public businesses and systems, never private records.'],
 ['10-Public-Client-Shop','Client shop','Each owner chooses a brand and published offers. Customers visit the public Door.'],
 ['11-Public-Service-Booking','Service booking','An illustrative Client service interface; special booking integrations require implementation.'],
 ['12-Public-Member-Platform','Member platform','Illustrative independent member experience; preview does not create accounts or submit information.'],
] as const

export default function FileFolderDesignTour(){
 const [selected,setSelected]=useState(0)
 const [id,title,description]=cards[selected]
 const privateSide=selected<8
 const change=(next:number)=>setSelected((next+cards.length)%cards.length)
 return <section data-file-folder-design-tour="twelve-views" aria-labelledby="mechanized-preview-title" className="overflow-hidden rounded-2xl border border-[#a49b83] bg-[#f5f4ef] shadow-[0_12px_28px_#172e3420]">
  <header className="border-b border-[#9d9786] bg-[linear-gradient(115deg,#fffffff5,#ecebe4d9),url('/weave/materials/machined-aluminum.webp')] p-4 sm:p-6">
   <p className="text-xs font-bold uppercase tracking-widest text-[#174b51]">Weave of Presence Ltd · Concept preview</p>
   <h2 id="mechanized-preview-title" className="mt-1 text-2xl font-bold tracking-tight text-[#142c34] sm:text-3xl">One File Folder. Your own operating environment.</h2>
   <p className="mt-2 text-sm leading-relaxed text-[#344b50]">Construct privately. Publish only what your customers should use. Explore the twelve design views; examples are not existing Client records or promises of deployed capabilities.</p>
   <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Choose File Folder boundary">
    <button type="button" aria-pressed={privateSide} onClick={()=>setSelected(0)} className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#7e9a99] bg-white px-2 text-sm font-semibold text-[#183a40] aria-pressed:bg-[#153c44] aria-pressed:text-white"><LockKeyhole className="size-4 shrink-0"/>Private workshop</button>
    <button type="button" aria-pressed={!privateSide} onClick={()=>setSelected(8)} className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#7e9a99] bg-white px-2 text-sm font-semibold text-[#183a40] aria-pressed:bg-[#153c44] aria-pressed:text-white"><Globe2 className="size-4 shrink-0"/>Public web</button>
   </div>
  </header>
  <div className="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
   <figure className="min-w-0 overflow-hidden rounded-xl border border-[#9d9786] bg-white">
    <img key={id} src={'/weave/file-folder-preview/mechanized/Weave-'+id+'.webp'} width={900} height={1125} alt={title+' — illustrated File Folder concept'} className="block h-auto w-full object-contain" decoding="async"/>
    <figcaption className="border-t border-[#c9c8be] bg-white p-3 text-xs font-semibold text-[#3e5050]">Design view {selected+1} of 12 · Illustrative interface, not a live account</figcaption>
   </figure>
   <div className="min-w-0">
    <p className="text-xs font-bold uppercase tracking-widest text-[#174b51]">{privateSide?'Inside · Owner only':'Outside · Public systems'}</p>
    <h3 className="mt-2 text-2xl font-semibold text-[#15343b]">{title}</h3><p className="mt-2 text-sm leading-relaxed text-[#384c50]">{description}</p>
    <nav aria-label="Preview operating views" className="mt-4 grid grid-cols-2 gap-2">
     {cards.map((card,index)=>((index<8)===privateSide)&&<button key={card[0]} type="button" aria-pressed={index===selected} onClick={()=>setSelected(index)} className="min-h-12 rounded-lg border border-[#9faaa8] bg-white p-2 text-left text-sm font-semibold leading-tight text-[#1c4148] aria-pressed:border-[#153c44] aria-pressed:bg-[#153c44] aria-pressed:text-white">{String(index+1).padStart(2,'0')} · {card[1]}</button>)}
    </nav>
    <div className="mt-4 flex items-center justify-between gap-2"><button type="button" onClick={()=>change(selected-1)} className="inline-flex min-h-11 items-center gap-2 rounded border border-[#9faaa8] bg-white px-3 text-sm font-semibold text-[#183a40]"><ArrowLeft className="size-4"/>Previous</button><button type="button" onClick={()=>change(selected+1)} className="inline-flex min-h-11 items-center gap-2 rounded border border-[#153c44] bg-[#153c44] px-3 text-sm font-semibold text-white">Next view<ArrowRight className="size-4"/></button></div>
    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#b7b7aa] pt-3">{privateSide?<Link href="/client/login" className="inline-flex min-h-11 items-center rounded border border-[#9faaa8] bg-white px-3 text-sm font-semibold text-[#183a40]">Client sign in</Link>:<><Link href="/market" className="inline-flex min-h-11 items-center rounded border border-[#9faaa8] bg-white px-3 text-sm font-semibold text-[#183a40]">Browse actual Customer Doors</Link><Link href="/system-store" className="inline-flex min-h-11 items-center rounded border border-[#9faaa8] bg-white px-3 text-sm font-semibold text-[#183a40]">Browse published systems</Link></>}</div>
   </div>
  </div>
 </section>
}
