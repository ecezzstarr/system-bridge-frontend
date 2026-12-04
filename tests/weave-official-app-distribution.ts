import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { WEAVE_OFFICIAL_APPS, getWeaveOfficialApp, weaveOfficialAppEntry, weaveOfficialAppRoot } from '../lib/weave-official-apps'
import { officialWeaveAppCsp, officialWeaveAppManifest, officialWeaveAppWorker, renderOfficialWeaveApp } from '../lib/weave-official-app-assets'

assert.equal(getWeaveOfficialApp('weave'), undefined)
assert.equal(getWeaveOfficialApp('com.weave.phone.runtime'), undefined)
assert.equal(new Set(WEAVE_OFFICIAL_APPS.map(a=>a.slug)).size, 2)

for (const app of WEAVE_OFFICIAL_APPS) {
  const html = renderOfficialWeaveApp(app)
  const file = renderOfficialWeaveApp(app, false)
  assert.match(html, /rel="manifest"/)
  assert.doesNotMatch(file, /rel="manifest"/)
  const script = html.match(/<script>([\s\S]+)<\/script>/)?.[1]
  const style = html.match(/<style>([\s\S]+)<\/style>/)?.[1]
  assert.ok(script && style)
  new Script(script)
  const csp = officialWeaveAppCsp()
  for (const source of [script, style]) assert.ok(csp.includes(createHash('sha256').update(source).digest('base64')))
  assert.ok(file.includes('<script>'+script+'</script>'))
  assert.ok(html.includes(app.mode === 'checklist' ? 'id="date"' : 'id="body"'))
  assert.match(script,/\[0-9\]\{4\}/)
  assert.doesNotMatch(script, /\.innerHTML\b|fetch\(/)
  assert.ok(csp.includes("form-action 'none'") && csp.includes("frame-ancestors 'none'"))

  const manifest = officialWeaveAppManifest(app)
  assert.equal(manifest.id, weaveOfficialAppRoot(app))
  assert.equal(manifest.scope, weaveOfficialAppRoot(app))
  assert.equal(manifest.start_url, weaveOfficialAppEntry(app))
  assert.equal(manifest.display, 'standalone')
  manifest.icons.forEach((icon,index)=>{
    const expected=index===0?192:512
    const bytes=readFileSync('public'+icon.src)
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(bytes.readUInt32BE(16),expected)
    assert.equal(bytes.readUInt32BE(20),expected)
  })
  const worker = officialWeaveAppWorker(app)
  new Script(worker)
  assert.ok(worker.includes('weave-official-app:'+app.slug+':'))
  assert.ok(worker.includes('url.pathname !== ENTRY') && worker.includes('keys.filter(key => key.startsWith(PREFIX)'))
  assert.doesNotMatch(worker, /\/api\/|\/login/)

  const download = readFileSync('app/api/system-store/[slug]/download/route.ts','utf8')
  assert.ok(download.indexOf('getWeaveOfficialApp(slug)') < download.indexOf('const sql=getFileFolderDb()'))
  assert.ok(download.includes("renderOfficialWeaveApp(official, false)") && download.includes("'Content-Disposition': 'attachment;"))
}
console.log('PASS: both independent apps have scoped installers, standalone downloadable builds and isolated offline caches.')
