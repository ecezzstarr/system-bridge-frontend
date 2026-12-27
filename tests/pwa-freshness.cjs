const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const listeners = {}
const fetched = []
const matched = []
const deleted = []
const preloaded = []
const fetchOptions = []
let claimed = false
const cached = { kind: 'cached-icon' }
const context = {
  URL, Promise, Headers,
  self: {
    addEventListener: (name, handler) => { listeners[name] = handler },
    skipWaiting: () => {},
    location: { origin: 'https://weavingsystem.online' },
    clients: { claim: async () => { claimed = true } },
  },
  caches: {
    open: async () => ({ addAll: async urls => { preloaded.push(...urls) } }),
    keys: async () => ['weave-v4', 'weave-v5', 'weave-v6', 'weave-v7', 'weave-v8', 'weave-v9', 'weave-official-app:weave-field-notes:1', 'weave-resources-v1', 'unrelated-cache'],
    delete: async name => { deleted.push(name) },
    match: async request => { matched.push(request.url); return cached },
  },
  fetch: async (request, options) => { fetched.push(request.url); fetchOptions.push(options); return { kind: 'active-release' } },
}
vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), context)

async function fetchRequest(path, mode) {
  let response
  listeners.fetch({ request: { url: `https://weavingsystem.online${path}`, mode, method: 'GET', headers: new Headers() }, respondWith: result => { response = result } })
  return await response
}

;(async () => {
  for (const [path, mode] of [['/agent/food-order', 'navigate'], ['/agent/distribution', 'navigate'], ['/api/health', 'cors'], ['/_next/static/new-release.js', 'cors']]) {
    assert.equal((await fetchRequest(path, mode)).kind, 'active-release')
  }
  assert.equal(matched.length, 0, 'Screens, health, and runtime scripts cannot use cached responses')
  assert.equal(fetched.length, 4)
  assert.equal(await fetchRequest('/weave-apps/weave-field-notes/index.html', 'navigate'), undefined, 'The core worker hands off first-party app navigation to its scoped worker')
  assert.equal(fetched.length, 4)
  assert.equal((await fetchRequest('/weave-logo.svg?v=4', 'cors')).kind, 'cached-icon')
  for (const path of ['/manifest.webmanifest', '/manifest.json', '/carrier/manifest.webmanifest', '/system-switch/manifest.webmanifest', '/lifestyle/manifest.webmanifest']) {
    assert.equal((await fetchRequest(path, 'cors')).kind, 'active-release')
    assert.equal(fetchOptions.at(-1).cache, 'no-store', 'Manifest always revalidates, bypassing the HTTP cache')
  }
  assert.deepEqual(matched, ['https://weavingsystem.online/weave-logo.svg?v=4'], 'Manifest never reads Cache Storage')
  let installation
  listeners.install({ waitUntil: result => { installation = result } })
  await installation
  assert.ok(preloaded.includes('/weave-app-icons/presence-20261222-192.png') && preloaded.includes('/weave-app-icons/presence-20261222-maskable-512.png'))
  assert.ok(!preloaded.some(url => url.includes('/manifest.')), 'Installation never precaches mutable manifest metadata')
  const register = fs.readFileSync('components/pwa-register.tsx', 'utf8')
  assert.doesNotMatch(register, /caches\.delete|caches\.keys/, 'User refresh must retain independent apps and current assets')
  let activation
  listeners.activate({ waitUntil: result => { activation = result } })
  await activation
  assert.deepEqual(deleted, ['weave-v4', 'weave-v5', 'weave-v6', 'weave-v7', 'weave-v8'])
  assert.equal(claimed, true)
  console.log('PASS: active release serves app screens/API/scripts; old WEAVE caches are removed on activation')
})().catch(error => { console.error(error); process.exitCode = 1 })
