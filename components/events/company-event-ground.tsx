'use client'

import Link from 'next/link'
import { ArrowUpRight, BriefcaseBusiness, Castle, Compass, Store } from 'lucide-react'
import styles from './company-event-ground.module.css'

export type CurrentCompanyEvent = 'country-formation' | 'self-upliftment'
export type GroundRole = 'visitor' | 'admin' | 'agent' | 'bridger' | 'client'

export const COMPANY_GROUND_DEPARTMENTS = [
  { role:'bridger', name:'Hope', href:'/bridger/dashboard', guest:'/login' },
  { role:'agent', name:'Stability', href:'/agent/dashboard', guest:'/login' },
  { role:'client', name:'Dream Lovely', href:'/client/dashboard', guest:'/client/login' },
  { role:'admin', name:'A Time', href:'/admin/dashboard', guest:'/login?portal=admin' },
] as const
export const COMPANY_GROUND_LOOPS = [
  { id:'burning-river', name:'Burning River' },
  { id:'country-formation', name:'Country Formation' },
  { id:'self-upliftment', name:'Self-upliftment' },
] as const

export function CompanyGroundWorkspace({ role }: { role: GroundRole }) {
  const own = COMPANY_GROUND_DEPARTMENTS.find(department => department.role === role)
  return <Link href={own?.href ?? '/login'} prefetch={false}
    data-country-event-entrance="workspace" className={styles.workspace}>
    <BriefcaseBusiness size={17} aria-hidden="true" /> {own ? 'Open workspace' : 'Staff sign-in'}
  </Link>
}

export function CompanyEventGround({ event, role, owner, notice, count, status, carrierCode, returnHref, onExplore, onDomains, onCustomers }: {
  event:CurrentCompanyEvent; role:GroundRole; owner:boolean; notice:string; count:number;
  status:'loading'|'ready'|'unavailable'; carrierCode?:string|null; returnHref?:string;
  onExplore:()=>void; onDomains:()=>void; onCustomers:()=>void
}) {
  const active = COMPANY_GROUND_LOOPS.findIndex(loop => loop.id===event)
  return <div className={styles.ground} data-company-ground-fallback={event}>
    <header className={styles.header}>
      <div><p>Weave of Presence Ltd · Loop {active+1}</p><h1>{COMPANY_GROUND_LOOPS[active].name}</h1></div>
      <CompanyGroundWorkspace role={role} />
    </header>
    <div className={styles.map} aria-label="Company map">
      <svg viewBox="0 0 680 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={styles.terrain}>
        <defs>
          <linearGradient id="ground-soil" x2="0" y2="1"><stop stopColor="#b8bb9d"/><stop offset="1" stopColor="#527066"/></linearGradient>
          <linearGradient id="ground-water" x2="1" y2="0"><stop stopColor="#183c49"/><stop offset=".58" stopColor="#469196"/><stop offset="1" stopColor="#193d46"/></linearGradient>
          <pattern id="ground-grain" width="17" height="19" patternUnits="userSpaceOnUse"><path d="M2 4l3-1m7 8 2 1M5 16l1-2" stroke="#091e1b" strokeOpacity=".16" strokeLinecap="round"/></pattern>
        </defs>
        <path fill="url(#ground-soil)" d="M0 0h680v390H0z"/>
        <path fill="url(#ground-grain)" d="M0 0h680v390H0z"/>
        <g fill="none" stroke="#e8d9ac" strokeOpacity=".37">
          <path d="M-10 74Q75 8 205 38t77 81Q177 57-10 129M-10 151q178-82 295-12M-10 180q142-56 257-39M460 18q128 69 230 31m-232 1q121 68 235 38m-262 1q145 68 260 33M433 325q118-61 261-32m-273 61q153-53 272-25m-267 53q149-52 262-21"/>
        </g>
        <path d="M351-20c-82 87 9 120-10 185s-137 123-97 240" fill="none" stroke="#ead4a2" strokeWidth="90" opacity=".68"/>
        <path d="M351-20c-82 87 9 120-10 185s-137 123-97 240" fill="none" stroke="url(#ground-water)" strokeWidth="72"/>
        <path d="M351-20c-82 87 9 120-10 185s-137 123-97 240" fill="none" stroke="#b6ded1" strokeWidth="1.8" strokeDasharray="18 7" opacity=".62"/>
        <g fill="none" strokeLinecap="round">
          <path d="M108 104q43 114 139 95h181q68 0 156-84M101 292q71-61 145-93m182 0q80 12 140 83" stroke="#485850" strokeWidth="18"/>
          <path d="M108 104q43 114 139 95h181q68 0 156-84M101 292q71-61 145-93m182 0q80 12 140 83" stroke="#dec998" strokeWidth="11"/>
          <path d="M256 199h162" stroke="#2e3027" strokeWidth="32"/>
          <path d="M258 199h158" stroke="#c19a57" strokeWidth="27"/>
          <path d="M258 199h158" stroke="#f3e3bd" strokeWidth="16"/>
        </g>
        <g fill="#f4dfb0" stroke="#544534" strokeWidth="2">
          <path d="M105 91l41-19 48 20-38 23Z"/><path d="M105 91v27l51 22v-25" fill="#b38c59"/><path d="M156 115v25l38-23V92" fill="#dbbb82"/>
          <path d="M468 85l57-22 53 28-56 23Z"/><path d="M468 85v35l54 26v-32" fill="#ad8657"/><path d="M522 114v32l56-24V91" fill="#dac08e"/>
          <path d="M97 266l42-22 50 19-44 26Z"/><path d="M97 266v24l48 25v-26" fill="#8c8166"/><path d="M145 289v26l44-23v-29" fill="#c6b482"/>
          <path d="M429 268l58-32 71 26-53 38Z"/><path d="M429 268v29l76 36v-33" fill="#6d6651"/><path d="M505 300v33l53-39v-32" fill="#c19b58"/>
        </g>
      </svg>
      <CompanyGroundDepartments role={role} />
      <CompanyGroundTimeline event={event} />
    </div>
    <nav aria-label="Open World entrances" className={styles.entrances}>
      <button type="button" data-country-event-entrance="event" onClick={onExplore}><Compass size={17} aria-hidden="true" />Explore 3D</button>
      <button type="button" onClick={onDomains}><Castle size={17} aria-hidden="true" />Client estates</button>
      <button type="button" data-country-event-entrance="customer" onClick={onCustomers}><Store size={17} aria-hidden="true" />Customer Doors</button>
      {owner&&role==='client'&&<Link href="/client/system-switch" prefetch={false} data-ground-private-estate>My private File Folder</Link>}
      <Link href={returnHref ?? "/"} prefetch={false}>{returnHref ? "System Switch" : "Company home"}</Link>
      {carrierCode&&<Link href={'/carrier/food/'+encodeURIComponent(carrierCode)+'?checkout=1'} prefetch={false}>Return to your Agent</Link>}
    </nav>
    <p role="status" className={styles.status}>{notice || (status==='loading'?'Connecting to the shared world…':status==='unavailable'?'Client estate feed unavailable. Company entrances still work.':count+' verified Client estates in this map area.')}</p>
  </div>
}

export function CompanyGroundTimeline({event}:{event:CurrentCompanyEvent}) {
  const active=COMPANY_GROUND_LOOPS.findIndex(loop=>loop.id===event)
  return <div className={styles.sign} aria-label="Company loop timeline">
    <ol>{COMPANY_GROUND_LOOPS.map((loop,index)=><li key={loop.id} aria-current={index===active?'step':undefined}>
      <small>{index<active?'Before':index===active?'Now':'Next'}</small>{loop.name}
    </li>)}</ol>
  </div>
}

/** Keep role doors in the document flow, independently of projected WebGL labels. */
export function CompanyGroundDepartments({role,world=false}:{role:GroundRole;world?:boolean}) {
  return <nav className={world ? styles.worldDepartments : styles.departments} aria-label="Company buildings">
        {COMPANY_GROUND_DEPARTMENTS.map(department => {
          const own = department.role===role
          const allowed = own || role==='visitor'
          return allowed
            ? <Link key={department.role} href={own?department.href:department.guest} prefetch={false}
                data-ground-building={department.role} className={styles.door}>{department.name}<ArrowUpRight size={15} aria-hidden="true" /></Link>
            : <span key={department.role} data-ground-building={department.role} className={styles.locked}>{department.name}<small>Department access</small></span>
        })}
      </nav>
}
