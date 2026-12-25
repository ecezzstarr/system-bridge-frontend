
const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const ts = require('typescript')
const path = 'app/api/bridge/file-folder/purchase/route.ts'
const input = fs.readFileSync(path, 'utf8')
const code = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const writes = []
const queries = []
const sql = async (strings, ...values) => {
  const query = strings.join('?')
  queries.push(query)
  if (query.includes('INSERT INTO file_folder_purchases')) {
    writes.push({ query, values })
    return [{ id: 'test-order', status: 'pending_admin_confirmation', amount_trx: 180 }]
  }
  return []
}
let walletReferenceUsed=false
const handlers = {
  'node:crypto':require('node:crypto'),
  '@/lib/file-folder-checkout-readiness':{fileFolderCheckoutReady:async()=>true},
  '@/lib/db':{getPool:()=>({connect:async()=>({
    release(){},
    async query(query,values=[]){
      queries.push(query)
      if(query.includes('FROM deposits')&&walletReferenceUsed)return {rows:[{id:'already-used'}]}
      if(query.includes('INSERT INTO file_folder_purchases')){
        writes.push({query,values});return {rows:[{id:'test-order',status:'pending_admin_confirmation',amount_trx:180}]}
      }
      return {rows:[]}
    }
  })})},
  'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status || 200 }) } },
  '@/lib/pg-neon': { neon: () => sql },
  '@/lib/client-file-folder': { ensureClientFileFolderSchema: async () => {} },
  '@/lib/file-folder-pricing': {
    FILE_FOLDER_PRICING: { standardMinimumFlameCoin: 180 },
    getFileFolderTier: () => 'standard',
    isValidFileFolderAmount: () => true,
    fileFolderTierLabel: () => 'Standard',
  },
  '@/lib/api-auth': { requireApiUser: async () => null },
  '@/lib/admin-order-notifications': { notifyAdminOrder: async () => {} },
  '@/lib/company-formation-movement': { recordCompanyFormationMovement: async () => {} },
  '@/lib/system-events': { recordSystemEvent: async () => {} },
  '@/lib/public-flame-movement': {
    publicFlameMovementCodeFromRequest: () => null,
    getPublicFlameMovementAttribution: async () => null,
    recordPublicFlameMovementEvent: async () => {},
  },
  '@/lib/workshop-auth': {}, '@/lib/weave-receipts': {}, '@/lib/client-customer-door-provisioning': {},
}
const exportsObject = {}
vm.runInNewContext(code, {
  exports: exportsObject,
  require: name => { assert.ok(handlers[name], 'No external payment imports: ' + name); return handlers[name] },
  process: { env: {} },
  console,
})
const submit = body => exportsObject.POST({ json: async () => body })
;(async () => {
  const hash = 'A'.repeat(64)
  const input = { buyerName: 'Test business', buyerPhone: '000000000', fileFolderTier: 'standard', amountTrx: 180 }
  assert.equal((await submit({ ...input, paymentMethod: 'paystack', paymentReference: hash })).status, 400)
  assert.equal((await submit({ ...input, paymentMethod: 'trx', paymentReference: 'invalid' })).status, 400)
  assert.equal(queries.length, 0, 'Invalid payment cannot reach the database')
  walletReferenceUsed=true
  assert.equal((await submit({...input,paymentMethod:'trx',paymentReference:hash})).status,409)
  assert.equal(writes.length,0,'A wallet deposit hash cannot also purchase a File Folder')
  walletReferenceUsed=false
  const valid = await submit({ ...input, paymentMethod: 'trx', paymentReference: hash })
  assert.equal(valid.status, 201)
  assert.equal(valid.body.purchase.status, 'pending_admin_confirmation')
  assert.equal(writes.length, 1)
  assert.ok(writes[0].values.includes(hash.toLowerCase()))
  assert.ok(writes[0].values.includes('trx'))
  assert.equal(valid.body.paymentLink, undefined)
  console.log('TRX purchase policy: rejected invalid attempts before writes; valid proof remains pending')
})().catch(error => { console.error(error); process.exitCode = 1 })
