import Link from 'next/link'
import { WEAVE_ECOSYSTEM_ENTRANCES } from '@/lib/weave-ecosystem-apps'

/** These opens stay inside the same company origin. Installation is optional. */
export function WeaveAppLinks({current,className=''}:{current:'weave'|'carrier'|'system-switch'|'system-store';className?:string}){
  return <nav aria-label="Weave ecosystem apps" data-weave-ecosystem-links className={'flex flex-wrap items-center gap-2 '+className}>
    {WEAVE_ECOSYSTEM_ENTRANCES.map(app=><Link key={app.slug} href={app.startUrl} prefetch={false} aria-current={current===app.slug?'page':undefined}
      className={'inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold '+(current===app.slug?'border-current':'border-current/30')}>
      {app.name}
    </Link>)}
  </nav>
}
