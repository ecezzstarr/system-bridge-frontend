/**
 * Company Loop 2 is a separate scheduled event. Loop 1's Burning River
 * configuration and history must not be overwritten by this schedule.
 * Times are explicit UTC+01:00 (Africa/Lagos).
 */
export const ONE_NIGERIAN_LOOP = {
  key: 'flame-event-02',
  loopNumber: 2,
  name: 'Country Formation',
  title: 'Company Loop 2 — Country Event: Country Formation',
  startsAt: '2026-12-01T00:00:00+01:00',
  endsAt: '2027-02-28T23:59:59.999+01:00',
  flag: ['#008751', '#FFFFFF', '#008751'] as const,
} as const

/** Loop 3 — Self Upliftment — begins immediately after Country Formation closes. Its ending is unannounced. */
export const COMPANY_LOOP_THREE_STARTS_AT = '2027-03-01T00:00:00+01:00' as const
export const COMPANY_LOOP_THREE_TITLE = 'Self Upliftment' as const

export const COMPANY_LOOP_THREE_HOST = 'Millions Can Be Made in a Day (Parade in Motion)' as const
// Lead with the host organization on public cards. Preserve the registry label in published records.
export const COMPANY_LOOP_THREE_ORGANIZATION = 'Parade in Motion' as const
export const COMPANY_LOOP_THREE_HOST_LABEL = `${COMPANY_LOOP_THREE_ORGANIZATION} (Millions Can Be Made in a Day)` as const
export const COMPANY_LOOP_THREE_MOVEMENT = 'From a river to an individual in a parade in moving in motion of the moment' as const
export const COMPANY_LOOP_THREE_OPENING = 'The opening of Weave of Presence in mechanized form' as const
export const COMPANY_LOOP_THREE_PURPOSE = 'Company Loop 3 — Individual Event: Self Upliftment. Hosted by '+COMPANY_LOOP_THREE_HOST+'. '+COMPANY_LOOP_THREE_OPENING+'. '+COMPANY_LOOP_THREE_MOVEMENT+'. Begins March 1, 2027 (UTC+01:00); the event ending and scroll remain to be authored.'

/** Keep the announced opening and host distinct from any income promise or unannounced ending. */
export function hasCompanyLoopThreeStarted(now:Date = new Date()):boolean {
  return now.getTime() >= Date.parse(COMPANY_LOOP_THREE_STARTS_AT)
}

export type OneNigerianRole = 'admin' | 'bridger' | 'agent' | 'client'

/**
 * Sovereign-authored Loop 2 scroll in the original order.
 * Do not normalize grammar, punctuation or merge separate passages by role.
 */
export const ONE_NIGERIAN_SCROLL_PASSAGES = [
  {
    role: 'admin',
    text: "Let us have what is known as bad government. Weave will fix it and it will all be like bad was all a stepping stone for wherever I am, there's a way.",
  },
  {
    role: 'bridger',
    text: 'Hope. Bridgers department: wordings.\n\nAn so we arrived for where faith moves presence follows',
  },
  {
    role: 'agent',
    text: 'Stability Agent department: Where Presence moves family moves with that Stability came into being for who will feed the country if not Weave',
  },
  {
    role: 'admin',
    text: 'Administration: with that saying a new frontier opened before us who are Hope in being.\nA bridge is forming between us and those who have heard of our Burning River soil an outreach from Hope begins in time while Stability sustains',
  },
  {
    role: 'client',
    text: 'Dream Lovely, Lord/Lady ownership department: Weave had promised us presence, the kind like the burning love of God for his creations, the kind that makes a man sings in love after a hard day at work. Our dreams are laid at the file folder where we can be conscious even while sleeping and dreaming lovely cause we have Weave of presence and our legions rotating around our success.',
  },
  {
    role: 'admin',
    text: "Administration department: Hope let's form a bridge with those who has dreams and can dream lovely as we welcome them into the Weave of Presence.",
  },
] as const satisfies ReadonlyArray<{role:OneNigerianRole; text:string}>

export const ONE_NIGERIAN_SCROLL_TEXT = ONE_NIGERIAN_SCROLL_PASSAGES.map(passage => passage.text).join('\n\n')

/** Department identity for route-aware guidance, separate from authored scroll text. */
export const ONE_NIGERIAN_DEPARTMENT_WORDS: Record<OneNigerianRole, {department:string; words:string}> = {
  admin: {department:'Administrations · A Time',words:ONE_NIGERIAN_SCROLL_PASSAGES.filter(item => item.role==='admin').map(item=>item.text).join('\n\n')},
  bridger: {department:'Hope · Bridgers Department',words:ONE_NIGERIAN_SCROLL_PASSAGES[1].text},
  agent: {department:'Stability · Agents Department',words:ONE_NIGERIAN_SCROLL_PASSAGES[2].text},
  client: {department:'Dream Lovely, Lord/Lady ownership department',words:ONE_NIGERIAN_SCROLL_PASSAGES[4].text},
}

export function isOneNigerianLoopActive(now:Date = new Date()):boolean {
  const time = now.getTime()
  return time >= Date.parse(ONE_NIGERIAN_LOOP.startsAt) && time <= Date.parse(ONE_NIGERIAN_LOOP.endsAt)
}

/** The event gateway shares the published UTC+01:00 schedule; it never reuses expired art for Loop 3. */
export function getFlameEventGround(now:Date = new Date()) {
  if (hasCompanyLoopThreeStarted(now)) return 'self-upliftment'
  return isOneNigerianLoopActive(now) ? 'country-formation' : 'burning-river'
}

/** Nigeria's day, not the user's device timezone, controls daily reading. */
export function oneNigerianDayKey(now:Date):string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Africa/Lagos', year:'numeric', month:'2-digit', day:'2-digit',
  }).formatToParts(now)
  const get = (type:string) => parts.find(part=>part.type===type)?.value||''
  return [get('year'),get('month'),get('day')].join('-')
}
