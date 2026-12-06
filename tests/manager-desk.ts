import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {regionalDeskSignal} from '../lib/weave-manager-desk'
const input={teamCount:5,missingCheckins:0,pendingReviews:0,supportCases:0,needsHelp:0}
assert.equal(regionalDeskSignal({...input,supportCases:2,pendingReviews:3}).panel,'support')
assert.equal(regionalDeskSignal({...input,needsHelp:1,pendingReviews:3}).panel,'attention')
assert.equal(regionalDeskSignal({...input,pendingReviews:2,missingCheckins:1}).panel,'tasks')
assert.equal(regionalDeskSignal({...input,missingCheckins:1}).panel,'attention')
assert.equal(regionalDeskSignal({...input,supportCases:null}).title,'Support records aren’t available')
assert.equal(regionalDeskSignal({...input,teamCount:0}).title,'Your team isn’t assigned yet')
assert.equal(regionalDeskSignal(input).action,'View team')
const regional=readFileSync('app/(app)/weave/lifestyles/regional-manager/workspace/page.tsx','utf8')
assert.ok(regional.includes('requestedPanel=useRef(false)')&&regional.includes('onSelect={openPanel}'))
assert.ok(regional.includes('prefers-reduced-motion: reduce')&&regional.includes('visiblePoll(load,20000)')&&regional.includes("cache:'no-store',signal"))
const pro=readFileSync('app/(app)/weave/lifestyles/pro-regional-manager/workspace/page.tsx','utf8')
assert.ok(pro.includes('showModel,setShowModel]=useState(false)')&&pro.includes('showModel&&<ClientFileFolder3D'))
assert.ok(pro.includes('pro-work-today')&&pro.includes('pro-customer-door'))
console.log('PASS: verified manager signals, deliberate navigation, and opt-in 3D')
