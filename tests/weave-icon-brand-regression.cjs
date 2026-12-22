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
  ['weave-app-icons/presence-20261222-192.png', 192], ['weave-app-icons/presence-20261222-512.png', 512], ['weave-app-icons/presence-20261222-180.png', 180],
  ['weave-app-icons/presence-20261222-maskable-192.png', 192], ['weave-app-icons/presence-20261222-maskable-512.png', 512],
]) assert.deepEqual(png(fs.readFileSync('public/' + path)), [size, size])
// Versioned file names must be aliases of the approved artwork, not newly designed icons.
for (const [original, versioned] of [
  ['weave-app-icons/192.png', 'weave-app-icons/presence-20261222-192.png'],
  ['weave-app-icons/512.png', 'weave-app-icons/presence-20261222-512.png'],
  ['apple-icon.png', 'weave-app-icons/presence-20261222-180.png'],
]) assert.deepEqual(fs.readFileSync('public/' + versioned), fs.readFileSync('public/' + original))
const manifest = JSON.parse(read('public/manifest.json'))
assert.equal(manifest.id, '/')
assert.equal(manifest.scope, '/')
assert.equal(manifest.start_url, '/')
assert.equal(manifest.display, 'standalone')
assert.deepEqual(manifest.icons.map(i=>i.purpose), ['any', 'any', 'maskable', 'maskable'])
assert.deepEqual(manifest.icons.map(i=>i.sizes), ['192x192', '512x512', '192x192', '512x512'])
const worker = read('public/sw.js')
for (const item of manifest.icons) {
  assert.ok(item.src.startsWith('/weave-app-icons/presence-20261222-') && !item.src.includes('?'))
  assert.equal(item.type, 'image/png')
  const bytes = fs.readFileSync('public' + item.src)
  assert.deepEqual(png(bytes), item.sizes.split('x').map(Number))
  if (item.purpose === 'maskable') assert.equal(bytes[25], 2, 'Maskable icon has a solid RGB background')
  assert.ok(read('app/manifest.ts').includes(item.src))
  assert.ok(worker.includes(item.src))
}
for (const layout of ['app/layout.tsx', 'app/client/layout.tsx']) {
  assert.ok(read(layout).includes('/icon.svg?v=4'))
  assert.ok(read(layout).includes('/weave-app-icons/presence-20261222-180.png'))
}
assert.ok(worker.includes("icon: '/weave-app-icons/presence-20261222-192.png'"))
assert.ok(read('app/manifest.ts').includes("id: '/'"))
assert.ok(read('app/manifest.ts').includes("scope: '/'"))
assert.ok(read('app/manifest.ts').includes("start_url: '/'"))
assert.ok(read('app/download/page.tsx').includes('/weave-app-icons/presence-20261222-192.png'))
assert.ok(read('app/download/page.tsx').includes('Still seeing the old installed icon?'))
assert.ok(read('components/weave/a-time-emblem-chamber.tsx').includes('/weave-app-icons/presence-20261222-192.png'), 'A Time emblem chamber avoids stale unversioned artwork')

// The complete approved mark must survive every launcher shape: maskable art
// sits inside the central 40%-radius safe circle on a solid navy field.
;(async () => {
  const sharp = require('sharp')
  for (const item of manifest.icons.filter(i=>i.purpose === 'maskable')) {
    const { data, info } = await sharp(fs.readFileSync('public'+item.src)).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.channels, 3)
    const size = info.width, center = (size - 1)/2, radius = size * 0.4
    let marked = 0
    for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
      const i = (y*size+x)*3
      const background = data[i] === 6 && data[i+1] === 21 && data[i+2] === 46
      if (!background) marked++
      if (Math.hypot(x-center, y-center) >= radius) assert.ok(background, 'Maskable art remains within the safe circle')
    }
    assert.ok(marked > size*size*0.1, 'Maskable icon contains the actual mark and is not blank')
  }
  console.log('PASS: one approved emblem across SVG, versioned launcher artwork, metadata, A Time chamber and notifications')
})().catch(error => { console.error(error); process.exitCode = 1 })
