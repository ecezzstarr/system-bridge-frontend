'use client'

import type { ReactNode } from 'react'
import {useActiveFlameEvent} from './use-active-flame-event'

import { Riverfront } from './riverfront'
import { BurningRiverLiveWorld } from './burning-river-live-world'
import { CountryFormationEntrance } from './country-formation-entrance'

import Link from 'next/link'
import { ArrowRight, Orbit } from 'lucide-react'
import type { EventRole } from '@/lib/weave-event'
import { FlameEventRiverField } from '@/components/events/flame-event-river-field'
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
  role, children,
}: {
  role: EventRole
  children?: ReactNode
  context?: { label: string; value: string | number }[]
}) {
  const switchHref = role === 'client' ? '/client/system-switch?view=shared' : '/system-switch'
  const departmentWorld = ROLE_DEPARTMENT_WORLD[role]
  // Keep the role workspace separate from the shared world crossing.
  const workspaceHref = departmentWorld.href
  const event=useActiveFlameEvent()
  if(event==='country-formation'||event==='self-upliftment')return <section data-flame-event-compact-entrance="true">
    <BurningRiverLiveWorld role={role} eventGround={event} />
  </section>
  if(event==='pending')return <section data-flame-event-compact-entrance="true">
    <CountryFormationEntrance workspaceHref={workspaceHref} pending={event==='pending'} />
  </section>

  return (
    <section
      className="weave-operating-environment relative isolate w-full min-h-[85svh] overflow-hidden bg-[#06101c] text-white"
      data-loop-one-environment="burning-river"
      data-weave-environment="flame-event-loop-one"
      data-flame-event-compact-entrance="true"
    >
      <FlameEventRiverField />
      <div className="relative z-10">
        <Riverfront role={role}>
          <Link href={departmentWorld.href} data-flame-event-department-world={role}
            data-flame-event-own-world-entry={role} aria-label={'Enter '+departmentWorld.label}>
            Enter {departmentWorld.department} <ArrowRight size={18} aria-hidden="true"/>
          </Link>
        </Riverfront>
        <nav
          aria-label="Department work and System Switch"
          data-flame-event-staff-flow="role-directed"
          className="weave-work-entrances"
        >
          {ROLE_WORK_ENTRANCES[role].map(action => (
            <Link
              key={action.href}
              href={action.href}
              className="weave-work-door"
            >
              <span className="min-w-0">
                <span className="weave-door-title">{action.label}</span>
                <span className="weave-door-detail">{action.detail}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          ))}
          <Link
            href={switchHref}
            data-flame-event-system-switch-entry="true"
            className="weave-work-door"
          >
            System Switch · Bridge of Radiance
            <Orbit className="h-5 w-5 shrink-0" />
          </Link>
        </nav>
        <Link href="/company-grounds" className="mx-4 my-2 inline-flex min-h-11 items-center text-sm font-semibold text-amber-100 underline">Explore Company Grounds</Link>
        <BurningRiverOfficialGateway staff staffHref={switchHref} />
        {children}
      </div>
    </section>
  )
}
