'use client'

import Link from 'next/link'
import { departmentNames, firstWorkshops } from '@/lib/department-buildings'
import { workshopArt } from '@/lib/workshop-art'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { weavePageCopyForPath } from '@/lib/weave-page-directory'
import { isFlameEventVisualRoute } from '@/lib/weave-visual-theme'
import { WeaveExistingPageImage } from '@/components/world/weave-existing-page-image'
import styles from './department-building-interior.module.css'
import { workshopDocumentationForPath } from '@/lib/flame-teaching'
import { roleOperatingGuideForPath } from '@/lib/weave-loading-guidance'

const ownWorlds = new Set(['/client', '/client/login', '/client/register', '/client/pro-verification',
  '/client/pro-activation', '/client/system-switch', '/client/website-studio', '/system-switch/world', '/weave/lifestyles/legion',
  '/weave/lifestyles/pro-regional-manager/workspace'])

export function DepartmentBuildingInterior({ children }: { children: ReactNode }) {
  const path = usePathname() || '/'
  const { user } = useAuth()
  const role = user?.role
  if(path==='/wallet/deposit-withdraw')return <>{children}</>
  if (!(role === 'bridger' || role === 'agent' || role === 'client' || role === 'admin') ||
      path === '/' + role + '/dashboard' || ownWorlds.has(path) || isFlameEventVisualRoute(path)) {
    return <><WeaveExistingPageImage />{children}</>
  }

  const step = Object.values(firstWorkshops).flat().find(workshop => workshop.href === path)
  const copy = weavePageCopyForPath(path)
  const name = step?.name ?? copy?.title ?? path.split('/').filter(Boolean).at(-1)?.replace(/-/g, ' ') ?? 'Workshop'
  const purpose = step?.action ?? copy?.purpose
  const document = workshopDocumentationForPath(path)
  const guide = roleOperatingGuideForPath(role,path)

  return <section className={styles.interior} aria-label={name + ' building'} data-weave-workspace-standard="workshop">
    <nav className={styles.threshold} aria-label="Workshop location">
      <Link href={'/' + role + '/dashboard'}>{departmentNames[role]}</Link>
      <span aria-hidden="true">›</span><span aria-current="page" className={styles.current}>{name}</span>
      <a href="#workshop-desk" className={styles.skip}>Work desk</a>
    </nav>
    <div className={styles.workroom}>
      <div className={styles.desk} id="workshop-desk" tabIndex={-1}>
        {path!=='/flame'&&(document||copy||step)&&<details className="weave-company-disclosure weave-company-disclosure--inline" data-weave-company-ui="disclosure" data-weave-workshop-documentation="true">
          <summary className="cursor-pointer text-sm font-semibold">Workshop guide</summary>
          <div className="mt-3 space-y-3 text-sm leading-6">
            <h2 className="font-semibold">{document?.title||name}</h2>
            <div className={styles.guideIntro}>
              <img data-weave-workshop-guide-art className={styles.workshopView} src={workshopArt(path)} alt="" width={72} height={72} loading="lazy" />
              <p>{document?.purpose||purpose||guide.explanation}</p>
            </div>
            <p className="font-semibold">{document?'How to use this workshop':'Your department’s operating guidance'}</p>
            <ol className="list-decimal space-y-1 pl-5">{(document?.steps||guide.steps).map(step=><li key={step}>{step}</li>)}</ol>
            <p className="text-muted-foreground">{document?.terms||'Review the current workshop’s permissions, applicable charges and conditions before confirming any operation. Check the recorded result.'}</p>
            <div className="flex flex-wrap gap-3">
              <Link href={document?'/flame?learn='+encodeURIComponent(document.key):'/flame'} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 font-medium underline">Ask Echo</Link>
              <Link href="/policies" className="inline-flex min-h-11 items-center px-2 underline">Company policies</Link>
            </div>
          </div>
        </details>}
        {children}
      </div>
    </div>
    <WeaveExistingPageImage />
  </section>
}
