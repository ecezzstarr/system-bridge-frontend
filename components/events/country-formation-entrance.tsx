import Link from 'next/link'
import { ArrowRight, BriefcaseBusiness, Globe2, Store } from 'lucide-react'
import { ONE_NIGERIAN_LOOP } from '@/lib/company-loop-two'
import styles from '@/components/weave/company-grounds-interface.module.css'
import entrance from './country-formation-entrance.module.css'

const date = new Intl.DateTimeFormat('en-GB', { day:'numeric', month:'long', year:'numeric', timeZone:'Africa/Lagos' })

export function CountryFormationEntrance({
  workspaceHref, carrierCode, pending = false,
}: { workspaceHref?:string; carrierCode?:string|null; pending?:boolean }) {
  const carrier = carrierCode ? encodeURIComponent(carrierCode) : null
  const world = '/system-switch/world' + (carrier ? '?carrier=' + carrier : '')
  const links = [
    { id:'workspace', href:workspaceHref ?? '/login', label:workspaceHref ? 'Open workspace' : 'Staff sign-in', Icon:BriefcaseBusiness },
    { id:'event', href:world, label:'Enter the event', Icon:Globe2 },
    { id:'customer', href:world+'#domains', label:'Customer Doors', Icon:Store },
  ]
  return (
    <section className={styles.shell + ' ' + entrance.shell + (workspaceHref ? '' : ' ' + entrance.public)} data-loop-two-event-design aria-labelledby="country-formation-title">
      <div className={styles.room + ' ' + entrance.room}>
        <div className={styles.center + ' ' + entrance.center}>
          <p className={styles.location}>{pending ? 'Weave of Presence Ltd' : 'Weave of Presence Ltd · Company Loop 2'}</p>
          <h1 id="country-formation-title">{pending ? 'Event Ground' : ONE_NIGERIAN_LOOP.name}</h1>
          {!pending && (
            <p className={styles.intro}>Hosted by Rain and Dance<br/>
              <time dateTime={ONE_NIGERIAN_LOOP.startsAt}>{date.format(new Date(ONE_NIGERIAN_LOOP.startsAt))}</time>
              {' to '}
              <time dateTime={ONE_NIGERIAN_LOOP.endsAt}>{date.format(new Date(ONE_NIGERIAN_LOOP.endsAt))}</time>
            </p>
          )}
          <nav aria-label="Event entrances">
            <ul className={styles.destinations}>
              {links.map(({id,href,label,Icon}) => (
                <li key={id}>
                  <Link href={href} prefetch={false} data-country-event-entrance={id}
                    className={styles.destination + (id==='workspace' && workspaceHref ? ' ' + entrance.primary : '')}>
                    <Icon aria-hidden size={19} strokeWidth={1.65}/>
                    <strong>{label}</strong>
                    <ArrowRight aria-hidden size={17}/>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className={styles.next}>
            <Link href="/" prefetch={false}>Company Grounds</Link>
            {carrier && <>{' · '}<Link href={'/carrier/food/'+carrier+'?checkout=1'} prefetch={false}>Return to your Agent</Link></>}
          </p>
        </div>
      </div>
    </section>
  )
}
