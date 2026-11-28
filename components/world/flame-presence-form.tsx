import type { WeaveMotionKind } from '@/lib/weave-interaction-motion'

export type FlamePresenceRole = 'admin' | 'bridger' | 'agent' | 'client'
export type FlameInteractionState = 'unopened' | 'connecting' | 'listening' | 'working' | 'awaiting-approval' | 'attention' | 'unverified'
export const flameInteractionText: Record<FlameInteractionState,string> = {
  unopened:'Open interaction', connecting:'Connecting to company service', listening:'Ready for your direction',
  working:'Working on your request', 'awaiting-approval':'Awaiting your approval',
  attention:'Your attention is needed', unverified:'Company connection unverified',
}

/** A visual expression of a department, not an avatar, model health or credential. */
export function FlamePresenceForm({role,movement,state}:{role:FlamePresenceRole;movement:WeaveMotionKind|null;state:FlameInteractionState}){
  return <svg aria-hidden="true" viewBox="0 0 112 80" fill="none" className="block h-16 w-[5.6rem] shrink-0 sm:h-20 sm:w-28" data-flame-form={role} data-flame-interaction={state} data-flame-motion={movement||'rest'}>
    <ellipse cx="56" cy="40" rx="47" ry="33" stroke="currentColor" strokeOpacity=".14"/>
    <ellipse cx="56" cy="40" rx="34" ry="23" stroke="currentColor" strokeOpacity=".22" strokeDasharray="2 5"/>
    {role==='admin'&&<g stroke="currentColor" strokeWidth="1.1"><circle cx="56" cy="40" r="27" opacity=".42"/><path d="M56 7v12m0 42v12M10 40h14m64 0h14M25 17l12 9m38 28 12 9M87 17l-12 9M37 54l-12 9" opacity=".55"/><path d="M25 40Q56 12 87 40Q56 68 25 40Z" opacity=".8"/></g>}
    {role==='bridger'&&<g stroke="currentColor" strokeWidth="1.2"><path d="M9 55C32 55 32 21 56 21S80 55 103 55M9 26C32 26 32 59 56 59S80 26 103 26" opacity=".7"/><circle cx="9" cy="26" r="3" fill="currentColor"/><circle cx="103" cy="55" r="3" fill="currentColor"/></g>}
    {role==='agent'&&<g stroke="currentColor" strokeWidth="1.2"><path d="M15 61H97M23 54H89M32 47H80M31 47V24L56 12 81 24V47M41 47V28M71 47V28" opacity=".65"/><path d="M16 61l8 7h64l8-7" opacity=".4"/></g>}
    {role==='client'&&<g stroke="currentColor" strokeWidth="1.15"><path d="M56 7 87 26V54L56 73 25 54V26Z M25 26l31 19 31-19M56 45v28M40 17l31 19v28" opacity=".62"/><path d="M13 48 25 54m62 0 12-6M56 7V1" opacity=".4"/></g>}
    <g className="weave-presence-core">
      <path d="M56 18c4 10 12 15 12 26a12 12 0 0 1-24 0c0-7 5-13 10-17-1 6 1 8 3 10 3-6 1-13-1-19Z" fill="currentColor" opacity=".85"/>
      <path d="M56 39c-2 5-6 8-6 12a6 6 0 0 0 12 0c0-4-3-8-6-12Z" fill="#fff6d9"/>
    </g>
    {movement&&<ellipse cx="56" cy="40" rx="50" ry="35" stroke="currentColor" strokeWidth="2" className="motion-safe:animate-pulse" opacity=".65"/>}
    {(state==='working'||state==='connecting')&&<path d="M16 40a40 29 0 0 1 80 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 5" className="motion-safe:animate-pulse"/>}
  </svg>
}
