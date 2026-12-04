'use client'

import type { ReactNode } from 'react'

import Link from 'next/link'
import { Menu } from 'lucide-react'
import type { EventRole } from '@/lib/weave-event'

import { BurningRiverOfficialGateway } from '@/components/events/burning-river-official-gateway'

/**
 * Each position receives its own world on the SAME Company Loop 1 ground.
 * These are real existing role worlds, not copies or public File Folders.
 * A participant never receives a different department's entrance.
 */
const ROLE_DEPARTMENT_WORLD: Record<EventRole,{label:string;department:string;detail:string;href:string}>={
  admin:{label:'Administrations World',department:'Administrations · A Time',detail:'Enter your Administrations districts, workrooms, oversight and company operations.',href:'/admin/dashboard'},
  agent:{label:'Agent World',department:'Stability',detail:'Enter your Agent districts, supply operations, company work and participation.',href:'/agent/dashboard'},
  bridger:{label:'Bridger World',department:'Hope',detail:'Enter your Bridger districts, prospects, Bridge AI and Client assistance.',href:'/bridger/dashboard'},
  client:{label:'Client World',department:'Dream Lovely',detail:'Enter your Client world, File Folder work and enterprise participation.',href:'/client/dashboard'},
}

/**
 * The event is a place people enter, not a second information dashboard.
 * Actual work stays in its owning department and the System Switch crossing.
 */
const ROLE_WORK_ENTRANCES: Record<EventRole, { label: string; detail: string; href: string }[]> = {
  admin: [
    { label: 'Administrations Work', detail: 'People, approvals and operating systems.', href: '/admin/control-center' },
    { label: 'Staff Applications', detail: 'Review company employment.', href: '/admin/employment-applications' },
    { label: 'Flame Event Control', detail: 'Operate the event.', href: '/admin/flame-event' },
    { label: 'Staff Communications', detail: 'Reach the four positions.', href: '/communications' },
  ],
  agent: [
    { label: 'Agent Work · Stability', detail: 'Stock, customers and commissions.', href: '/agent/work' },
    { label: 'My Staff Workspace', detail: 'Jobs, teams and assignments.', href: '/weave/lifestyles/work' },
    { label: 'Team Communications', detail: 'Reach the team.', href: '/communications' },
    { label: 'Distribution Route', detail: 'Supply outlets and customers.', href: '/agent/distribution' },
  ],
  bridger: [
    { label: 'Hope · Prospect Work', detail: 'Prospects and responses.', href: '/weave/market/prospects' },
    { label: 'My Staff Workspace', detail: 'Jobs, teams and assignments.', href: '/weave/lifestyles/work' },
    { label: 'Bridge AI Assistance', detail: 'Support Client File Folders.', href: '/bridger/bridge-ai' },
    { label: 'Team Communications', detail: 'Reach the team.', href: '/communications' },
  ],
  client: [
    { label: 'My File Folder', detail: 'Build and operate your systems.', href: '/client/system-switch' },
    { label: 'Your Bridger', detail: 'Reach your Bridger.', href: '/client/chat/bridger' },
    { label: 'Notifications', detail: 'Read company messages.', href: '/notifications' },
  ],
}

export default function PositionEventWorld({
  role,
  children,
}: {
  role: EventRole
  children?: ReactNode
  context?: { label: string; value: string | number }[]
}) {
  const switchHref = role === 'client' ? '/client/system-switch?view=shared' : '/system-switch'
  const departmentWorld = ROLE_DEPARTMENT_WORLD[role]

  return (
    <section className="relative isolate w-full" data-flame-event-compact-entrance="true">
      <BurningRiverOfficialGateway staff staffHref={switchHref} />
      <details className="absolute right-2 top-2 z-20 max-w-[calc(100%-1rem)] text-white">
        <summary aria-label="Department navigation" title="Department navigation"
          className="ml-auto grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full bg-slate-950/85 focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
          <Menu aria-hidden="true" size={20}/>
        </summary>
        <nav aria-label="Department navigation" data-flame-event-staff-flow="role-directed"
          className="mt-1 grid max-h-[65svh] overflow-y-auto rounded-lg bg-slate-950 p-2 text-sm shadow-lg [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:px-3 [&_a:hover]:underline">
          <Link href={departmentWorld.href} data-flame-event-own-world-entry={role}>{departmentWorld.department}</Link>
          {ROLE_WORK_ENTRANCES[role].map(action => <Link key={action.href} href={action.href}>{action.label}</Link>)}
          <Link href={switchHref} data-flame-event-system-switch-entry="true">System Switch</Link>
          <Link href="/company-grounds">Company Grounds</Link>
          {children}
        </nav>
      </details>
    </section>
  )
}
