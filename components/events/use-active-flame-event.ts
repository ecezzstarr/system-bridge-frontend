'use client'

import {useSyncExternalStore} from 'react'
import {getFlameEventGround} from '@/lib/company-loop-two'

function subscribe(onChange:()=>void) {
  const timer=window.setInterval(onChange,1000)
  window.addEventListener('focus',onChange)
  return ()=>{
    window.clearInterval(timer)
    window.removeEventListener('focus',onChange)
  }
}
const getSnapshot=()=>getFlameEventGround()
const getServerSnapshot=()=>'pending' as const

export const activeFlameEventName={
  'burning-river':'Burning River',
  'country-formation':'Country Formation',
  'self-upliftment':'Self Upliftment',
  pending:'Company Event Ground',
}

export function useActiveFlameEvent() {
  return useSyncExternalStore<ReturnType<typeof getSnapshot>|ReturnType<typeof getServerSnapshot>>(subscribe,getSnapshot,getServerSnapshot)
}
