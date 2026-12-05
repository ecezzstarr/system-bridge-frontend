const assert=require('node:assert/strict')
const { readFileSync }=require('node:fs')
const read=path=>readFileSync(path,'utf8')
const publicPage=read('components/events/flame-event-public-mobile.tsx')
const signedIn=read('components/events/position-event-world.tsx')
const entrance=read('components/events/country-formation-entrance.tsx')
const texture=read('components/events/country-formation-entrance.module.css')
for (const page of [publicPage,signedIn]) {
  const loopTwo=page.slice(page.indexOf("event==='country-formation'||event==='pending'")).split('</')[0]
  assert.ok(loopTwo.includes('CountryFormationEntrance'))
  assert.doesNotMatch(loopTwo,/BurningRiverOfficialGateway|Riverfront|FlameEventFoodStore/)
}
assert.doesNotMatch(entrance,/<img|<canvas|<video|resourceUrl|\.webp/)
assert.match(texture,/repeating-conic-gradient/)
for (const route of ['/admin/control-center','/agent/dashboard','/bridger/dashboard','/client/dashboard']) assert.ok(signedIn.includes(route))
assert.ok(entrance.indexOf("id:'workspace'")<entrance.indexOf("id:'event'"))
assert.ok(entrance.includes("workspaceHref ?? '/login'")&&entrance.includes("world+'#domains'")&&entrance.includes('encodeURIComponent(carrierCode)'))
console.log('PASS: image-free Loop 2 design, role workspaces, guest sign-in, event and customer routes')
