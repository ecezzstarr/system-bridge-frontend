const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(path, modules) {
  const module = { exports: {} }
  const js = ts.transpile(fs.readFileSync(path, 'utf8'), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true })
  new Function('module', 'exports', 'require', js)(module, module.exports, name => Object.hasOwn(modules, name) ? modules[name] : require(name))
  return module.exports
}
const manifest = load('lib/regional-standard-kit.ts', {
  '@/scripts/regional-standard-kit-content.json': require('../scripts/regional-standard-kit-content.json'),
})
let auth, lead, appointment, legion
const { GET } = load('app/api/regional-manager/workspace/route.ts', {
  '@/lib/regional-standard-kit': manifest,
  '@/lib/regional-first-work': load('lib/regional-first-work.ts', {}),
  '@/lib/auth-api': { getAuthUser: async () => auth },
  '@/lib/db': { sql: {}, getPool: () => ({ query: async () => ({ rows: appointment ? [{user_id:auth.id}] : [] }) }) },
  '@/lib/legion-employment': { getActiveLegionEmployment: async () => ({ active: legion }) },
  '@/lib/regional-manager-operations': { ensureRegionalOperationsSchema: async () => {}, regionalTeam: async () => lead ? [lead] : [] },
  '@/lib/company-support': {},
  'next/server': { NextResponse: Response },
})
const req = item => ({ nextUrl: new URL('https://example.invalid/api/regional-manager/workspace?libraryItem=' + encodeURIComponent(item)) })
async function main() {
  assert.equal((await GET(req('cover'))).status, 401)
  auth = { id: 'u', role: 'client' }
  assert.equal((await GET(req('cover'))).status, 403)
  auth.role = 'bridger'
  assert.equal((await GET(req('cover'))).status, 403)
  lead = { manager_id: 'r', position: 'Bridger' }
  assert.equal((await GET(req('team-playbook'))).status, 403)
  lead.position = 'Assistant Distribution Manager'
  assert.equal((await GET(req('team-playbook'))).status, 200)
  lead.position = 'Distribution Manager'
  assert.equal((await GET(req('client-guide'))).status, 200)
  legion = true
  assert.equal((await GET(req('cover'))).status, 403)
  legion = false
  appointment = true
  lead = null
  assert.equal((await GET(req('../../Dockerfile'))).status, 404)
  for (const item of manifest.REGIONAL_STANDARD_KIT) {
    const r = await GET(req(item.id))
    assert.equal(r.status, 200, item.id)
    assert.equal(r.headers.get('cache-control'), 'private, no-store')
    assert.equal(r.headers.get('content-type'), item.type)
    assert.equal(r.headers.get('content-disposition'), 'attachment; filename="weave-' + item.file + '"')
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), fs.readFileSync('private/regional-standard-kit/' + item.file))
  }
  assert.equal(new Set(manifest.REGIONAL_STANDARD_KIT.map(x => x.id)).size, manifest.REGIONAL_STANDARD_KIT.length)
  assert.equal(manifest.REGIONAL_STANDARD_KIT.filter(x => x.type === 'image/png').length, 7)
  console.log('Standard kit: authorized regional downloads, scope, safe filenames, no-store and exact file bytes passed')
}
main().catch(error => { console.error(error); process.exitCode=1 })
