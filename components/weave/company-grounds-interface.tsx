'use client'

import Link from 'next/link'
import { ArrowDownToLine, ArrowRight, Boxes, Building2, CircleHelp, Flame, Folder, PlayCircle, Search, Sparkles, UserRound } from 'lucide-react'
import { useId, useState } from 'react'
import { useActiveFlameEvent } from '@/components/events/use-active-flame-event'
import { COMPANY_LOOP_THREE_HOST, COMPANY_LOOP_THREE_TITLE } from '@/lib/company-loop-two'
import { useAuth } from '@/lib/auth-provider'
import { companyGroundsDirectory, findCompanyGroundsLinks, WEAVE_PARTICIPATION_ROLES, type GroundsLink } from '@/lib/weave-company-grounds-directory'
import { WeaveAppLinks } from './eco-app-links'
import styles from './company-grounds-interface.module.css'

const icons = { department:Building2, flame:Flame, staff:UserRound, client:UserRound, file:Folder, 'buy-file':Folder, events:Sparkles, store:Boxes, market:Boxes, movies:PlayCircle, help:CircleHelp, install:ArrowDownToLine, world:Building2, company:Building2 } as const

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
  const companyEvent=useActiveFlameEvent()
  const paradeOpen=companyEvent==='self-upliftment'
  const paradeHref=user?.role==='client'?'/client/event':['admin','agent','bridger'].includes(user?.role||'')?'/event':'/flame-event'
  const {links,department}=companyGroundsDirectory(isInitialized?user?.role:undefined)
  const [query,setQuery]=useState('')
  const searchId=useId()
  const resultsId=useId()
  const searching=Boolean(query.trim())
  const shown=searching?findCompanyGroundsLinks(links,query):links.slice(0,4)
  const rail=links.filter(item=>['flame','events','buy-file','movies','switch','lifestyle','market','store','help','install','world','company'].includes(item.id))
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
        <p className={styles.intro}>Weave connects the people who build businesses, establish opportunities online, carry out work in person and coordinate company operations.{' '}
          <Link href="/company-overview" prefetch={false} className="font-bold underline underline-offset-4">See how we work together</Link></p>
        <Link data-buy-file-folder href="/file-folder" prefetch={false} className={styles.enterWorld}><Folder aria-hidden size={19}/> Buy a File Folder <ArrowRight aria-hidden size={17}/></Link>
        <Link data-loop-three-entry href={paradeOpen?paradeHref:'/company-overview#loop-3'} prefetch={false} className={styles.paradeNotice}>
          <Sparkles size={19} aria-hidden/><span><strong>{paradeOpen?'Company Loop 3 · Now open':'Company Loop 3 · Opening March 1, 2027'} · {COMPANY_LOOP_THREE_TITLE}</strong><small>Hosted by {COMPANY_LOOP_THREE_HOST}</small></span><ArrowRight size={17} aria-hidden/>
        </Link>
        <div className="mt-3 mb-4"><p className="mb-2 text-sm font-semibold">One installation opens all of Weave.</p><WeaveAppLinks current="weave"/></div>
        {isInitialized&&!user&&<section id="choose-department" className={styles.participation} aria-label="Choose your department" data-weave-participation-guide>
          <header><h2>Where do you want to participate?</h2><p>Choose the kind of work or business that fits you. Check the entry requirements before accepting any work.</p><a href={'#'+resultsId} className={styles.roleAction}>Already registered? Go to sign in</a></header>
          <ul className={styles.roleChoices}>{WEAVE_PARTICIPATION_ROLES.map(role=><li key={role.role}>
            <p className={styles.roleName}>{role.departmentLabel}</p>
            <p className={styles.rolePurpose}>{role.purpose}</p>
            <p className={styles.roleStep}>{role.step}</p>
            <Link href={role.href} prefetch={false} className={styles.roleAction}>{role.action}<ArrowRight aria-hidden size={16}/></Link>
          </li>)}</ul>
          <p className={styles.participationNote}>Joining as staff does not guarantee jobs, salary or earnings. Client employment through Lifestyle and Legion is a separate agreement.</p>
        </section>}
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
