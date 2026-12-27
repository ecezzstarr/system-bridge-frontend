'use client'

import type { ReactNode } from 'react'
import { COMPANY_LOOP_THREE_HOST } from '@/lib/company-loop-two'
import { RiverPanorama } from './river-panorama'
import type { EventRole } from '@/lib/weave-event'
import styles from './riverfront.module.css'
import {activeFlameEventName,useActiveFlameEvent} from './use-active-flame-event'

const halls = {
  bridger: { name: 'Hope', work: 'Bridgers reach new prospects through Social Studio and Prospect Market. With consent, Bridge AI helps a prospect explore a File Folder. Once employed, a Bridger amplifies the Client’s business and directs buyers to their Customer Door.' },
  client: { name: 'Dream Lovely', work: 'The Client owns the File Folder and decides what to build. From the estate, the owner can employ Bridgers and skilled Agents as Legions and open a Customer Door to the market.' },
  agent: { name: 'Stability', work: 'Skilled Agents turn a Client’s design into a product, fulfil customer orders and distribute the finished work. What they learn from customers returns to the owner.' },
  admin: { name: 'Administrations', work: 'A Time brings people together through events and workshops. Administrations reviews verified activity so the owner can see what sold, where costs arose and what to improve in the next movement.' },
} satisfies Record<EventRole, {name:string; work:string}>

export function Riverfront({role, children}:{role?:EventRole; children:ReactNode}) {
  const event=useActiveFlameEvent()
  const name=activeFlameEventName[event]
  return <section className={styles.riverfront} aria-label={name+' event grounds'}>
    <header className={styles.heading}>
      <p>{event==='country-formation'?'Country Event · Company Loop 2':event==='burning-river'?'Flame Event · Company Loop 1':event==='self-upliftment'?'Individual Event · Company Loop 3':'Weave · Flame Event'}</p>
      <h1>{name}</h1>
      {event==='country-formation'&&<span>Hosted by Rain and Dance</span>}
      {event==='self-upliftment'&&<span>Hosted by {COMPANY_LOOP_THREE_HOST}</span>}
      {event==='burning-river'&&<span>Hosted by Sunshine: Mechanized Wealth</span>}
    </header>
    {event==='burning-river'&&<RiverPanorama />}
    <div className={styles.detail}>
      {role && <div>
        <h2>{halls[role].name}</h2>
        <p>{halls[role].work}</p>
        {role === 'bridger' && event==='burning-river' && <p><strong>Individual event target</strong> · 70,000 USDT in verified File Folder sales across all tiers.</p>}
      </div>}
      {children}
    </div>
  </section>
}
