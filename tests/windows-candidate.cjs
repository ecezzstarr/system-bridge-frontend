const test = require('node:test')
const assert = require('node:assert/strict')
const { configuration } = require('../selfhost/windows-candidate.cjs')
const sha = 'a'.repeat(40)
const input = { releaseSha: sha, databaseUrl: 'postgresql://weave_app:fixture@127.0.0.1:5432/fixture', authSecret: 'x'.repeat(48), port: 31919, mediaRoot: __dirname }
const root = require('node:path').join(__dirname, '../selfhost')
test('builds a loopback-only candidate configuration', () => {
  const env = configuration(input, sha, root)
  assert.equal(env.HOSTNAME, '127.0.0.1')
  assert.equal(env.WEAVE_DISABLE_PUSH_WORKER, '1')
  assert.equal(env.NEXTAUTH_SECRET, input.authSecret)
})
test('refuses invalid release, credentials, port and media', () => {
  for (const values of [{releaseSha:'bad'}, {authSecret:''}, {port:0}, {mediaRoot:root},
    {databaseUrl:input.databaseUrl.replace('127.0.0.1','example.invalid')},
    {databaseUrl:input.databaseUrl+'?host=example.invalid'}, {databaseUrl:input.databaseUrl.replace('weave_app','postgres')}]) {
    assert.throws(() => configuration({...input,...values},sha,root))
  }
})
