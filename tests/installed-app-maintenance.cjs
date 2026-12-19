const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const test = require('node:test')
const { equal, match, rejects } = require('node:assert/strict')
const src = readFileSync(process.argv[2] || 'public/sw.js', 'utf8')
const origin = 'https://weavingsystem.online'
function run(path, result, options = {}) {
  const listeners = {}
  let promise
  let calls = 0
  runInNewContext(src, {
    URL, Response, self: { location: { origin }, addEventListener: (k, v) => { listeners[k] = v } },
    fetch: async () => { calls++; if (result instanceof Error) throw result; return result },
    caches: { match: async () => undefined },
  })
  listeners.fetch({
    request: { url: new URL(path, origin).href, mode: 'navigate', method: 'GET', headers: new Headers(), ...options },
    respondWith: p => { promise = p },
  })
  return { promise, calls: () => calls }
}

test('raw tunnel 530 on a phone refresh yields local maintenance, once', async () => {
  const runResult = run('/?from=mobile-private', new Response('Error 1033', { status: 530 }))
  const response = await runResult.promise
  equal(response.status, 503)
  equal(response.headers.get('cache-control'), 'no-store')
  match(response.headers.get('content-security-policy'), /form-action 'none'/)
  const html = await response.text()
  match(html, /System in maintenance/)
  match(html, /Please try again later/)
  equal(html.includes('mobile-private'), false)
  equal(runResult.calls(), 1)
})
test('disconnected network gives same notice without a second request', async () => {
  const r = run('/login', new Error('network offline'))
  equal((await r.promise).status, 503)
  equal(r.calls(), 1)
})
test('real healthy app, access blocks, existing maintenance and redirects pass through', async () => {
  for (const response of [
    new Response('healthy'), new Response('forbidden', { status:403 }),
    new Response('maintenance', { status:503, headers:{ 'X-Weave-Continuity': 'maintenance' } }),
    Response.redirect('https://public.weavingsystem.online/',307), { status:0, type:'opaqueredirect' },
  ]) equal(await run('/', response).promise, response)
})
test('writes, callbacks, health, RSC, assets and foreign origins are not replaced', async () => {
  const unavailable = new Response('raw', { status: 530 })
  for (const [path, options] of [
    ['/login', {method:'POST'}], ['/login', {headers:new Headers({authorization:'test'})}],
    ['/login', {headers:new Headers({rsc:'1'})}], ['/api/health', {}],
    ['/login?_rsc=test', {}], ['/login/callback', {}], ['/icon.svg', {}],
    ['/_next/static/app.js', {mode:'cors'}], ['https://public.weavingsystem.online/', {}],
  ]) equal(await run(path, unavailable, options).promise, unavailable)
  await rejects(run('/api/health', new Error('network offline')).promise, /network offline/)
  equal(run('/weave-apps/weave-workday/', unavailable).promise, undefined)
})
