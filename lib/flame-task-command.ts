/**
 * Personal work tracking is deliberately separate from model messages and
 * operational workshops. These commands never dispatch or schedule work.
 */
export type FlameTaskCommand =
  | { kind: 'track'; title: string }
  | { kind: 'list'; recent?: boolean }
  | { kind: 'complete' | 'cancel'; number: string }
  | { kind: 'invalid'; help: string }

export function flameTaskCommand(message: string): FlameTaskCommand | null {
  const input = message.trim()
  const entry = /^track\s*:\s*([\s\S]*)$/i.exec(input)
  if (entry) {
    const title = entry[1].trim().replace(/\s+/g, ' ')
    if (!title || title.length > 180 || /[\p{Cc}\p{Cf}]/u.test(title))
      return { kind: 'invalid', help: 'Use Track: followed by a task of 1 to 180 characters.' }
    return { kind: 'track', title }
  }
  if (/^(?:show (?:me )?)?my (?:open )?tasks[?.!]*$/i.test(input)) return { kind: 'list' }
  if (/^(?:show (?:me )?)?(?:my )?recent tasks[?.!]*$/i.test(input)) return { kind: 'list', recent: true }
  const transition = /^(complete|cancel) task (?:#)?([0-9a-f]{12})[.!]?$/i.exec(input)
  if (transition) return {
    kind: transition[1].toLowerCase() as 'complete' | 'cancel',
    number: transition[2].toLowerCase(),
  }
  if (/^(?:complete|cancel) task(?:\s|$)/i.test(input))
    return { kind: 'invalid', help: 'Use Complete task #ID or Cancel task #ID with an ID from My tasks.' }
  return null
}
