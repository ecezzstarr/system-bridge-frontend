'use client'

import Link from 'next/link'
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Building2, FolderOpen, Globe2, Sparkles } from 'lucide-react'
import { useAuth } from '@/lib/auth-provider'
import { companyGroundsDirectory, WEAVE_PARTICIPATION_ROLES } from '@/lib/weave-company-grounds-directory'
import { COMPANY_LOOP_THREE_HOST, COMPANY_LOOP_THREE_TITLE } from '@/lib/company-loop-two'
import { activeFlameEventName, useActiveFlameEvent } from '@/components/events/use-active-flame-event'
import styles from './professional-homepage.module.css'

const roleCopy = {
  bridger: { description: 'Online jobs and business connections.', icon: Globe2 },
  agent: { description: 'Products, services and physical jobs.', icon: BriefcaseBusiness },
  client: { description: 'Build and operate your own business.', icon: FolderOpen },
  admin: { description: 'Company operations and oversight.', icon: Building2 },
} as const

export function ProfessionalHomepage() {
  const { user, isInitialized } = useAuth()
  const { department, links } = companyGroundsDirectory(isInitialized ? user?.role : undefined)
  const event = useActiveFlameEvent()
  const eventHref = links.find(item => item.id === 'events')?.href ?? '/flame-event'
  const paradeOpen = event === 'self-upliftment'
  return <main className={styles.home} data-weave-professional-home="true">
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" prefetch={false} className={styles.brand}>
          <img src="/icon.svg?v=4" width={40} height={40} alt="" />
          <span>Weave of Presence <small>Ltd</small></span>
        </Link>
        <nav className={styles.nav} aria-label="Company navigation">
          <Link href="/company-overview" prefetch={false}>Company</Link>
          <Link href="/market" prefetch={false}>Market</Link>
          <Link href="/system-store" prefetch={false}>Systems</Link>
        </nav>
        <details className={styles.menu}>
          <summary>Menu</summary>
          <nav aria-label="More company destinations">
            <Link href="/company-overview" prefetch={false}>About Weave</Link>
            <Link href="/market" prefetch={false}>Customer Market</Link>
            <Link href="/system-store" prefetch={false}>System Store</Link>
            <Link href="/system-switch/app" prefetch={false}>System Switch</Link>
            <Link href="/lifestyle" prefetch={false}>Lifestyle</Link>
            <Link href="/carrier" prefetch={false}>Carrier</Link>
            <Link href="/reach-delivery" prefetch={false}>Services</Link>
            <Link href="/support" prefetch={false}>Support</Link>
            <Link href="/download" prefetch={false}>Install Weave</Link>
          </nav>
        </details>
      </div>
    </header>
    <div className={styles.content}>
      <section className={styles.hero} aria-labelledby="weave-home-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Digital infrastructure. Real-world operations.</p>
          <h1 id="weave-home-title">Build a business.<br />Find meaningful work.</h1>
          <p className={styles.description}>Create and operate your enterprise, connect with customers, and take part in Weave’s working ecosystem.</p>
          <div className={styles.actions}>
            <Link href="/file-folder" data-buy-file-folder prefetch={false} className={styles.primary}>Buy a File Folder <ArrowRight size={18} aria-hidden /></Link>
            <Link href="/file-folder-preview" prefetch={false} className={styles.secondary}>Explore File Folders <ArrowUpRight size={17} aria-hidden /></Link>
          </div>
          <nav className={styles.access} aria-label="Account access">
            {department ? <>
              <Link href={department.href} prefetch={false}>{department.title} <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/flame" prefetch={false}>Open Flame</Link>
            </> : <>
              <Link href="/login" prefetch={false}>Staff access <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/client/login" prefetch={false}>Client access <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/client/register" prefetch={false}>Register with a File Number</Link>
            </>}
          </nav>
        </div>
        <div className={styles.signature} data-home-signature aria-hidden="true">
          <div className={styles.inlay}>
            <img src="/icon.svg?v=4" width={164} height={164} alt="" />
            <span>WEAVE OF PRESENCE</span>
            <small>System Switch · Bridge of Radiance</small>
          </div>
        </div>
      </section>
      <section className={styles.departments} aria-labelledby="weave-departments-title" data-weave-participation-guide>
        <div className={styles.sectionHeading}>
          <h2 id="weave-departments-title">Find your place</h2>
          <Link href="/company-overview#department-guide" prefetch={false}>About our departments <ArrowUpRight aria-hidden size={15}/></Link>
        </div>
        <ul className={styles.departmentList}>
          {WEAVE_PARTICIPATION_ROLES.map(role => {
            const { description, icon: Icon } = roleCopy[role.role]
            return <li key={role.role}>
              {department ? <div className={styles.roleItem}>
                <Icon size={21} strokeWidth={1.6} aria-hidden />
                <div><h3>{role.departmentLabel}</h3><p>{description}</p></div>
              </div> : <Link href={role.href} prefetch={false} className={styles.roleItem}>
                <Icon size={21} strokeWidth={1.6} aria-hidden />
                <div><h3>{role.departmentLabel}</h3><p>{description}</p></div>
                <ArrowRight size={17} aria-hidden className={styles.roleArrow}/>
              </Link>}
            </li>
          })}
        </ul>
        {!department && <p className={styles.note}>Staff participation does not guarantee jobs or earnings. Company positions require authorization.</p>}
      </section>
      <section className={styles.events} aria-label="Company events">
        <Link href={eventHref} prefetch={false} className={styles.eventCurrent}>
          <Sparkles size={19} aria-hidden/><span>Company events <strong>{activeFlameEventName[event]}</strong></span><ArrowRight size={16} aria-hidden />
        </Link>
        <Link data-loop-three-entry href={paradeOpen ? eventHref : '/company-overview#loop-3'} prefetch={false} className={styles.eventNext}>
          <span><strong>Loop 3 · {COMPANY_LOOP_THREE_TITLE}</strong><small>{paradeOpen ? 'Now open' : 'Opening March 1, 2027'} · {COMPANY_LOOP_THREE_HOST}</small></span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      </section>
    </div>
    <footer className={styles.footer}>
      <span>Weave of Presence Ltd</span>
      <nav aria-label="Public links">
        <Link href="/market" prefetch={false}>Customer Market</Link>
        <Link href="/system-store" prefetch={false}>System Store</Link>
        <Link href="/lifestyle" prefetch={false}>Lifestyle</Link>
        <Link href="/carrier" prefetch={false}>Carrier</Link>
        <Link href="/download" prefetch={false}>Install Weave</Link>
        <Link href="/support" prefetch={false}>Support</Link>
        <Link href="/terms" prefetch={false}>Terms</Link>
        <Link href="/privacy" prefetch={false}>Privacy</Link>
      </nav>
    </footer>
  </main>
}
