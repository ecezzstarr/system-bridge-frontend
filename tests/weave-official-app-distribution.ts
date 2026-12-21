import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { WEAVE_OFFICIAL_APPS, getWeaveOfficialApp, weaveOfficialAppEntry, weaveOfficialAppRoot } from '../lib/weave-official-apps'
import { officialWeaveAppCsp, officialWeaveAppManifest, officialWeaveAppWorker, renderOfficialWeaveApp } from '../lib/weave-official-app-assets'

assert.equal(getWeaveOfficialApp('weave'), undefined)
assert.equal(getWeaveOfficialApp('com.weave.phone.runtime'), undefined)
assert.equal(new Set(WEAVE_OFFICIAL_APPS.map(a=>a.slug)).size, 2)

// Read the exact inline nodes emitted by our fixture renderer; this is not HTML sanitization.
function fixtureInlineCode(html: string, tag: 'script' | 'style') {
  const open = '<' + tag + '>'
  const close = '</' + tag + '>'
  const start = html.indexOf(open)
  assert.notEqual(start, -1, 'Expected the renderer to emit an inline ' + tag)
  const end = html.indexOf(close, start + open.length)
  assert.notEqual(end, -1, 'Expected the inline ' + tag + ' to close')
  return html.slice(start + open.length, end)
}

for (const app of WEAVE_OFFICIAL_APPS) {
  const html = renderOfficialWeaveApp(app)
  const file = renderOfficialWeaveApp(app, false)
  assert.match(html, /rel="manifest"/)
  assert.doesNotMatch(file, /rel="manifest"/)
  const script = fixtureInlineCode(html, 'script')
  const style = fixtureInlineCode(html, 'style')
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
    const bytes=readFileSync('public'+icon.src.split('?')[0])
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

type Handler = (event: { preventDefault(): void }) => void
class TestNode {
  value = ''
  textContent = ''
  checked = false
  hidden = false
  id = ''
  children: TestNode[] = []
  listeners = new Map<string, Handler>()
  addEventListener(name: string, handler: Handler) { this.listeners.set(name, handler) }
  fire(name: string) { this.listeners.get(name)?.({ preventDefault() {} }) }
  append(...nodes: TestNode[]) { this.children.push(...nodes) }
  replaceChildren() { this.children = [] }
  focus() {}
  reset() {}
}
const storage = new Map<string, string>()
let serial = 0
function openApp(app: typeof WEAVE_OFFICIAL_APPS[number]) {
  const nodes = new Map<string, TestNode>()
  const get = (id: string) => {
    if (!nodes.has(id)) nodes.set(id,new TestNode())
    return nodes.get(id)!
  }
  const script = fixtureInlineCode(renderOfficialWeaveApp(app), 'script')
  new Script(script).runInNewContext({
    location: { protocol:'file:' },
    document: { body:{dataset:{app:app.slug,mode:app.mode}}, getElementById:get,
      createElement:()=>new TestNode(), createTextNode:(text:string)=>Object.assign(new TestNode(),{textContent:text}) },
    localStorage: { getItem: (key:string)=>storage.get(key), setItem:(key:string,value:string)=>storage.set(key,value) },
    window: { addEventListener() {}, confirm:()=>true },
    crypto: { randomUUID:()=>String(++serial) },
  })
  return get
}

const first = openApp(WEAVE_OFFICIAL_APPS[0])
first('title').value = 'Sampling note'
first('body').value = '<b>Keep text literal</b>'
first('entry').fire('submit')
assert.equal(first('status').textContent, 'Note saved.')
assert.equal(first('record-list').children[0].children[1].textContent, '<b>Keep text literal</b>')
const reopened = openApp(WEAVE_OFFICIAL_APPS[0])
assert.equal(reopened('result-count').textContent, '1 note')
reopened('filter').value = 'no match'
reopened('filter').fire('input')
assert.equal(reopened('result-count').textContent, 'No matches.')

const work = openApp(WEAVE_OFFICIAL_APPS[1])
assert.equal(work('result-count').textContent, 'No tasks yet.')
work('title').value = 'Confirm handoff'
work('date').value = '2026-12-04'
work('entry').fire('submit')
assert.equal(work('status').textContent, 'Task saved.')
const checkbox = work('record-list').children[0].children[0].children[0]
checkbox.checked = true
checkbox.fire('change')
assert.equal(work('result-count').textContent, '1 of 1 complete')
assert.equal(openApp(WEAVE_OFFICIAL_APPS[1])('result-count').textContent, '1 of 1 complete')

console.log('PASS: both independent apps have scoped installers, standalone downloadable builds and isolated offline caches.')
