/**
 * Personal work tracking is deliberately separate from model messages and
 * operational workshops. These commands never dispatch or schedule work.
 */
export type FlameTaskCommand =
  | { kind: 'track'; title: string }
  | { kind: 'arrival'; title: string; deadline: string }
  | { kind: 'checkArrival'; title: string; departure: string; travel: number }
  | { kind: 'list'; recent?: boolean }
  | { kind: 'complete' | 'cancel'; number: string }
  | { kind: 'invalid'; help: string }

export function flameTaskCommand(message: string): FlameTaskCommand | null {
  const input = message.trim()
  const titleOf = (text: string) => text.trim().replace(/\s+/g, ' ')
  const validTitle = (text: string) => text.length > 0 && text.length <= 180 && !/[\p{Cc}\p{Cf}]/u.test(text)
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/
  if (/^remember (?:that )?i need to be at\b/i.test(input)) {
    const match = /^remember (?:that )?i need to be at (.+) by (\S+?)[.!]?$/i.exec(input)
    if (match && clock.test(match[2]) && validTitle(titleOf(match[1])))
      return { kind: 'arrival', title: titleOf(match[1]), deadline: match[2] }
    return { kind: 'invalid', help: 'Give the place or commitment and a local 24-hour time, for example “Remember I need to be at evening class by 18:00”.' }
  }
  if (/^can i make .+ if i leave at\b/i.test(input)) {
    const match = /^can i make (.+) if i leave at (\S+) and travel takes (\d{1,4}) (?:minutes?|mins?)[?.!]?$/i.exec(input)
    if (match && validTitle(titleOf(match[1])) && clock.test(match[2]) && Number(match[3]) < 1440)
      return { kind: 'checkArrival', title: titleOf(match[1]), departure: match[2], travel: Number(match[3]) }
    return { kind: 'invalid', help: 'Use a local 24-hour departure time and travel time in minutes, for example “Can I make evening class if I leave at 17:30 and travel takes 40 minutes?”' }
  }
  const entry = /^track\s*:\s*([\s\S]*)$/i.exec(input)
  if (entry) {
    const title = titleOf(entry[1])
    if (!validTitle(title))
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
