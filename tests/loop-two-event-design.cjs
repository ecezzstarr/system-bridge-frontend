const assert=require('node:assert/strict')
const { readFileSync, statSync }=require('node:fs')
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
const posterAsset='public/weave/flame-event/country-formation-company-loops.webp'
assert.match(entrance,/if \(workspaceHref && !pending\)/)
assert.match(entrance,/Burning River.*Country Formation.*Self-upliftment/)
assert.ok(entrance.indexOf('data-country-event-entrance="workspace"') < entrance.indexOf('<img'))
assert.ok(entrance.includes('href={workspaceHref}') && entrance.includes(posterAsset.slice('public'.length)))
assert.doesNotMatch(entrance,/<canvas|<video|resourceUrl/)
assert.ok(statSync(posterAsset).size > 10000 && statSync(posterAsset).size < 500000)
assert.match(texture,/repeating-conic-gradient/)
for (const route of ['/admin/control-center','/agent/dashboard','/bridger/dashboard','/client/dashboard']) assert.ok(signedIn.includes(route))
assert.ok(entrance.indexOf("id:'workspace'")<entrance.indexOf("id:'event'"))
assert.ok(entrance.includes("workspaceHref ?? '/login'")&&entrance.includes("world+'#domains'")&&entrance.includes('encodeURIComponent(carrierCode)'))
console.log('PASS: signed-in Loop 2 poster above the fold with workspace access, role workspaces, guest sign-in, event and customer routes')
