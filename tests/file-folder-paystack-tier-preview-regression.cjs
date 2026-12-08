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
const icon = '/weave-app-icons/192.png'
assert.ok(manifest.includes(icon) && preview.includes('src="' + icon + '"') && preview.includes('src="/weave-logo.svg"'),
  'The preview uses the official wordmark and the same icon as the installable app')
const bridgePurchase = read('components/bridge/file-folder-purchase.tsx')
const bridgeArrival = read('components/bridge/bridger-bridge-radiance-arrival.tsx')
const verify = read('app/api/bridge/file-folder/paystack/verify/route.ts')

assert.ok(homepage.includes('Purchase · Paystack or TRX') && homepage.includes('href="/file-folder"'),
  'Homepage links directly to the public purchase flow with both payment methods')
assert.ok(purchase.includes("useState<'paystack' | 'trx'>('paystack')"),
  'Public purchase exposes Paystack and retains TRX')
assert.ok(purchase.includes("paymentMethod === 'paystack'") && purchase.includes('body.paymentLink'),
  'Public File Folder purchase initializes Paystack and redirects to its checkout URL')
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
assert.ok(bridgePurchase.includes("paymentMethod: 'paystack'") && bridgePurchase.includes('Continue to Paystack'),
  'Bridge AI purchase crossing has a Paystack checkout path')
assert.ok(bridgeArrival.includes('FileFolderPurchase') && bridgeArrival.includes('Purchase a Client File Folder'),
  'Bridge AI entry reaches the same File Folder purchase component')
assert.ok(verify.includes('settleFileFolderPaystackPurchase'),
  'Paystack return verifies through the existing File Folder purchase ledger')

console.log('File Folder Paystack and tier preview regression checks passed')
