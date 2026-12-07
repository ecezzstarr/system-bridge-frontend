import assert from 'node:assert/strict'
import {findNamedFlamePage} from '../lib/weave-action-search'
import {decideEchoNamedPage} from '../lib/echo-named-page'

for(const [role,name,href] of [
  ['bridger','My Prospects','/bridger/my-prospects'],
  ['agent','Distribution','/agent/distribution'],
  ['client','Flame, File Folder page','/client/system-switch'],
  ['admin','Could you open Release Workshop please?','/admin/release-workshop'],
  ['agent','Echo','/flame'],
  ['agent','Echo Insights','/echo'],
  ['client','My Workspace','/client/dashboard'],
  ['legion','Workspace','/weave/lifestyles/legion'],
]){
  const route=findNamedFlamePage(role,name)
  assert(route)
  assert.equal(decideEchoNamedPage(route.entries,new Set()).navigate,href)
}
assert.deepEqual(findNamedFlamePage('client','Release Workshop'),{entries:[]})
assert.deepEqual(findNamedFlamePage('legion','My Prospects'),{entries:[]})
for(const q of ['https://weavingsystem.online/admin/release-workshop','/admin/release-workshop','Do not open Release Workshop','What is Release Workshop?','Deploy Release Workshop','find customers','unregistered warehouse']){
  assert.equal(findNamedFlamePage('admin',q),null)
}
const ambiguity=findNamedFlamePage('admin','Video Ad Studio')
assert(ambiguity)
assert.equal(ambiguity.entries.length,2)
assert.notEqual(ambiguity.entries[0].title,ambiguity.entries[1].title)
assert.equal(decideEchoNamedPage(ambiguity.entries,new Set()).navigate,undefined)
assert.equal(decideEchoNamedPage(ambiguity.entries,new Set([ambiguity.entries[0].href])).navigate,undefined)
const builds=findNamedFlamePage('client','Construction Yard')
assert(builds)
assert.equal(decideEchoNamedPage(builds.entries,new Set(['/client/system-switch'])).state,'blocked')
console.log('PASS: bare workshop names, position gates, distinct choices and hidden-page protection')
