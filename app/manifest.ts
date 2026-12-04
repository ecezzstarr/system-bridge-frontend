import type { MetadataRoute } from 'next'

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
      { src: '/play/weave-app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/play/weave-app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/play/weave-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
