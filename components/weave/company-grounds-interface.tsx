'use client'

import Link from 'next/link'
import { ArrowDownToLine, ArrowRight, Boxes, Building2, CircleHelp, Flame, Folder, Search, Sparkles, UserRound } from 'lucide-react'
import { useId, useState } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { companyGroundsDirectory, findCompanyGroundsLinks, type GroundsLink } from '@/lib/weave-company-grounds-directory'
import styles from './company-grounds-interface.module.css'

const icons = { department:Building2, flame:Flame, staff:UserRound, client:UserRound, file:Folder, events:Sparkles, store:Boxes, market:Boxes, help:CircleHelp, install:ArrowDownToLine, world:Building2, company:Building2 } as const

function DirectoryLink({ item, simple }: { item: GroundsLink; simple?: boolean }) {
  const Icon = icons[item.id as keyof typeof icons] ?? ArrowRight
  return <Link href={item.href} prefetch={false} className={simple ? styles.sideLink : styles.destination}>
    <Icon aria-hidden size={19} strokeWidth={1.65}/>
    <span><strong>{item.title}</strong>{!simple&&<span>{item.description}</span>}</span>
    {!simple&&<ArrowRight aria-hidden size={17}/>}
  </Link>
}

export function CompanyGroundsInterface({onOpenWorld}:{onOpenWorld?:()=>void}) {
  const {user,isInitialized}=useAuth()
  const {links,department}=companyGroundsDirectory(isInitialized?user?.role:undefined)
  const [query,setQuery]=useState('')
  const searchId=useId()
  const resultsId=useId()
  const searching=Boolean(query.trim())
  const shown=searching?findCompanyGroundsLinks(links,query):links.slice(0,4)
  const rail=links.filter(item=>['flame','events','market','store','help','install','world','company'].includes(item.id))
  return <main className={styles.shell} data-weave-company-home="company-grounds" data-weave-native-grounds>
    <aside className={styles.rail}>
      <Link href="/" prefetch={false} className={styles.brand} aria-label="Weave of Presence Ltd home">
        <img src="/icon.svg?v=4" width={40} height={40} alt=""/>
        <span><strong>Weave of Presence</strong><small>Company Grounds</small></span>
      </Link>
      <nav className={styles.desktopNav} aria-label="Company navigation">{rail.map(item=><DirectoryLink key={item.id} item={item} simple/>)}</nav>
      <details className={styles.mobileNav}>
        <summary>Menu</summary>
        <nav aria-label="Company navigation">{rail.map(item=><DirectoryLink key={item.id} item={item} simple/>)}</nav>
      </details>
      <Link href="/company" prefetch={false} className={styles.legal}>Weave of Presence Ltd</Link>
    </aside>
    <div className={styles.room}>
      <div className={styles.center}>
        <p className={styles.location}>{department ? department.title+' · Company Grounds' : 'Weave of Presence Ltd · Online address'}</p>
        <h1>Company Grounds</h1>
        <p className={styles.intro}>Clients build businesses in Dream Lovely. Hope’s Bridgers work online. Stability’s Agents carry out physical work, commerce and distribution. A Time coordinates company operations.{' '}
          <Link href="/company-overview" prefetch={false} className="font-bold underline underline-offset-4">See how we work together</Link></p>
        {onOpenWorld&&<button type="button" className={styles.enterWorld} onClick={onOpenWorld}><Building2 aria-hidden size={19}/> Enter Company Grounds in 3D <ArrowRight aria-hidden size={17}/></button>}
        <div className={styles.find}>
          <Search aria-hidden size={21} strokeWidth={1.65}/>
          <label htmlFor={searchId} className="sr-only">Find a place in Weave</label>
          <input id={searchId} type="search" autoComplete="off" value={query} onChange={event=>setQuery(event.target.value)}
            placeholder="Find a place in Weave" aria-controls={resultsId} maxLength={80}/>
          {searching&&<button type="button" onClick={()=>setQuery('')}>Clear</button>}
        </div>
        <section id={resultsId} aria-label={searching?'Search results':'Start here'}>
          <p className="sr-only" aria-live="polite">{searching?shown.length+' destinations found':''}</p>
          <ul className={styles.destinations}>{shown.map(item=><li key={item.id}><DirectoryLink item={item}/></li>)}</ul>
          {searching&&!shown.length&&<p className={styles.empty}>No destinations match. Try “File Folder”, “Store”, or “Support”.</p>}
        </section>
        {isInitialized&&!user&&<p className={styles.next}>New to Weave? <Link href="/register" prefetch={false}>Register as staff</Link> <span aria-hidden>·</span> <Link href="/client/register" prefetch={false}>Register with a File Number</Link></p>}
      </div>
    </div>
  </main>
}
