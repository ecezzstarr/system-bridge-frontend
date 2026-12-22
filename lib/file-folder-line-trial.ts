// A one-minute, initially empty line. One unit of spacing takes one second
// of travel. The packer's cycle includes one second to clear the press.
// Backlog beyond the six infeed slots waits at the source, outside the belt.
export const TRIAL_SECONDS = 60
export const LINE_RATES = [10, 12, 15, 20, 30] as const
export type LineRate = typeof LINE_RATES[number]
export type LineSettings = { production: LineRate; packing: LineRate }
export const DEFAULT_LINE: LineSettings = { production: 20, packing: 12 }
export const INFEED = 6
export const EXIT = 4

type Parcel = {
  id: number
  position: number // belt slots relative to the press
  packed: boolean
}
export type LineFrame = {
  time: number
  produced: number
  moving: number
  waiting: number
  packing: number
  finished: number
  upstream: number
  press: number
  parcels: Parcel[]
}

// Project from absolute time so pause, seek and a change of rates all
// reproduce the same experiment independently of the device's frame rate.
export function projectLine(settings: LineSettings, seconds: number): LineFrame {
  const time = Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, TRIAL_SECONDS)) : 0
  const frame: LineFrame = {
    time, produced: 0, moving: 0, waiting: 0, packing: 0, finished: 0,
    upstream: 0, press: 0, parcels: [],
  }
  if (!LINE_RATES.includes(settings.production) || !LINE_RATES.includes(settings.packing)) return frame
  const interval = 60 / settings.production
  const cycle = 60 / settings.packing
  let nextStart = 0
  let ahead = Infinity
  for (let born = interval; born <= time; born += interval) {
    const id = ++frame.produced
    const arrival = born + INFEED
    const start = Math.max(arrival, nextStart)
    nextStart = start + cycle
    const departure = nextStart - 1
    if (time >= departure + EXIT) {
      frame.finished++
      continue
    }
    let position = 0
    if (time < start) {
      position = Math.min(time - arrival, ahead - 1)
      if (position < time - arrival) frame.waiting++
      else frame.moving++
    } else if (time < departure) {
      frame.packing = 1
      const stroke = (time - start) / (cycle - 1)
      frame.press = Math.min(1, stroke * 4, (1 - stroke) * 4)
    } else {
      frame.moving++
      position = time - departure
    }
    ahead = position
    if (position < -INFEED) frame.upstream++
    else frame.parcels.push({ id, position, packed: time >= departure })
  }
  return frame
}

export function compareLine(settings: LineSettings) {
  const { production, packing } = settings
  const limiting: keyof LineSettings | null = production === packing ? null : production < packing ? 'production' : 'packing'
  const rate = production > packing ? production : packing
  const balanced = { production: rate, packing: rate }
  const current = projectLine(settings, TRIAL_SECONDS)
  const proposed = projectLine(balanced, TRIAL_SECONDS)
  return { limiting, balanced, current, proposed }
}

// Reconstruct only the two rate controls. Computed counts and any claimed
// operational status are never accepted from a saved plan or client payload.
export function readLineSettings(value: unknown): LineSettings | null {
  if (!value || typeof value !== 'object' || !('production' in value) || !('packing' in value)) return null
  const { production, packing } = value
  function isRate(rate: unknown): rate is LineRate {
    return LINE_RATES.some(candidate => candidate === rate)
  }
  return isRate(production) && isRate(packing) ? { production, packing } : null
}

// The workshop and the authenticated File Folder Flame support thread share
// this read-only calculator. It cannot dispatch workshop actions.
export function lineTrialReply(message: string): string | null {
  const match = message.trim().match(/^(?:flame[, ]+)?(?:please +)?(?:simulate|try|test) +production +(\d{1,4})(?: *\/min)? +(?:and +)?packing +(\d{1,4})(?: *\/min)?[.!?]?$/i)
  if (!match) return null
  const settings = readLineSettings({ production: Number(match[1]), packing: Number(match[2]) })
  if (!settings) return 'Choose ' + LINE_RATES.join(', ') + ' units per minute for each stage. Try “Simulate production 20 and packing 12”.'
  const { current, proposed, balanced, limiting } = compareLine(settings)
  const suggestion = limiting
    ? 'Raising ' + limiting + ' to ' + balanced[limiting] + '/min would bring dispatch to ' + proposed.finished + ' in the first minute.'
    : 'The rates are balanced. Units still on the belt need time to reach dispatch.'
  return 'In a 60-second simulation starting empty, production at ' + settings.production + '/min and packing at ' +
    settings.packing + '/min give ' + current.finished + ' dispatched and ' + current.waiting + ' queued. ' + suggestion +
    ' You can inspect the line in Formation workshop → Trial. This estimate leaves your plan and equipment unchanged.'
}
