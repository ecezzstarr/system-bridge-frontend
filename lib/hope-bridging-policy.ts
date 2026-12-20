export const BRIDGING_MIN_NGN = 300
export const BRIDGING_MAX_NGN = 10000
export const NUMBER_BRIDGING_REWARD_NGN = BRIDGING_MIN_NGN
export type CarrierPosition = 'mandate' | 'attorney' | 'forensic'
export type BridgingStage = 'available' | 'bridging' | 'review' | CarrierPosition | 'confirmed' | 'closed'
export const CARRIER_POSITIONS: CarrierPosition[] = ['mandate', 'attorney', 'forensic']
export const BRIDGING_STAGE_LABELS: Record<BridgingStage,string> = {
  available: 'Available', bridging: 'Bridging in progress', review: 'Awaiting Mandate confirmation',
  mandate: 'Mandate · Regional Manager', attorney: 'Attorney', forensic: 'Forensics',
  confirmed: 'File Folder confirmed', closed: 'Closed',
}
export const STAGE_OWNER = { mandate: 'mandate_id', attorney: 'attorney_id', forensic: 'forensic_id' } as const
export const STAGE_NEXT = { mandate: 'attorney', attorney: 'forensic', forensic: 'confirmed' } as const

export function validBridgingPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= BRIDGING_MIN_NGN && value <= BRIDGING_MAX_NGN
}

export function candidateNumber(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\+?[\d ()-]+$/.test(value.trim())) return null
  const digits = value.replace(/\D/g,'')
  return /^[1-9]\d{6,14}$/.test(digits) ? digits : null
}

export function publicProfile(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1200) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') ||
        /^(localhost|\d|\[)/i.test(url.hostname)) return null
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
  if (stage === 'mandate' && job.bridger_id === userId) return false
  // The original bridge is paid separately; forensic examination is independent
  // of the commercial workers whose handoffs are being examined.
  if (stage === 'forensic' && (job.mandate_id === userId || job.attorney_id === userId)) return false
  return true
}

export const SCREENSHOT_MAX_BYTES = 3 * 1024 * 1024

export function evidenceImageType(bytes: Uint8Array): 'image/png'|'image/jpeg'|'image/webp'|null {
  if (bytes.length < 16 || bytes.length > SCREENSHOT_MAX_BYTES) return null
  if ([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)) return 'image/png'
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255 &&
      bytes[bytes.length-2]===255 && bytes[bytes.length-1]===217) return 'image/jpeg'
  if ([82,73,70,70].every((b,i)=>bytes[i]===b) && [87,69,66,80].every((b,i)=>bytes[i+8]===b)) return 'image/webp'
  return null
}

export function connectionPaymentState(job: {verified_at?:unknown; mandate_confirmed_at?:unknown; mandate_confirmed_by?:unknown; has_evidence?:unknown; paid_at?:unknown}) {
  return job.paid_at ? 'paid' : job.verified_at && job.mandate_confirmed_at && job.mandate_confirmed_by && job.has_evidence ? 'due' : 'not_earned'
}

export function canForensicCredit(actorId:string, positions:CarrierPosition[], job:Record<string,unknown>) {
  return positions.includes('forensic') && connectionPaymentState(job)==='due' &&
    Boolean(job.bridger_id) && job.bridger_id!==actorId && job.mandate_confirmed_by!==actorId
}
