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
      { src: '/weave-app-icons/192.png?v=4', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/weave-app-icons/512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }
}
