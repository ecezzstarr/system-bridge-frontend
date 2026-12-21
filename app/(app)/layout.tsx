'use client'

import { useAuth } from '@/lib/auth-provider'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { AppHeader } from '@/components/app-header'
import { AgentSmartGuide, BridgerSmartGuide, AdminSmartGuide } from '@/components/agent/agent-smart-guide'
import Link from 'next/link'
import { visiblePoll } from '@/lib/visible-poll'
import { fetchWithTimeout } from '@/lib/fetch-with-timeout'
import { usePathname } from 'next/navigation'
import { TermsAcceptanceModal } from '@/components/terms-acceptance-modal'
import { Toaster } from '@/components/ui/sonner'
import { LiveAdSurface } from '@/components/live-ad-surface'
import { FlameEventRoleAtmosphere } from '@/components/events/flame-event-role-atmosphere'
import { FlameEventAd } from '@/components/events/flame-event-ad'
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
  const { user, token, isLoading, isAuthenticated, isInitialized } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [position, setPosition] = useState<{
    userId:string; session:string|null; active:boolean|null
  }|null>(null)
  const [positionError, setPositionError] = useState(false)
  const [positionRefresh, setPositionRefresh] = useState(0)
  const checkPosition = isAuthenticated && Boolean(user?.id) && ['agent','bridger'].includes(user?.role || '')
  const currentPosition = position && position.userId===user?.id && position.session===token ? position : null
  const legionEmployment = checkPosition && currentPosition && currentPosition.active!==null ? currentPosition : null
  const legionChecked = !checkPosition || legionEmployment!==null
  const routeAllowed = canAccessEnvironmentRoute(pathname, user?.role) && canEnterDepartmentPath(pathname, user?.role)
  const ownDashboard = user?.role === 'admin' ? '/admin/dashboard' : user?.role === 'agent' ? '/agent/dashboard' :
    user?.role === 'bridger' ? '/bridger/dashboard' : user?.role === 'client' ? '/client/dashboard' : '/dashboard'
  const legionEventRoute = pathname === '/event' || pathname === '/system-switch' || pathname === '/system-switch/flame-event'
  const allowedForLegion = pathname==='/weave/lifestyles/legion' || pathname.startsWith('/weave/lifestyles/legion/') ||
    legionEventRoute || ['/echo','/animation-workshop','/music-workshop','/flame'].includes(pathname)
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

  // A single bounded, visible-tab status stream for this authenticated
  // account. Internal navigation must not re-fetch the Legion marketplace.
  useEffect(() => {
    if (!checkPosition || !user?.id) return
    const userId = user.id
    let disposed = false
    setPositionError(false)
    const stop = visiblePoll(async signal => {
      try {
        const response = await fetch('/api/weave/lifestyles/legion?scope=position', {
          headers:token?{Authorization:`Bearer ${token}`}:{},
          cache:'no-store',signal,
        })
        if(!response.ok)throw new Error('Workspace position unavailable')
        const result=await response.json()
        if(result?.success!==true || typeof result.employment?.active!=='boolean')throw new Error('Invalid workspace position')
        if(!disposed&&!signal.aborted){
          const active=result.employment.active as boolean
          setPosition(previous=>previous?.userId===userId&&previous.session===token&&previous.active===active
            ?previous:{userId,session:token,active})
          setPositionError(false)
        }
      } catch {
        if(!disposed&&!document.hidden)setPositionError(true)
      }
    },30000)
    return () => {disposed=true;stop()}
  }, [checkPosition,user?.id,token,positionRefresh])

  useEffect(()=>{
    // Acceptance is already verified by the server. Stop showing ordinary
    // work immediately and check the new position without stale redirects.
    const refreshPosition=()=>{
      setPosition(null)
      setPositionRefresh(value=>value+1)
    }
    window.addEventListener('weave:legion-position-changed',refreshPosition)
    return ()=>window.removeEventListener('weave:legion-position-changed',refreshPosition)
  },[])

  useEffect(()=>{
    if(legionEmployment?.active&&!allowedForLegion)router.replace('/weave/lifestyles/legion')
  },[legionEmployment?.active,allowedForLegion,router])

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
        const res = await fetchWithTimeout('/api/terms', {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          cache:'no-store',signal:controller.signal,
        },8000)
        const data = await res.json()
        if (!disposed && data.success) setTermsNeeded(Boolean(data.needsAcceptance))
      } catch {
        // This request does not own the workspace loading screen.
      } finally {
        if(!disposed)setTermsChecked(true)
      }
    }

    const controller=new AbortController()
    let disposed=false
    if (isAuthenticated && user?.id && legionChecked) void checkTerms()
    return ()=>{disposed=true;controller.abort()}
  }, [isAuthenticated, user?.id, user?.role, token, legionEmployment?.active, legionChecked])

  const legionPositionPending = checkPosition && !legionChecked
  if(legionPositionPending&&positionError){
    return <section role="status" aria-live="polite" data-workspace-recovery="position"
      className="mx-auto flex min-h-[55dvh] max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-xl font-bold">Couldn’t verify your workspace position</h1>
      <p>Your session is still open. Retry the check to continue working.</p>
      <button type="button" className="min-h-11 rounded-lg border px-4" onClick={()=>{
        setPositionError(false)
        setPositionRefresh(value=>value+1)
      }}>Retry workspace check</button>
      <Link href="/" prefetch={false} className="underline">Back to Company Grounds</Link>
    </section>
  }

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
          <p className="mt-2 text-xs leading-5 text-slate-400">{restoringHope ? 'Opening your Hope dashboard.' : 'Restoring your position and the current environment.'}</p>
          {legionPositionPending&&<Link href="/" prefetch={false} className="mt-4 inline-block text-sm underline">Back to Company Grounds</Link>}
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null
  if (!routeAllowed) return null
  if (legionEmployment?.active && !allowedForLegion) return <p role="status">Opening your Legion workspace…</p>

  return (
    <EnvironmentOrganizerProvider>
    <KingdomThemeFrame subject="legion" enabled={Boolean(legionEmployment?.active)}>
    <div className="weave-app-shell relative min-h-dvh overflow-x-clip bg-transparent" data-weave-world-runtime="persistent" data-legion-exclusive={legionEmployment?.active ? 'true' : 'false'}>
      <div className="relative z-10 flex min-h-dvh min-w-0 flex-col">
        <AppHeader user={user as any} />
        {pathname!=='/flame'&&pathname!=='/wallet/deposit-withdraw'&&<FlameEventAd /> }
        {pathname!=='/flame'&&pathname!=='/wallet/deposit-withdraw'&&<LiveAdSurface /> }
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
