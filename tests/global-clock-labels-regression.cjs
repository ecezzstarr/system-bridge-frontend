const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

// Company-authored labels use an offset; IANA zone calculations and user-provided
// appointment zones are intentionally preserved. The only exception in active source
// is an exact pre-existing generated description used to upgrade stored rows.
const prohibited = /\bwest(?:ern)?[\s_-]+africa\b|\bWAT\b/gi
const files = ['app','components','lib','docs','migrations','public'].flatMap(dir=>fs.readdirSync(dir,{recursive:true}).map(file=>path.join(dir,file)))
let compatibilityLabels=0
for (const file of files) {
 if(!/\.(?:tsx?|cjs|mjs|js|md|sql|json|html|svg|txt)$/i.test(file)||!fs.statSync(file).isFile())continue
 let source=fs.readFileSync(file,'utf8')
 if(file==='lib/company-loops.ts'){
   const marker=source.match(/^export const LEGACY_GENERATED_TIME_LABEL = '[^']+'$/m)
   assert.ok(marker,'Exact legacy generated-label marker is required')
   assert.equal((marker[0].match(prohibited)||[]).length,1)
   compatibilityLabels++
   source=source.replace(marker[0],'')
 }
 assert.equal((source.match(prohibited)||[]).length,0,'Old regional clock label in '+file)
}
assert.equal(compatibilityLabels,1)
const loop=fs.readFileSync('lib/company-loop-two.ts','utf8')
assert.match(loop,/2026-12-01T00:00:00\+01:00/)
assert.match(loop,/2027-02-28T23:59:59\.999\+01:00/)
assert.match(loop,/2027-03-01T00:00:00\+01:00/)
assert.match(loop,/timeZone:'Africa\/Lagos'/)
console.log('PASS: globally neutral time display, one scoped legacy marker, preserved event timing.')
