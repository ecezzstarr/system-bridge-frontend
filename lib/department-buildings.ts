import { AGENT_SPACES } from '@/lib/agent-workplace-catalog'
import { ADMIN_SPACES } from '@/lib/admin-workplace-catalog'
import { departmentRedirectTarget, getWeaveSearchDirectory } from '@/lib/weave-action-search'
import { weavePageCopyForPath } from '@/lib/weave-page-directory'
import { WEAVE_NATIVE_DEPARTMENTS, type NativeDepartment } from '@/lib/weave-native-blueprint'

export type DepartmentBuilding = { title: string; href: string; area: string; access?: string; officialImage?: string }
export const departmentNames = {
  bridger: 'Hope Department', agent: 'Stability Department',
  client: 'Dream Lovely Department', admin: 'Administrations Department · A Time',
} as const

/** Legacy TikTok links remain valid but Hope has one Social Studio entrance. */
export const HOPE_TIKTOK_PUBLICATION_HREF = '/distribution-studio?channel=tiktok'
type FirstWorkshop = { href: string; name: string; action: string }
export const firstWorkshops: Record<NativeDepartment, FirstWorkshop[]> = {
  hope: [
    { href: '/weave/market/prospects', name: 'Prospect Market', action: 'Choose ₦300–₦10,000 profile jobs or ₦300 jobs for assigned unverified numbers. Screenshot, Mandate interaction, then Forensics credit.' },
    { href: '/bridger/my-prospects', name: 'My Prospects', action: 'Contact your prospect, record their reply and follow up.' },
    { href: '/bridger/bridge-ai', name: 'Bridge AI', action: 'When they agree, guide them toward a Client File Folder.' },
    { href: '/distribution-studio', name: 'Social Studio', action: 'TikTok and social publication, prospect search, and daily work guidance.' },
    { href: '/referrals', name: 'Referral Movement', action: 'Invite staff through your own referral entrance and track verified ₦500 rewards.' },
  ],
  stability: [
    { href: '/agent/outlet-training', name: 'Outlet Training', action: 'Learn how to approach a shop and explain the products.' },
    { href: '/agent/work', name: 'Agent Work', action: 'Choose an available company product, approved service or released physical job.' },
    { href: '/weave/reach-delivery', name: 'Physical Jobs', action: 'Review released regional work, its terms and original completion evidence.' },
    { href: '/agent/distribution', name: 'Distribution', action: 'Supply an outlet and record the sale.' },
    { href: '/agent/commissions', name: 'Commissions', action: 'Check your recorded earnings.' },
    { href: '/referrals', name: 'Referral Movement', action: 'Invite staff through your own referral entrance and track verified ₦500 rewards.' },
  ],
  'dream-lovely': [
    { href: '/client/system-switch', name: 'My File Folder estate', action: 'Enter your private grounds to build your mansion, operate your enterprise and open your Customer Door.' },
    { href: '/market', name: 'Open Market', action: 'See the published Customer Doors as customers see them.' },
  ],
  administrations: [
    { href: '/admin/job-publishing', name: 'Job Publishing', action: 'Post online jobs for Bridgers and released physical jobs for regional Agents.' },
    { href: '/admin/control-center', name: 'Control Center', action: 'Review the work that needs an administrator.' },
    { href: '/admin/orders', name: 'Orders and Payments', action: 'Inspect order alerts and payment exceptions.' },
    { href: '/admin/loop-workshop', name: 'Loop Workshop', action: 'Manage the company’s events and department responsibilities.' },
  ],
}
// Shared tools remain discoverable through company search. Hope lists the
// actual desks used for Bridger work, without linking to other directories.
const hopeWorkrooms = new Map<string, string>([
  ['/weave/carrier/bridging', 'Appointed positions'],
  ['/weave/lifestyles/regional-manager/hope-outreach', 'Outreach'],
  ['/bridger/email-outreach', 'Outreach'],
  ['/bridger/river-call-outreach', 'Outreach'],
  ['/communications', 'Conversations'],
  ['/bridger/ai-video-call', 'Conversations'],
  ['/bridger/numbers', 'Conversations'],
  ['/bridger/video-studio', 'Publication tools'],
  ['/video-ad-studio', 'Publication tools'],
  ['/bridger/working-manual', 'Guidance and support'],
  ['/bridger/crossing-notebook', 'Guidance and support'],
  ['/weave/lifestyles/support', 'Guidance and support'],
  ['/weave/lifestyles/sunshine/presence', 'Guidance and support'],
  ['/flame', 'Guidance and support'],
  ['/bridger/flame-of-hope', 'Rewards'],
])
const sharedWorkrooms: Record<Exclude<NativeDepartment,'hope'>, readonly string[]> = {
  stability: ['/electrolyte','/ember','/weave/carrier/food','/weave/lifestyles/support','/weave/lifestyles/sunshine/presence','/communications','/communications?tab=bridgers','/flame'],
  'dream-lovely': ['/wallet/deposit-withdraw','/ledger','/receipts','/system-store','/enterprise/legions-notebook','/echo','/flame'],
  administrations: ['/communications','/communications?tab=clients','/company/formation','/weave/lifestyles/support','/authority/workshops','/flame'],
}
// These functions already have direct links inside the named primary workshop.
export const nestedWorkshopDoors: Partial<Record<NativeDepartment,{parent:string; paths:ReadonlySet<string>}>> = {
  stability: {parent:'/agent/work', paths:new Set(['/agent/cakes','/agent/creative','/weave/carrier/food'])},
  administrations: {parent:'/admin/control-center', paths:new Set([
    '/admin/regional-operations',
    '/admin/notification-health',
    '/admin/company-movement',
    '/admin/food-distribution-employment',
    '/weave/lifestyles/support',
    '/admin/regional-manager-applications',
    '/admin/pro-regional-manager-activations',
    '/admin/pro-regional-manager-applications',
    '/admin/code-workshop',
    '/admin/company-active-wallet',
    '/admin/pro-file-number-verifications',
  ])},
}
const accountPages = new Set(['/client/staff-workspace','/client/pro-activation','/client/presence','/agent/presence'])

export function departmentBuildings(department: NativeDepartment, pages: readonly string[]): DepartmentBuilding[] {
  const role = WEAVE_NATIVE_DEPARTMENTS[department].role
  const pageSet = new Set(pages)
  if (department === 'hope') {
    const directory = new Map(getWeaveSearchDirectory(role).map(item => [item.href, item]))
    const buildings: DepartmentBuilding[] = []
    for (const step of firstWorkshops.hope) {
      if (pageSet.has(step.href)) buildings.push({ title: step.name, href: step.href, area: 'Daily work', access: directory.get(step.href)?.access })
    }
    for (const [href, area] of hopeWorkrooms) {
      const item = directory.get(href)
      if (item && pageSet.has(href)) buildings.push({ title: item.title, href, area, access: item.access })
    }
    return buildings
  }
  // The former Work Desks are catalogs feeding the same building entrances.
  // Keep original product imagery attached to its real workstation; never
  // introduce a second navigation tree or new transaction storage.
  const officialImageByHref = new Map(
    [...AGENT_SPACES.flatMap(space=>space.stations),
     ...ADMIN_SPACES.flatMap(space=>space.stations)]
      .filter(station=>Boolean(station.officialImage))
      .map(station=>[station.href,station.officialImage!] as const),
  )
  const doors = new Map<string, DepartmentBuilding>()
  if(pageSet.has('/flame')) doors.set('/flame',{title:'Flame',href:'/flame',area:'Shared WEAVE intelligence'})
  const starters = firstWorkshops[department]
  const shared = new Set(sharedWorkrooms[department])
  const prefix = '/' + role + '/'
  function belongs(href:string) {
    const path = href.split(/[?#]/)[0]
    if (!pageSet.has(path) || departmentRedirectTarget(path) || accountPages.has(path)) return false
    if (starters.some(step => step.href === href) || shared.has(href)) return true
    return href === path && path.startsWith(prefix) && !/\/(dashboard|login|register)$/.test(path)
  }
  for (const item of getWeaveSearchDirectory(role)) {
    if (!belongs(item.href)) continue
    doors.set(item.href, { title:item.title, href:item.href, area:item.department, access:item.access, officialImage:officialImageByHref.get(item.href) })
  }
  // Preserve new role-owned tools, including administrative queues, before
  // they receive a catalog entry. Never promote a legacy redirect to a door.
  for (const path of pages) {
    if (!belongs(path) || doors.has(path)) continue
    const step = starters.find(item => item.href === path)
    const copy = weavePageCopyForPath(path)
    const title = step?.name ?? copy?.title ?? path.split('/').at(-1)!.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ')
    doors.set(path, { title, href:path, area:'Department workshops', officialImage:officialImageByHref.get(path) })
  }
  return [...doors.values()]
}
