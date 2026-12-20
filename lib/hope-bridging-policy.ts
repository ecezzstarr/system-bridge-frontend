export const BRIDGING_PRICES = [1000, 5000, 10000] as const
export type CarrierPosition = 'mandate' | 'attorney' | 'forensic'
export type BridgingStage = 'available' | 'bridging' | 'review' | CarrierPosition | 'confirmed' | 'closed'
export const CARRIER_POSITIONS: CarrierPosition[] = ['mandate', 'attorney', 'forensic']
export const BRIDGING_STAGE_LABELS: Record<BridgingStage,string> = {
  available: 'Available', bridging: 'Bridging in progress', review: 'Connection review',
  mandate: 'Mandate · Regional Manager', attorney: 'Attorney', forensic: 'Forensics',
  confirmed: 'File Folder confirmed', closed: 'Closed',
}
export const STAGE_OWNER = { mandate: 'mandate_id', attorney: 'attorney_id', forensic: 'forensic_id' } as const
export const STAGE_NEXT = { mandate: 'attorney', attorney: 'forensic', forensic: 'confirmed' } as const

export function validBridgingPrice(value: unknown): value is typeof BRIDGING_PRICES[number] {
  return typeof value === 'number' && (BRIDGING_PRICES as readonly number[]).includes(value)
}

export function publicProfile(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1200) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') ||
        /^(localhost|\d|\[)/i.test(url.hostname) || !url.pathname.replace(/\//g,'')) return null
    url.hash = ''
    // Preserve required public profile identifiers (e.g. profile.php?id=...).
    // Remove common tracking and credential parameters.
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|token|access_token|session|auth|password|secret)/i.test(key)) url.searchParams.delete(key)
    }
    return url.toString()
  } catch { return null }
}

export function normalizeBuyerContact(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const contact = value.trim().toLowerCase()
  if (contact.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact
  if (/^\+?[\d ()-]+$/.test(contact)) {
    const digits = contact.replace(/\D/g,'')
    if (/^[1-9]\d{6,14}$/.test(digits)) return digits
  }
  return null
}

export function eligibleCaseClaim(stage: CarrierPosition, userId: string, positions: CarrierPosition[], job: Record<string,unknown>) {
  if (!positions.includes(stage) || job[STAGE_OWNER[stage]]) return false
  // The original bridge is paid separately; forensic examination is independent
  // of the commercial workers whose handoffs are being examined.
  if (stage === 'forensic' && (job.mandate_id === userId || job.attorney_id === userId)) return false
  return true
}

export function connectionPaymentState(job: {verified_at?:unknown; paid_at?:unknown}) {
  return job.paid_at ? 'paid' : job.verified_at ? 'due' : 'not_earned'
}
