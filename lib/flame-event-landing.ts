import { FLAME_EVENT, resolveEventStatus } from '@/lib/weave-event'
import { fetchWithTimeout } from '@/lib/fetch-with-timeout'
import { getFlameEventGround } from '@/lib/company-loop-two'

/** Read the Administration-controlled event before choosing a login destination. */
export async function isFlameEventActive(): Promise<boolean> {
  // A scheduled successor has its own ground and must not depend on Loop 1's status.
  if (getFlameEventGround() !== 'burning-river') return true
  try {
    // A slow event service must not leave a successful login waiting indefinitely.
    const response = await fetchWithTimeout('/api/events/flame', { cache: 'no-store' }, 5000)
    if (!response.ok) throw new Error('Event state unavailable')
    const data = await response.json()
    const event = data?.success && data.event ? data.event : FLAME_EVENT
    return (event.effectiveStatus || resolveEventStatus(event, new Date())) === 'active'
  } catch {
    return resolveEventStatus(FLAME_EVENT, new Date()) === 'active'
  }
}
