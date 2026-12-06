import { WEAVE_LIFESTYLE_CATALOG } from '@/lib/weave-lifestyle-catalog'
import { AGENT_SPACES } from '@/lib/agent-workplace-catalog'
import { ADMIN_SPACES } from '@/lib/admin-workplace-catalog'
import { getWeaveSearchDirectory } from '@/lib/weave-action-search'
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
    { href: '/weave/market/prospects', name: 'Prospect Market', action: 'Find a prospect to contact.' },
    { href: '/bridger/my-prospects', name: 'My Prospects', action: 'Contact your prospect, record their reply and follow up.' },
    { href: '/bridger/bridge-ai', name: 'Bridge AI', action: 'When they agree, guide them toward a Client File Folder.' },
    { href: '/distribution-studio', name: 'Social Studio', action: 'TikTok and social publication, prospect search, and daily work guidance.' },
    { href: '/referrals', name: 'Referral Movement', action: 'Invite staff through your own referral entrance and track verified ₦500 rewards.' },
  ],
  stability: [
    { href: '/agent/outlet-training', name: 'Outlet Training', action: 'Learn how to approach a shop and explain the products.' },
    { href: '/agent/work', name: 'Agent Work', action: 'Choose a product and check how to order stock.' },
    { href: '/agent/distribution', name: 'Distribution', action: 'Supply an outlet and record the sale.' },
    { href: '/agent/commissions', name: 'Commissions', action: 'Check your recorded earnings.' },
    { href: '/referrals', name: 'Referral Movement', action: 'Invite staff through your own referral entrance and track verified ₦500 rewards.' },
  ],
  'dream-lovely': [
    { href: '/client/system-switch', name: 'My File Folder estate', action: 'Enter your private grounds to build your mansion, operate your enterprise and open your Customer Door.' },
    { href: '/market', name: 'Open Market', action: 'See the published Customer Doors as customers see them.' },
  ],
  administrations: [
    { href: '/admin/control-center', name: 'Control Center', action: 'Review the work that needs an administrator.' },
    { href: '/admin/orders', name: 'Orders and Payments', action: 'Inspect order alerts and payment exceptions.' },
    { href: '/admin/loop-workshop', name: 'Loop Workshop', action: 'Manage the company’s events and department responsibilities.' },
  ],
}
// Shared tools remain discoverable through company search. Hope lists the
// actual desks used for Bridger work, without linking to other directories.
const hopeWorkrooms = new Map<string, string>([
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
  ['/flame', 'Guidance and support'],
  ['/bridger/flame-of-hope', 'Rewards'],
])
const entryOnly = /\/(dashboard|login|register|access-recovery|pro-verification)$/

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
  for (const item of getWeaveSearchDirectory(role)) {
    const path = item.href.split(/[?#]/)[0]
    if (!pageSet.has(path) || entryOnly.test(path) || path === '/' + role) continue
    const href=item.href
    doors.set(href, { title: item.title, href, area: item.department, access: item.access, officialImage:officialImageByHref.get(path) })
  }
  for (const lifestyle of Object.values(WEAVE_LIFESTYLE_CATALOG)) {
    const roles: readonly string[] = lifestyle.roles
    if (roles.includes(role) && pageSet.has(lifestyle.route) && !doors.has(lifestyle.route)) {
      const entrance = '/weave/lifestyles#entrance-' + lifestyle.route.split('/').filter(Boolean).join('-')
      doors.set(lifestyle.route, { title: lifestyle.label, href: entrance, area: 'Lifestyle', access: 'lifestyle' })
    }
  }
  for (const path of pages) {
    if (!path.startsWith('/' + role + '/') || entryOnly.test(path) || doors.has(path)) continue
    const copy = weavePageCopyForPath(path)
    const title = copy?.title ?? path.split('/').at(-1)!.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ')
    doors.set(path, { title, href: path, area: 'Department workshops' })
  }
  return [...doors.values()]
}
