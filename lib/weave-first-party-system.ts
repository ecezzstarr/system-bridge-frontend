export const WEAVE_FIRST_PARTY_SYSTEM = {
  publicSlug: 'weave',
  weaveSystemId: 'weave-core',
  systemName: 'Weave',
  shortName: 'WEAVE',
  summary: 'The official company app of Weave of Presence Ltd: departments, File Folders, Customer Doors, commerce, participation and Administrations. Part of one ecosystem with System Switch, Lifestyle, Carrier and other systems.',
  category: 'WEAVE',
  packageType: 'pwa',
  publisherName: 'WEAVE Administrations',
  iconUrl: '/icon.svg?v=4',
  price: 0,
  currency: 'NGN',
  manifestUrl: '/manifest.webmanifest',
  startUrl: '/',
} as const

export function getWeaveFirstPartyVersion() {
  const revision = String(process.env.K_REVISION || process.env.GITHUB_SHA || process.env.GIT_COMMIT || '').trim()
  return revision ? revision.slice(0, 18) : 'current-live'
}
