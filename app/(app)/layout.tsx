'use client'

import { useAuth } from '@/lib/auth-provider'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { AppHeader } from '@/components/app-header'
import { AgentSmartGuide, BridgerSmartGuide, AdminSmartGuide } from '@/components/agent/agent-smart-guide'
import { toast } from 'sonner'
import { usePathname } from 'next/navigation'
import { TermsAcceptanceModal } from '@/components/terms-acceptance-modal'
import { Toaster } from '@/components/ui/sonner'
import { LiveAdSurface } from '@/components/live-ad-surface'
import { FlameEventRoleAtmosphere } from '@/components/events/flame-event-role-atmosphere'
import { FlameEventAd } from '@/components/events/flame-event-ad'
import { CompanyLoopTwoScroll } from '@/components/events/company-loop-two-scroll'
import { PresenceCameraSignal, PresenceCameraViewport } from '@/components/world/presence-camera'
import { WeaveEnvironmentSurface } from '@/components/world/weave-environment-surface'
import { EnvironmentOrganizerProvider, EnvironmentPageGuard } from '@/components/world/environment-organizer-provider'
import { DepartmentBuildingInterior } from '@/components/weave/department-building-interior'
import { canAccessEnvironmentRoute, canEnterDepartmentPath } from '@/lib/company-guidance-access'
import {KingdomThemeFrame} from '@/components/world/kingdom-theme-frame'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, isLoading, isAuthenticated, isInitialized } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [legionEmployment, setLegionEmployment] = useState<any>(null)
  const [legionChecked, setLegionChecked] = useState(false)
  const routeAllowed = canAccessEnvironmentRoute(pathname, user?.role) && canEnterDepartmentPath(pathname, user?.role)
  const ownDashboard = user?.role === 'admin' ? '/admin/dashboard' : user?.role === 'agent' ? '/agent/dashboard' :
    user?.role === 'bridger' ? '/bridger/dashboard' : user?.role === 'client' ? '/client/dashboard' : '/dashboard'
  const legionEventRoute = pathname === '/event' || pathname === '/system-switch' || pathname === '/system-switch/flame-event'
  const restoringHope = user?.role === 'bridger' || pathname.startsWith('/bridger') || pathname === '/weave/market/prospects'

  useEffect(() => {
    if (isInitialized && !isLoading && isAuthenticated && !routeAllowed) {
      router.replace(ownDashboard)
    }
  }, [isInitialized, isLoading, isAuthenticated, routeAllowed, ownDashboard, router])

  useEffect(() => {
    if (isInitialized && !isLoading && !isAuthenticated && !isRedirecting) {
      setIsRedirecting(true)
      router.replace('/login')
    }
  }, [isInitialized, isLoading, isAuthenticated, isRedirecting, router])

  // Legion is an exclusive Client employment Lifestyle. The underlying account
  // remains Agent/Bridger, but once accepted the person no longer operates that
  // normal position until the Legion employment ends.
  useEffect(() => {
    const checkLegion = async () => {
      if (!user?.id || !['agent', 'bridger'].includes(user.role || '')) {
        setLegionEmployment(null)
        setLegionChecked(true)
        return
      }
      try {
        const token = localStorage.getItem('ssb_auth_token')
        const res = await fetch('/api/weave/lifestyles/legion', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        })
        const data = await res.json().catch(() => ({}))
        const employment = data?.employment?.active ? data.employment : null
        setLegionEmployment(employment)
        if (employment && !pathname.startsWith('/weave/lifestyles/legion') && !legionEventRoute && pathname !== '/echo' && pathname !== '/animation-workshop' && pathname !== '/music-workshop' && pathname !== '/flame') {
          router.replace('/weave/lifestyles/legion')
        }
      } catch (e) {
        console.error('Legion position check error:', e)
      } finally {
        setLegionChecked(true)
      }
    }
    if (isAuthenticated && user?.id) void checkLegion()
  }, [isAuthenticated, user?.id, user?.role, pathname, legionEventRoute, router])

  // Bridger core work is not restricted by recurring subscriptions.

  const [termsNeeded, setTermsNeeded] = useState(false)
  const [termsChecked, setTermsChecked] = useState(false)

  useEffect(() => {
    const checkTerms = async () => {
      if (legionEmployment?.active) {
        setTermsNeeded(false)
        setTermsChecked(true)
        return
      }
      if (!user?.id || !['agent', 'bridger'].includes(user.role || '')) {
        setTermsChecked(true)
        return
      }
      try {
        const token = localStorage.getItem('ssb_auth_token')
        const res = await fetch('/api/terms', {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        })
        const data = await res.json()
        if (data.success) setTermsNeeded(data.needsAcceptance)
      } catch (e) {
        console.error('Terms check error:', e)
      } finally {
        setTermsChecked(true)
      }
    }

    if (isAuthenticated && user?.id && legionChecked) void checkTerms()
  }, [isAuthenticated, user?.id, user?.role, legionEmployment, legionChecked])

  const legionPositionPending = Boolean(user?.role && ['agent','bridger'].includes(user.role) && !legionChecked)
  if (!isInitialized || isLoading || legionPositionPending || (isRedirecting && !isAuthenticated)) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-transparent px-4 text-center"
        data-environment-pending="true"
        role="status"
        aria-live="polite"
      >
        <div className="max-w-sm">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border border-amber-200/15 border-t-amber-200 motion-reduce:animate-none" />
          <p className="mt-4 text-[9px] font-black uppercase tracking-[.18em] text-amber-100">{restoringHope ? 'Hope · Bridger Department' : 'Opening WEAVE'}</p>
          <p className="mt-2 text-xs leading-5 text-slate-400">{restoringHope ? 'WEAVE builds across the world. Hope works through Prospect possibilities until real response can become Client ownership and use.' : 'Restoring your position and the current environment.'}</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null
  if (!routeAllowed) return null
  if (legionEmployment?.active && !pathname.startsWith('/weave/lifestyles/legion') && !legionEventRoute && pathname !== '/echo' && pathname !== '/animation-workshop' && pathname !== '/music-workshop' && pathname !== '/flame') return null

  return (
    <EnvironmentOrganizerProvider>
    <KingdomThemeFrame subject="legion" enabled={Boolean(legionEmployment?.active)}>
    <div className="weave-app-shell relative min-h-dvh overflow-x-clip bg-transparent" data-weave-world-runtime="persistent" data-legion-exclusive={legionEmployment?.active ? 'true' : 'false'}>
      <div className="relative z-10 flex min-h-dvh min-w-0 flex-col">
        <AppHeader user={user as any} />
        {pathname!=='/flame'&&<FlameEventAd /> }
        {pathname!=='/flame'&&<CompanyLoopTwoScroll /> }
        {pathname!=='/flame'&&<LiveAdSurface /> }
        <main className="relative min-w-0 flex-1 overflow-x-clip" data-weave-world-interior="route">
          <PresenceCameraViewport>
            <WeaveEnvironmentSurface role={user?.role} userName={user?.name}>
              <FlameEventRoleAtmosphere userRole={user?.role} userName={user?.name} pathname={pathname}>
                <EnvironmentPageGuard><DepartmentBuildingInterior>{children}</DepartmentBuildingInterior></EnvironmentPageGuard>
              </FlameEventRoleAtmosphere>
            </WeaveEnvironmentSurface>
          </PresenceCameraViewport>
        </main>
      </div>
      {user?.role==='agent'&&termsChecked&&!termsNeeded&&!legionEmployment?.active&&user.id&&<AgentSmartGuide userId={user.id}/>}
      {user?.role==='bridger'&&termsChecked&&!termsNeeded&&!legionEmployment?.active&&user.id&&<BridgerSmartGuide userId={user.id}/>}
      {user?.role==='admin'&&user.id&&<AdminSmartGuide userId={user.id}/>}
      <Toaster position="top-center" richColors />
      <PresenceCameraSignal />
      {termsChecked && termsNeeded && !legionEmployment?.active && user?.role && ['agent', 'bridger'].includes(user.role) && (
        <TermsAcceptanceModal role={user.role as 'agent' | 'bridger'} userName={user.name} onAccepted={() => setTermsNeeded(false)} />
      )}
    </div>
    </KingdomThemeFrame>
    </EnvironmentOrganizerProvider>
  )
}
