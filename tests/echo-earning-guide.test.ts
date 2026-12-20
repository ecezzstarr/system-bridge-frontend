import assert from 'node:assert/strict'
import {echoEarningGuide,echoPositionGuide} from '../lib/echo-earning-guide'
import {flameDirections} from '../lib/flame-environment'
const expectations=[
  ['bridger','Hope','Mandate-confirmed interaction','/weave/market/prospects'],
  ['agent','Stability','cash collected','/agent/distribution'],
  ['client','Dream Lovely','settlement','/client/system-switch'],
  ['admin','A Time','payout','/admin/control-center'],
  ['legion','Client Legion','active Client assignment','/weave/lifestyles/legion'],
]
for(const [role,title,evidence,first] of expectations){
  const guide=echoEarningGuide(role,'How can I earn at Weave?')
  assert(guide)
  assert(guide.title.includes(title))
  assert((guide.evidence+' '+guide.explanation).includes(evidence))
  assert.equal(flameDirections(role,guide.links)[0]?.href,first)
  assert(!/guaranteed payout/i.test(Object.values(guide).join(' ')))
  if (role==='bridger') {
    assert.match(guide.explanation,/₦300 to ₦10,000/)
    assert.match(guide.evidence,/regardless of a sale/)
    assert.match(guide.evidence,/Forensics credits/)
  } else assert(!/[$₦]/.test(Object.values(guide).join(' ')))
}
assert.equal(echoEarningGuide('agent','What is my balance?'),null)
assert.equal(echoEarningGuide('agent','Withdraw my earnings'),null)
assert.equal(echoEarningGuide('agent','How can I earn as an Administrator?'),null)
assert.equal(echoEarningGuide('visitor','How can I earn at Weave?'),null)
assert.equal(echoEarningGuide('constructor','How can I earn at Weave?'),null)
console.log('PASS: role-aware earning guidance, eligible next steps and no payout or balance assumptions')

const withoutJob=echoPositionGuide('client','Can I use Flame without a job?')
assert(withoutJob)
assert.match(withoutJob.evidence,/does not create a job/)
assert.deepEqual(flameDirections('client',withoutJob.links).map(item=>item.href),['/client/system-switch','/wallet','/search'])
const noPosition=echoPositionGuide('visitor','I do not have a job at Weave')
assert(noPosition)
assert.deepEqual(flameDirections('visitor',noPosition.links),[])
assert.equal(echoPositionGuide('client','Give me staff access'),null)
console.log('PASS: no-job guidance keeps personal services and staff authority separate')
