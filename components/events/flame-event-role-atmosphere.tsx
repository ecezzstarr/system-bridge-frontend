'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { COMPANY_LOOP_THREE_HOST } from '@/lib/company-loop-two'
import { Flame, Waves } from 'lucide-react'

export function FlameEventRoleAtmosphere({
  children,
  userRole,
  userName,
  pathname,
}: {
  children: ReactNode
  userRole?: string | null
  userName?: string | null
  pathname?: string
}) {
  const routePath = usePathname()
  const currentPath = pathname || routePath || '/'
  const riverView = ['/event', '/client/event', '/flame-event', '/system-switch/flame-event', '/client/system-switch/flame-event', '/weave/lifestyles/sunshine'].includes(currentPath)
  const [active,setActive]=useState(false)
  const [loopTwo,setLoopTwo]=useState(false)
  const [loopThree,setLoopThree]=useState(false)

  const roleLabel = userRole === 'admin'
    ? 'ADMINISTRATIONS'
    : userRole === 'agent'
      ? 'AGENT'
      : userRole === 'bridger'
        ? 'BRIDGER'
        : userRole === 'client'
          ? 'CLIENT'
          : 'WEAVE'

  useEffect(()=>{
    const root=document.documentElement
    const read=()=>{
      setActive(root.dataset.weaveEvent==='flame-live' || root.dataset.weaveCompanyLoop==='3')
      setLoopTwo(root.dataset.weaveCompanyLoop==='2')
      setLoopThree(root.dataset.weaveCompanyLoop==='3')
    }
    read()
    const observer=new MutationObserver(read)
    observer.observe(root,{attributes:true,attributeFilter:['data-weave-event','data-weave-company-loop']})
    return ()=>observer.disconnect()
  },[])

  return (
    <div
      className="flame-event-role-atmosphere relative min-w-0"
      data-flame-event-role={roleLabel.toLowerCase()}
      data-flame-event-path={currentPath}
      data-flame-event-active={active?'true':'false'}
    >
      {active&&!loopTwo&&(
        <div
          className={"flame-event-role-signal min-w-0 items-center justify-between gap-3 border-y px-3 py-2 text-[11px] font-semibold tracking-[.04em] sm:px-5 "+(loopThree?"border-white/20 bg-white/5 text-white/80":"border-orange-300/10 bg-orange-400/[.025] text-orange-100/70")}
          aria-label="Flame Event live state"
          data-flame-event-marker={loopThree?"company-loop-3":"burning-river"}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            {loopThree?<span className="inline-flex h-4 w-4 items-center justify-center rounded border border-white/30 text-[9px]" aria-hidden="true">3</span>:<Waves className="h-3 w-3 shrink-0 text-sky-200/70"/>}
            <span className="min-w-0">{loopThree?`Self Upliftment · Company Loop 3 · Individual Event · Started March 1, 2027 · Hosted by ${COMPANY_LOOP_THREE_HOST}`:"Burning River · Flame Event Live · The River that Burns"}</span>
            {!loopThree&&<Flame className="h-3 w-3 shrink-0 text-orange-200/80"/>}
          </span>
          {!riverView && <span className="hidden shrink-0 text-white/30 sm:inline">
            {roleLabel}{userName ? ` · ${userName}` : ''}
          </span>}
        </div>
      )}
      <div className="relative min-w-0">{children}</div>
    </div>
  )
}
