// Distinct launcher identities, one same-origin navigation scope and existing authority boundaries.
export const WEAVE_ECOSYSTEM_SCOPE = '/' as const
export const WEAVE_ECOSYSTEM_APPS = [
  { slug: 'carrier', name: 'Carrier', description: 'The free public web: watch, discover, converse and explore the internet and Weave ecosystem.', startUrl: '/carrier', manifestUrl: '/carrier/manifest.webmanifest', access: 'Free public access; no Weave membership required.' },
  { slug: 'system-switch', name: 'System Switch', description: 'The bridge into Weave’s shared interactive world and participant systems.', startUrl: '/system-switch/app', manifestUrl: '/system-switch/manifest.webmanifest', access: 'Free installation; existing participation and account permissions apply.' },
  { slug: 'lifestyle', name: 'Lifestyle', description: 'Explore Weave participation, everyday activities, Sunshine and eligible work; open public Carrier directly.', startUrl: '/lifestyle', manifestUrl: '/lifestyle/manifest.webmanifest', access: 'Free installation and public exploration; existing Lifestyle membership, job and operational permissions apply.' },
] as const
export type WeaveEcosystemApp = typeof WEAVE_ECOSYSTEM_APPS[number]
export function ecosystemApp(slug: string) { return WEAVE_ECOSYSTEM_APPS.find(app => app.slug === slug) }
export function ecosystemManifest(app: WeaveEcosystemApp) {
  return {
    id: '/'+app.slug, name: app.name + ' · Weave of Presence', short_name: app.name, description: app.description,
    start_url: app.startUrl, scope: WEAVE_ECOSYSTEM_SCOPE, display: 'standalone' as const,
    background_color: '#fbf8f0', theme_color: '#fbf8f0',
    icons: [
      { src: '/weave-app-icons/presence-20261222-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' as const },
      { src: '/weave-app-icons/presence-20261222-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' as const },
      { src: '/weave-app-icons/presence-20261222-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' as const },
      { src: '/weave-app-icons/presence-20261222-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' as const },
    ],
  }
}

// Ordinary in-app navigation: no installation, new account or entitlement is issued.
export const WEAVE_ECOSYSTEM_ENTRANCES = [
  {slug:'weave',name:'Weave',startUrl:'/'},
  ...WEAVE_ECOSYSTEM_APPS,
  {slug:'system-store',name:'System Store',startUrl:'/system-store'},
] as const
