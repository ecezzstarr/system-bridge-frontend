'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

function configuration(input, revision, root) {
  assert.match(revision, /^[a-f0-9]{40}$/)
  assert.equal(input.releaseSha, revision, 'Release mismatch')
  const db = new URL(input.databaseUrl)
  assert.equal(db.protocol, 'postgresql:')
  assert.equal(db.hostname, '127.0.0.1')
  assert.equal(db.search + db.hash, '')
  assert.equal(db.username, 'weave_app')
  assert.ok(db.password && /^\/[a-z][a-z0-9_]+$/.test(db.pathname))
  assert.ok(typeof input.authSecret === 'string' && Buffer.byteLength(input.authSecret) >= 32)
  assert.ok(Number.isInteger(input.port) && input.port >= 1024 && input.port <= 65535)
  assert.ok(path.isAbsolute(input.mediaRoot))
  const loopback = 'http://127.0.0.1:' + input.port
  const origin = input.canonicalOrigin === undefined ? loopback : input.canonicalOrigin
  assert.ok(origin === loopback || origin === 'https://weavingsystem.online', 'Unsupported canonical origin')
  const media = fs.realpathSync(input.mediaRoot)
  const rel = path.relative(fs.realpathSync(root), media)
  assert.ok(rel.startsWith('..' + path.sep) || path.isAbsolute(rel))
  assert.ok(fs.statSync(media).isDirectory())
  assert.ok(input.windowsReleaseLedger === undefined || typeof input.windowsReleaseLedger === 'boolean',
    'Invalid Windows release ledger selection')
  assert.ok(input.windowsPhonePush === undefined || typeof input.windowsPhonePush === 'boolean',
    'Invalid Windows phone push selection')
  const phonePush = input.windowsPhonePush === true
  assert.ok(!phonePush || (input.windowsReleaseLedger === true && origin === 'https://weavingsystem.online'),
    'Phone push requires the canonical Windows release ledger and an explicit production opt-in')
  const device = input.originLaptopDeviceId
  assert.ok(device === undefined || (typeof device === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(device)
    && input.windowsReleaseLedger === true && origin === 'https://weavingsystem.online'),
    'Origin appointment requires one exact device ID and explicit canonical Windows ledger opt-in')
  function optionalGitHubToken(value) {
    if (value === undefined) return undefined
    assert.ok(typeof value === 'string' && /^[A-Za-z0-9_-]{20,300}$/.test(value), 'Invalid scoped GitHub credential')
    return value
  }
  const githubCode = optionalGitHubToken(input.githubCodeToken)
  const githubPromotion = optionalGitHubToken(input.githubPromotionToken)
  const model = input.eightLocalCodeModel
  assert.ok(model === undefined || (typeof model === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(model)),
    'Invalid local model name')
  // Only the protected native launcher may appoint an exact internal treasury
  // identity. The app independently verifies its active role and primary wallet.
  const flameTreasury = input.flameTreasuryUserId
  assert.ok(flameTreasury === undefined || (typeof flameTreasury === 'string'
    && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(flameTreasury)
    && (origin === loopback || input.windowsReleaseLedger === true)),
    'Flame treasury requires an exact identity and canonical release ledger opt-in')
  const standardPaystack = input.standardPaystackWallet
  assert.ok(standardPaystack === undefined || (standardPaystack && typeof standardPaystack === 'object' && !Array.isArray(standardPaystack)
    && Object.keys(standardPaystack).every(k=>['providerAuthorized','legalAuthorized','merchantKeySha256'].includes(k)) && typeof standardPaystack.providerAuthorized === 'boolean'
    && typeof standardPaystack.legalAuthorized === 'boolean' && (standardPaystack.merchantKeySha256 === undefined || (typeof standardPaystack.merchantKeySha256==='string' && /^[a-f0-9]{64}$/.test(standardPaystack.merchantKeySha256)))), 'Invalid Standard Paystack wallet authorization')
  assert.ok(!standardPaystack || !(standardPaystack.providerAuthorized || standardPaystack.legalAuthorized) ||
    (input.windowsReleaseLedger === true && origin === 'https://weavingsystem.online' && typeof standardPaystack.merchantKeySha256==='string' && /^[a-f0-9]{64}$/.test(standardPaystack.merchantKeySha256)), 'Standard Paystack requires protected canonical merchant authorization')
  // Protected deployment input only. Flags represent separately verified
  // approvals; passing true does not itself establish legal authorization.
  // Never inherit ambient payment settings into the native application.
  const funding=input.clientTrxFunding
  const fundingKeys=['vaspAuthorized','cryptoPaymentsAuthorized','tronWalletOwnershipVerified']
  assert.ok(funding===undefined||(funding!==null&&typeof funding==='object'&&!Array.isArray(funding)
    && Object.keys(funding).sort().join(',')===fundingKeys.slice().sort().join(',')
    && fundingKeys.every(key=>typeof funding[key]==='boolean')
    && (origin===loopback||input.windowsReleaseLedger===true)),
    'Client TRX funding requires explicit verified native settings and canonical ledger opt-in')
  const fundingEnv=funding?{
    WEAVE_VASP_AUTHORIZED:String(funding.vaspAuthorized),
    WEAVE_CRYPTO_PAYMENTS_AUTHORIZED:String(funding.cryptoPaymentsAuthorized),
    WEAVE_TRON_WALLET_OWNERSHIP_VERIFIED:String(funding.tronWalletOwnershipVerified),
  }:{}
  const githubRead = optionalGitHubToken(input.githubReadToken)
  const githubPackage = optionalGitHubToken(input.githubWindowsPackageToken)
  return { ...fundingEnv, ...(input.windowsReleaseLedger ? { WEAVE_WINDOWS_RELEASE_LEDGER:'1' } : {}),
    ...(device ? { WEAVE_ORIGIN_LAPTOP_DEVICE_ID:device } : {}),
    ...(standardPaystack?.providerAuthorized ? { WEAVE_STANDARD_PAYSTACK_PROVIDER_AUTHORIZED:'1' } : {}),
    ...(standardPaystack?.legalAuthorized ? { WEAVE_STANDARD_PAYSTACK_LEGAL_AUTHORIZED:'1' } : {}),
    ...(standardPaystack?.merchantKeySha256 ? { WEAVE_STANDARD_PAYSTACK_MERCHANT_KEY_SHA256:standardPaystack.merchantKeySha256 } : {}),
    ...(githubCode ? { WEAVE_GITHUB_CODE_TOKEN:githubCode } : {}),
    ...(githubPromotion ? { WEAVE_GITHUB_PROMOTION_TOKEN:githubPromotion } : {}),
    // Retain compatibility validation of historical configuration, but do not forward an arbitrary local model.

    ...(githubRead ? { WEAVE_GITHUB_READ_TOKEN:githubRead } : {}),
    ...(githubPackage ? { WEAVE_GITHUB_WINDOWS_PACKAGE_TOKEN:githubPackage } : {}),
    ...(flameTreasury ? { FLAME_TREASURY_USER_ID:flameTreasury } : {}),
    NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: String(input.port),
    NEXTAUTH_URL: origin, NEXTAUTH_URL_INTERNAL: loopback, WEAVE_PUBLIC_ORIGIN: origin,
    NEXTAUTH_SECRET: input.authSecret,
    DATABASE_URL: input.databaseUrl, WEAVE_MEDIA_ROOT: media, WEAVE_RELEASE_SHA: revision,
    NEXT_TELEMETRY_DISABLED: '1', WEAVE_PUSH_OWNER_SCHEMA: '1', WEAVE_DISABLE_PUSH_WORKER: phonePush ? '0' : '1' }
}

async function main() {
  assert.equal(process.platform, 'win32')
  assert.equal(process.arch, 'x64')
  assert.ok(!process.stdin.isTTY, 'Supply protected configuration via stdin')
  let raw = ''
  for await (const chunk of process.stdin) {
    raw += chunk
    assert.ok(raw.length <= 16384)
  }
  assert.ok(!fs.readdirSync(__dirname).some(n => n.toLowerCase().startsWith('.env')))
  const revision = fs.readFileSync(path.join(__dirname, 'release-sha.txt'), 'utf8').trim()
  const env = configuration(JSON.parse(raw), revision, __dirname)
  for (const key of ['SystemRoot', 'windir', 'TEMP', 'TMP']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const server = spawnSync(process.execPath, ['server.js'], { cwd: __dirname, env, stdio: ['ignore','inherit','inherit'] })
  process.exitCode = server.status ?? 1
}
if (require.main === module) main().catch(() => { console.error('Candidate startup refused.'); process.exitCode = 1 })
module.exports = { configuration }
