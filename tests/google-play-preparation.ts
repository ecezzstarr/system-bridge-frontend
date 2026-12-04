import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import manifest from '../app/manifest'
import { buildPlayAssociation, WEAVE_PLAY_PACKAGE } from '../lib/weave-play-association'

const current = manifest()
const legacy = JSON.parse(readFileSync('public/manifest.json', 'utf8'))
assert.equal(current.id, '/')
assert.equal(current.start_url, '/')
assert.equal(current.scope, '/')
assert.deepEqual(current.icons, legacy.icons)

function verifyPng(path: string, width: number, height: number, colourType: number) {
  const bytes = readFileSync(path)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(bytes.subarray(12, 16).toString(), 'IHDR')
  assert.equal(bytes.readUInt32BE(16), width)
  assert.equal(bytes.readUInt32BE(20), height)
  assert.equal(bytes[24], 8)
  assert.equal(bytes[25], colourType)
  assert.ok(bytes.length < 1024 * 1024)
}
verifyPng('public/play/weave-app-192.png', 192, 192, 6)
verifyPng('public/play/weave-app-512.png', 512, 512, 6)
verifyPng('public/play/weave-maskable-512.png', 512, 512, 6)
verifyPng('public/play/weave-feature-graphic.png', 1024, 500, 2)

for (const invalid of [undefined, '', 'not-configured', 'aa:bb', 'ab'.repeat(32), Array(33).fill('AB').join(':')]) {
  assert.equal(buildPlayAssociation(invalid), null)
}
const cert = Array(32).fill('ab').join(':')
assert.equal(buildPlayAssociation(cert + ',' + cert), null)
assert.deepEqual(buildPlayAssociation(' ' + cert + ' '), [{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: { namespace: 'android_app', package_name: WEAVE_PLAY_PACKAGE, sha256_cert_fingerprints: [cert.toUpperCase()] },
}])
assert.equal(WEAVE_PLAY_PACKAGE, 'online.weavingsystem.app')
console.log('PASS: Play preparation: asset sizes, PWA manifests and exact signing certificate binding.')
