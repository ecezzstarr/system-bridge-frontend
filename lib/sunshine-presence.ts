export const SUNSHINE_PRESENCE_PATH = '/weave/lifestyles/sunshine/presence'
export const presenceKinds = ['education', 'accommodation', 'livelihood', 'regional_work', 'other'] as const
export type PresenceKind = typeof presenceKinds[number]
export type PresenceState = 'private' | 'submitted' | 'reviewing' | 'answered' | 'withdrawn'
export const presenceRoles = ['user', 'client', 'bridger', 'agent', 'legion', 'admin'] as const
export const presenceId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A conversation opens a private intake, not a disclosure or financial action.
export function sunshinePresenceIntent(message: string): boolean {
  const words = message.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?]+$/, '')
  if (/^(?:(?:open|start|show|check)(?: my)? )?sunshine (?:support case|presence case|life support)(?: status)?$/.test(words)) return true
  const personal = /\b(?:i|my|i'm|i've)\b/.test(words)
  const education = /\b(?:university|college|school fees|tuition|higher education)\b/.test(words)
  const obstacle = /\b(?:afford|no (?:funds|money|accommodation|housing)|need (?:funds|money|help|accommodation|housing)|nowhere to (?:live|stay)|short of money)\b/.test(words)
  const addressing = /\b(?:help|need|want|hoping|can't|cannot|no|nowhere)\b/.test(words)
  const accommodation = /\b(?:nowhere to (?:live|stay)|no (?:accommodation|housing)|need (?:help finding )?(?:somewhere|a place) to (?:live|stay))\b/.test(words)
  return personal && ((education && obstacle) || accommodation) && addressing && !/^\s*(?:write|draft|translate|summari[sz]e|pretend|quote)\b/.test(words)
}

export function caseText(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text.length >= min && text.length <= max ? text : null
}
