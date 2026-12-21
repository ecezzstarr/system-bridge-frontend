const assert = require('node:assert/strict')
const fs = require('node:fs')

const read = path => fs.readFileSync(path, 'utf8')
const png = bytes => {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}
const icon = read('public/icon.svg')
assert.equal(read('app/icon.svg'), icon, 'Framework metadata and the public icon use the same mark')
const embedded = source => {
  const match = source.match(/xlink:href="data:image\/png;base64,([A-Za-z0-9+/=]+)"/)
  assert.ok(match, 'The icon is self-contained when used as an SVG image')
  return Buffer.from(match[1], 'base64')
}
assert.deepEqual(png(embedded(icon)), [256, 256])
assert.deepEqual(embedded(read('public/weave-logo.svg')), embedded(icon), 'Wordmark and app icon contain the same emblem')
for (const [path, size] of [
  ['weave-app-icons/192.png', 192], ['weave-app-icons/512.png', 512],
  ['apple-icon.png', 180], ['icon-dark-32x32.png', 32], ['icon-light-32x32.png', 32],
]) assert.deepEqual(png(fs.readFileSync('public/' + path)), [size, size])
const manifest = JSON.parse(read('public/manifest.json'))
const worker = read('public/sw.js')
for (const item of manifest.icons) {
  assert.ok(item.src.endsWith('?v=4'))
  assert.ok(read('app/manifest.ts').includes(item.src))
  assert.ok(worker.includes(item.src))
}
for (const layout of ['app/layout.tsx', 'app/client/layout.tsx']) {
  assert.ok(read(layout).includes('/icon.svg?v=4'))
  assert.ok(read(layout).includes('/apple-icon.png?v=4'))
}
assert.ok(worker.includes("icon: '/weave-app-icons/192.png?v=4'"))
console.log('PASS: one emblem across SVG, logo, install icons, metadata and notifications')
