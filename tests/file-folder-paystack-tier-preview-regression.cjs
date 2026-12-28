const fs = require('fs')
const path = require('path')
const assert = require('assert')
const root = path.resolve(__dirname, '..')
const read = p => fs.readFileSync(path.join(root, p), 'utf8')

const homepage = read('app/company-overview/page.tsx')
const grounds = read('app/company-grounds/page.tsx')
assert.ok(grounds.includes('href="/file-folder-preview"'), 'New Company Grounds routes visitors into tier previews')
const purchase = read('app/file-folder/page.tsx')
const preview = read('app/file-folder-preview/page.tsx')
const manifest = read('app/manifest.ts')
const icon = '/weave-app-icons/presence-20261222-192.png'
assert.ok(manifest.includes(icon) && preview.includes('src="' + icon + '"') && preview.includes('src="/weave-logo.svg?v=4"'),
  'The preview uses the official wordmark and the same icon as the installable app')
const bridgePurchase = read('components/bridge/file-folder-purchase.tsx')
const bridgeArrival = read('components/bridge/bridger-bridge-radiance-arrival.tsx')
const verify = read('app/api/bridge/file-folder/paystack/verify/route.ts')

assert.match(homepage, /Purchase · TRX/)
assert.match(purchase, /paymentMethod: asset/)
assert.ok(purchase.includes('quoteToken')&&purchase.includes("depositMethods.includes('USDT')"),'USDT appears only after server readiness and exact quote')
assert.doesNotMatch(purchase, /Paystack|setPaymentMethod/)
assert.match(purchase, /Request a Pro quote/)
const purchaseApi = read('app/api/bridge/file-folder/purchase/route.ts')
assert.ok(purchaseApi.includes("body.paymentMethod !== 'trx' && body.paymentMethod !== 'usdt'")&&purchaseApi.includes('readFileFolderUsdtQuote'),'Only authorized TRON assets; USDT requires server quote')
assert.match(purchaseApi, /64-character TRON transaction hash/)
assert.doesNotMatch(purchaseApi, /initializePaystackTransaction/)
const staff = read('lib/department-entry-paystack.ts')
assert.match(staff, /initializePaystackTransaction/)
assert.match(staff, /payment_type: 'department_entry_ticket'/)
assert.ok(purchase.includes("params.get('tier')") && purchase.includes("requestedTier === 'plus'"),
  'Tier-specific preview links select the corresponding purchase tier')
assert.ok(preview.includes("id: 'standard'") && preview.includes("id: 'pro'") && preview.includes("id: 'premium'") && preview.includes("id: 'plus'"),
  'Preview describes all four File Folder types separately')
assert.ok(preview.includes('Systems in this environment') && preview.includes('href="/client/login"'),
  'The public preview distinguishes tier systems from private Client sign-in')
for (const tier of ['standard','pro','premium','plus']) {
  const asset = '/weave/file-folder-preview/' + tier + '.webp'
  assert.ok(preview.includes(asset) && fs.statSync(path.join(root, 'public', asset)).size > 10000,
    'Preview has a full, tier-specific architectural image: ' + tier)
}
assert.match(bridgePurchase, /paymentMethod: 'trx'/)
assert.match(bridgePurchase, /Submit TRX purchase/)
assert.doesNotMatch(bridgePurchase, /Paystack/)
assert.ok(bridgeArrival.includes('FileFolderPurchase') && bridgeArrival.includes('Purchase a Client File Folder'),
  'Bridge AI entry reaches the same File Folder purchase component')
assert.ok(verify.includes('settleFileFolderPaystackPurchase'),
  'Paystack return verifies through the existing File Folder purchase ledger')

console.log('File Folder TRX, staff Paystack and legacy verification checks passed')
