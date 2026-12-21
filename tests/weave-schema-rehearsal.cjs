'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {mkdtempSync,writeFileSync,rmSync} = require('node:fs')
const {createHash} = require('node:crypto')
const {tmpdir} = require('node:os')
const path = require('node:path')
const {verify} = require('../selfhost/schema-rehearsal/validate-rehearsal-manifest.cjs')
const sha = x => createHash('sha256').update(x).digest('hex')
test('accepts approved commit blobs; rejects live target, path traversal, changed assets and duplicate migrations', () => {
  const scratch = mkdtempSync(path.join(tmpdir(),'rehearsal-test-'))
  try {
    const repo = path.resolve(__dirname,'..')
    const git = (...args) => execFileSync('git',['-C',repo,...args])
    const commit = git('rev-parse','HEAD').toString().trim()
    const snapshot=path.join(scratch,'snapshot.sql')
    writeFileSync(snapshot,'-- schema-only synthetic fixture, never executed\n')
    const manifest=path.join(scratch,'manifest.json')
    const migrationPaths = ['migrations/20261221_work_alert_schema_prerequisites.sql','migrations/20261221_work_transition_alerts.sql','migrations/20261221_flame_provider_purchase_notices.sql']
    const migrations = migrationPaths.map(p => ({path:p,sha256:sha(git('cat-file','blob',commit+':'+p))}))
    const base = {version:1,commit,database:'weave_rehearsal_0123456789',port:54321,snapshotSha256:sha('-- schema-only synthetic fixture, never executed\n'),migrations}
    function run(spec, approved) {
      const json = JSON.stringify(spec)
      writeFileSync(manifest,json)
      return verify({repo,manifest,manifestSha:approved ?? sha(json),snapshot})
    }
    assert.equal(run(base).migrationCount,migrationPaths.length)
    assert.throws(()=>run({...base,database:'weave_fresh_candidate'}))
    assert.throws(()=>run({...base,port:5432}))
    assert.throws(()=>run({...base,migrations:[migrations[0],migrations[0]]}))
    assert.throws(()=>run({...base,migrations:[{...migrations[0],path:'migrations/../check-schema.js'}]}))
    assert.throws(()=>run({...base,migrations:[{...migrations[0],sha256:'a'.repeat(64)}]}))
    assert.throws(()=>run(base,'a'.repeat(64)))
    writeFileSync(snapshot,'changed')
    assert.throws(()=>run(base))
  } finally {rmSync(scratch,{recursive:true,force:true})}
})
