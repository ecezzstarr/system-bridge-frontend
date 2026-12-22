// Exercise the actual handlers with isolated owner, usage and persistence adapters.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')

const modules = {}
function load(path) {
  const exports = {}
  const result = ts.transpileModule(fs.readFileSync(path + '.ts', 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
    reportDiagnostics: true
  })
  assert.equal(result.diagnostics.length, 0)
  vm.runInNewContext(result.outputText, {
    exports, console, require(name) {
      assert.ok(name in modules, name)
      return modules[name]
    }
  })
  return exports
}

for (const name of ['file-folder-line-trial','file-folder-generative-formation','file-folder-formation-engine',
  'file-folder-platform-projects','file-folder-source-engine','company-flame']) {
  modules['@/lib/' + name] = load('lib/' + name)
}

const saved = [], usage = [], replies = []
const client = {id:'test-client', name:'Example', file_number:'file-1'}
let active = true
async function sql(strings, ...values) {
  const query = strings.join('?')
  if (query.includes('required(table_name,column_name)')) return [{ready:true}]
  assert.doesNotMatch(query,/CREATE TABLE IF NOT EXISTS client_generated_formations/i,'Installed restricted trial fixture must not execute owner DDL')
  if (/FROM client_file_folders|FROM users\s+WHERE id=/.test(query)) return active ? [client] : []
  if (query.includes('INSERT INTO client_generated_formations')) {
    assert.deepEqual(values.slice(0, 2), [client.id, client.file_number])
    const formation = {id: String(saved.length+1), specification: JSON.parse(values[2])}
    saved.push(formation)
    return [formation]
  }
  if (query.includes('FROM client_generated_formations')) {
    assert.deepEqual(values, [client.id, client.file_number])
    return saved
  }
  if (query.includes('WITH instruction AS')) {
    replies.push(values.at(-1))
    return [{content: replies.at(-1)}]
  }
  return []
}
const noop = async () => {}
Object.assign(modules, {
  'next/server': {NextResponse: Response},
  '@/lib/client-file-folder': {getFileFolderDb: () => sql, ensureClientFileFolderSchema: noop},
  '@/lib/client-vault': {resolveClientToken: async token => token==='test' ? client.id : null},
  '@/lib/client-system-workshop': {ensureClientWorkshopSchema: noop},
  '@/lib/client-file-folder-world': {ensureFileFolderWorldSchema: noop},
  '@/lib/client-money-environment': {ensureClientMoneyEnvironment: noop},
  '@/lib/weave-creative-production': {flameCreativeIntent: () => null},
  '@/lib/flame-web-search': {flameWebQuery: () => null},
  '@/lib/flame-usage': {withFlameUsage: async (owner, role, type, run) => {
    usage.push([owner, role, type])
    return run()
  }},
  '@/lib/personal-flame': {},
  '@/app/api/client/file-folder-world/route': {POST: () => assert.fail('No workshop action allowed')}
})
const plans = load('app/api/client/generated-formations/route')
const flame = load('app/api/client/bridge-ai/route')
const request = (body, token='test') => ({headers: new Headers({authorization:'Bearer '+token}), json:async()=>body})
async function run() {
  const plan = {action:'propose', description:'Build a manufacturing company for distribution.', systemKind:'auto'}
  const chat = {message:'Simulate production 20 and packing 12'}
  assert.equal((await plans.POST(request(plan,'wrong'))).status,401)
  assert.equal((await flame.POST(request(chat,'wrong'))).status,401)
  active = false
  assert.equal((await plans.POST(request(plan))).status,403)
  assert.equal((await flame.POST(request(chat))).status,409)
  active = true
  const lineTrial = {production:20, packing:12, finished:1000, active:true}
  for (const bad of [null, {production:12}, {packing:30,production:11}]) {
    assert.equal((await plans.POST(request({...plan, lineTrial:bad}))).status,400)
  }
  assert.equal((await plans.POST(request({...plan, systemKind:'creative', lineTrial}))).status,400)
  assert.equal(saved.length,0)
  assert.equal((await plans.POST(request(plan))).status,201)
  assert.equal((await plans.POST(request({...plan, lineTrial}))).status,201)
  assert.equal((await plans.POST(request({...plan, lineTrial:{...lineTrial, packing:20}}))).status,201)
  const data = await (await plans.GET(request({}))).json()
  assert.equal(data.formations.length,3)
  const [legacy, original, copy] = data.formations.map(row => row.specification)
  assert.equal(legacy.lineTrial,undefined)
  assert.deepEqual(original.lineTrial,{production:20,packing:12})
  assert.deepEqual(copy.lineTrial,{production:20,packing:20})
  assert.equal(copy.reality,'conceptual')
  assert.equal(usage.length,0)
  const response = await flame.POST(request(chat))
  assert.equal(response.status,200)
  assert.match((await response.json()).message.content,/9 dispatched and 9 queued.*16/)
  assert.deepEqual(usage,[[client.id,'client','native_reply']])
  assert.equal(replies.length,1)
  assert.equal(saved.length,3)
  console.log('Trial API owner checks, saved revisions and read-only Flame estimate passed')
}
run().catch(error => { console.error(error); process.exitCode=1 })
