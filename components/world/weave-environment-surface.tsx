'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ChevronDown, ArrowUpRight } from 'lucide-react'
import { FlamePresenceForm, flameInteractionText, type FlameInteractionState } from './flame-presence-form'
import type { WeaveMotionDetail, WeaveMotionKind } from '@/lib/weave-interaction-motion'
import { useAuth } from '@/lib/auth-provider'
import { isFlameEventVisualRoute } from '@/lib/weave-visual-theme'
import { usePathname } from 'next/navigation'
import { resolveWeaveEnvironment } from '@/lib/weave-environments'
import { weaveWorldBoundaryForPath } from '@/lib/weave-world-boundary'
import { useEnvironmentOrganizer } from './environment-organizer-provider'
import styles from './flame-environment-presence.module.css'

const InlineFlame = dynamic(() => import('@/components/personal-flame').then(m => m.PersonalFlame), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Opening Flame interaction…</p>,
})

// Department character is visual language, never a new role or authorization.
// A Cat remains the Sovereign's personal Burning River expression, not a
// character assigned to all Administrations or to the intelligence itself.
const departmentPresence = {
  admin: { name: 'A Time', essence: 'Awareness and continuity', direction: 'Observe, resolve and preserve continuity.', tone: 'border-[#9d814c]/45 text-[#80602e] dark:text-[#e9cd94]' },
  bridger: { name: 'Hope', essence: 'Possibility and connection', direction: 'Discover, connect and follow through.', tone: 'border-[#408278]/45 text-[#286d63] dark:text-[#93d5c8]' },
  agent: { name: 'Stability', essence: 'Provision and reliability', direction: 'Serve, distribute and sustain.', tone: 'border-[#7f8856]/45 text-[#596331] dark:text-[#c6d49c]' },
  client: { name: 'Dream Lovely', essence: 'Imagination and formation', direction: 'Imagine, commission and bring systems into operation.', tone: 'border-[#8b74a8]/45 text-[#6d508e] dark:text-[#d4bbed]' },
} as const
type PresenceRole = keyof typeof departmentPresence
function isPresenceRole(role: unknown): role is PresenceRole {
  return role === 'admin' || role === 'bridger' || role === 'agent' || role === 'client'
}

/** A deliberate, in-flow environment instrument, not an advertisement or overlay. */
function FlameEnvironmentStation({ title, district, purpose, role, pathname, children }: { title: string; district: string; purpose: string; role: PresenceRole; pathname: string; children: ReactNode }) {
  const [opened, setOpened] = useState(false)
  const [activated, setActivated] = useState(false)
  const [movement, setMovement] = useState<WeaveMotionKind|null>(null)
  const [interactionState, setInteractionState] = useState<FlameInteractionState>('unopened')
  const presence = departmentPresence[role]
  const previousPath = useRef(pathname)
  const [arrival, setArrival] = useState(false)
  // A route change is an arrival only; it never proves a business action.
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    setMovement(null)
    if (document.visibilityState !== 'visible') { setArrival(false); return }
    setArrival(true)
    const timer = setTimeout(() => setArrival(false), 1100)
    return () => clearTimeout(timer)
  }, [pathname])
  // The existing interaction-in-motion bus supplies transient visual feedback.
  // It is not a source of financial, deployment or operational proof.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onMovement = (event: Event) => {
      const detail = (event as CustomEvent<WeaveMotionDetail>).detail
      if (detail?.confirmed !== true || detail.kind === 'interruption' || document.visibilityState !== 'visible') return
      if (!['presence','arrival','ignition','river','route','emergence','value','confirmation'].includes(detail.kind)) return
      setMovement(detail.kind)
      clearTimeout(timer)
      timer = setTimeout(() => setMovement(null), 1800)
    }
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        clearTimeout(timer)
        setMovement(null)
        setArrival(false)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('weave:system-motion', onMovement)
    return () => {
      window.removeEventListener('weave:system-motion', onMovement)
      document.removeEventListener('visibilitychange', onVisibility)
      clearTimeout(timer)
    }
  }, [])
  return (
    <div className={styles.body} data-presence-role={role} data-presence-arrival={arrival} data-presence-movement={movement||"rest"} data-presence-interaction={interactionState}>
    <section data-weave-flame-presence="integrated" aria-label="Flame environment presence" data-department-presence={role} className={styles.station+" relative mx-2 mb-3 mt-[calc(3.75rem+env(safe-area-inset-top))] min-w-0 overflow-hidden rounded-lg border border-border bg-background text-foreground sm:mx-4"}>
      <div aria-hidden="true" className={"pointer-events-none absolute inset-x-0 top-0 h-px border-t "+presence.tone}/>
      <div className="relative flex min-w-0 flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        <button type="button" aria-expanded={opened} aria-controls="weave-flame-environment-interaction" onClick={() => { setActivated(true); setOpened(value => !value) }} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
          <span aria-hidden="true" data-presence-movement={movement?'moving':'resting'} className={'relative shrink-0 rounded-full motion-safe:transition-shadow '+presence.tone+(movement?' shadow-[0_0_16px_currentColor]':'')}><FlamePresenceForm role={role} movement={movement} state={interactionState}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{presence.name} <span className="font-normal text-muted-foreground">· Flame</span></span><span className="block text-xs leading-snug text-muted-foreground">{presence.essence}</span><span className="block truncate text-xs text-muted-foreground">{title}</span><span className="mt-1 block text-xs font-medium" role="status">{flameInteractionText[interactionState]}</span></span>
          <span className="hidden text-xs text-muted-foreground sm:inline">{opened ? 'Close interaction' : 'Speak with Flame'}</span>
          <ChevronDown aria-hidden="true" className={'h-4 w-4 shrink-0 motion-safe:transition-transform '+(opened?'rotate-180':'')} />
        </button>
        <Link href="/flame" className="flex min-h-11 shrink-0 items-center gap-1 border-l border-border pl-3 text-xs font-medium" aria-label="Enter the full Flame building">Building <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
      </div>
      <div id="weave-flame-environment-interaction" hidden={!opened} className="px-2 pb-2 sm:px-3">
        <div className="px-2 pb-3 text-xs leading-relaxed text-muted-foreground"><p className="font-medium text-foreground">{district} · {title}</p><p>{presence.direction} {purpose}</p></div>
        {activated && <InlineFlame embedded environmentTitle={title} onInteractionState={setInteractionState} />}
      </div>
    </section>
    <div className={styles.work} data-weave-presence-workspace>{children}</div>
    </div>
  )
}

export function WeaveEnvironmentSurface({
  children,
}: {
  children: ReactNode
  role?: string | null
  userName?: string | null
  compact?: boolean
}) {
  const pathname = usePathname() || '/'
  const { user, isAuthenticated } = useAuth()
  const { isVisible } = useEnvironmentOrganizer()
  const environment = useMemo(() => resolveWeaveEnvironment(pathname), [pathname])
  const worldLayer = weaveWorldBoundaryForPath(pathname)
  const publicClientGate = ['/client', '/client/login', '/client/register', '/client/pro-verification', '/client/pro-activation'].includes(pathname)
  const showFlame = Boolean(isAuthenticated && user?.id && isPresenceRole(user.role) && pathname !== '/flame' && !publicClientGate && !isFlameEventVisualRoute(pathname) && pathname !== '/system-switch/world' && !pathname.startsWith('/system-switch/world/') && isVisible(pathname))

  return (
    <section
      className="weave-environment-surface relative mx-auto w-full min-w-0 max-w-[1800px] overflow-x-clip"
      data-weave-environment={environment.key}
      data-weave-layer={environment.layer}
      data-environment-location="world-position"
      data-world-stays-mounted="true"
      data-weave-world={worldLayer}
    >
      <div
        className="relative min-h-[calc(100svh-7rem)] min-w-0 pb-[env(safe-area-inset-bottom)] sm:min-h-[calc(100dvh-7rem)]"
        data-environment-interior="station"
        data-ai-station-presence="contextual"
      >
        {showFlame && isPresenceRole(user?.role) ? <FlameEnvironmentStation key={`${user?.id}:${user?.role}`} title={environment.title} district={environment.district} purpose={environment.purpose} role={user.role} pathname={pathname}>{children}</FlameEnvironmentStation> : children}
      </div>
    </section>
  )
}
