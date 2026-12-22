import type { MetadataRoute } from 'next'

// Keep the manifest URL and app identity stable while allowing browsers to revalidate launcher metadata.
export const dynamic = 'force-dynamic'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'WEAVE of Presence — System Switch — Bridge of Radiance',
    short_name: 'WEAVE',
    description: 'Interaction in Motion: people, ideas, opportunities, value and livelihood in one living WEAVE environment.',
    id: '/',
    scope: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#06152e',
    theme_color: '#06152e',
    icons: [
      { src: '/weave-app-icons/presence-20261222-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/weave-app-icons/presence-20261222-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/weave-app-icons/presence-20261222-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/weave-app-icons/presence-20261222-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
