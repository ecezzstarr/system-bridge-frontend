const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const m={exports:{}}
const file='lib/recovery-cockpit-view.ts'
const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
new Function('exports',js)(m.exports)
const {recoverySnapshot,RECOVERY_EXPECTED_CHECKS}=m.exports
assert.equal(recoverySnapshot({observedAt:'not a time',checks:[]}),null)
assert.equal(recoverySnapshot({observedAt:new Date().toISOString()}),null)
const checkedAt='2026-12-21T05:00:00.000Z'
const partial=recoverySnapshot({observedAt:checkedAt,activeRelease:'<not a commit>',checks:[
  {id:'app',status:'passed',detail:'Authenticated application responded.'},
  {id:'database',status:'failed',detail:'Database check failed.'},
  {id:'work-alerts',status:'failed',detail:'Required regional relation missing.'},
  {id:'eight-history',status:'good',detail:'Unrecognized state.'},
  {id:'river-history',status:'passed',detail:'One result.'},
  {id:'river-history',status:'failed',detail:'Conflicting result.'},
  {id:'private-worker-key',status:'passed',detail:'Unrecognized field must never render.'},
]})
assert.equal(partial.activeRelease,null)
assert.equal(partial.checks.length,RECOVERY_EXPECTED_CHECKS.length)
const check=id=>partial.checks.find(row=>row.id===id)
assert.equal(check('app').status,'passed')
assert.equal(check('database').status,'failed')
assert.equal(check('work-alerts').status,'failed')
assert.equal(check('customer-door').status,'unknown')
for(const id of ['echo-history','echo-operations','flame-usage','eight-history','river-history','training'])assert.equal(check(id).status,'unknown')
assert(!JSON.stringify(partial).includes('private-worker-key'))
assert.equal(recoverySnapshot({observedAt:checkedAt,activeRelease:'339b0336',checks:[]}).activeRelease,null)
assert.equal(recoverySnapshot({observedAt:checkedAt,activeRelease:'a'.repeat(40),checks:[]}).activeRelease,'a'.repeat(40))
const catalogSource=fs.readFileSync('lib/recovery-cockpit.ts','utf8')
const catalogIds=[...catalogSource.matchAll(/\{id:'([a-z-]+)',label:'[^']+',requires:/g)].map(m=>m[1]).sort()
assert.deepEqual(RECOVERY_EXPECTED_CHECKS.slice(2).map(row=>row[0]).sort(),catalogIds,'Render every backend service check; none may silently disappear.')
const ui=fs.readFileSync('app/(app)/admin/recovery-cockpit/page.tsx','utf8')
for(const route of ['/admin/hosting-continuity','/admin/infrastructure','/admin/release-workshop','/api/admin/recovery-cockpit'])assert(ui.includes(route))
for(const label of ['Approve verified package','Confirm laptop is ready','Verify the live release'])assert(ui.includes(label))
assert(!/method:\s*['"]POST/.test(ui))
assert(ui.includes("user?.role==='admin'"))
assert(ui.includes('recovery-status.cjs')&&ui.includes('docs/a-time-database-server-recovery.md'))
assert(ui.includes('A Time does not run this command.'))
assert(fs.readFileSync('lib/admin-workplace-catalog.ts','utf8').includes('/admin/recovery-cockpit'))
console.log('PASS: recovery cockpit leaves missing, duplicate and invalid observations unverified; authentic workshop paths and read-only UI')
