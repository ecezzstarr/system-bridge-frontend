'use client'

import { useMemo, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { FlameWorkshopConsole } from '@/components/flame-workshop-console'
import { FlameWorkshopHandoff } from '@/components/flame-workshop-handoff'
import { resolveWeaveEnvironment } from '@/lib/weave-environments'
import { weaveWorldBoundaryForPath } from '@/lib/weave-world-boundary'

export function WeaveEnvironmentSurface({
  children, compact,
}: {
  children: ReactNode
  role?: string | null
  userName?: string | null
  compact?: boolean
}) {
  const pathname = usePathname() || '/'
  const environment = useMemo(() => resolveWeaveEnvironment(pathname), [pathname])
  const worldLayer = weaveWorldBoundaryForPath(pathname)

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
        <FlameWorkshopHandoff />
        {!compact && <FlameWorkshopConsole />}
        {children}
      </div>
    </section>
  )
}
