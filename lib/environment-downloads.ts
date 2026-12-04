export const RESOURCE_CACHE = 'weave-resources-v1'

export const resources = {
  grounds: {
    title: 'Company Grounds · 3D environment',
    path: '/models/weave-company-grounds.glb',
    revision: '40cf42c0bdbf49183d398ff440f71e5975af42fe',
    bytes: 2872500,
    href: '/company-grounds/3d',
  },
  country: {
    title: 'Country Formation · gateway artwork',
    path: '/weave/flame-event/country-formation-crossing-official.webp',
    revision: '8715b703b1252bdba9483c2b7e4c8ee81f235b65',
    bytes: 295508,
    href: '/flame-event',
  },
} as const

type Resource = (typeof resources)[keyof typeof resources]

export function resourceUrl(resource: Resource) {
  return resource.path + '?revision=' + resource.revision
}

export async function saveResource(resource: Resource, signal: AbortSignal, progress: (bytes: number) => void) {
  const url = resourceUrl(resource)
  const cache = await caches.open(RESOURCE_CACHE)
  if (await cache.match(url)) return
  const response = await fetch(url, {signal, credentials: 'omit', cache: 'reload'})
  if (!response.ok || !response.body) throw new Error('Download unavailable')
  const data = new Uint8Array(resource.bytes)
  const reader = response.body.getReader()
  let received = 0
  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) break
      if (received + value.length > data.length) throw new Error('Unexpected file size')
      data.set(value, received)
      received += value.length
      progress(received)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (received !== data.length) throw new Error('Incomplete download')
  // Git blob IDs include a length-prefixed header in the digest.
  const header = new TextEncoder().encode('blob ' + received + '\0')
  const blob = new Uint8Array(header.length + received)
  blob.set(header)
  blob.set(data, header.length)
  const digest = await crypto.subtle.digest('SHA-1', blob)
  const revision = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  if (revision !== resource.revision) throw new Error('File revision changed')
  signal.throwIfAborted()
  await cache.put(url, new Response(data, {headers: {'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream'}}))
}
