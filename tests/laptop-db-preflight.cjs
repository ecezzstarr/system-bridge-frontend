'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { preflight, target } = require('../selfhost/laptop-db-preflight.cjs')

const url = 'postgresql://fixture:fake-secret@example.neon.tech/weave?sslmode=require&channel_binding=require'
const pin = createHash('sha256').update(['WEAVE:db-endpoint:v1','example.neon.tech',5432,'weave'].join('\0')).digest('hex')
const env = { WEAVE_RECOVERY_DATABASE_URL: url, WEAVE_EXPECTED_DATABASE_FINGERPRINT: pin }

test('identity ignores credentials and requires certificate verification', () => {
  const parsed = target(url)
  assert.equal(parsed.provider, 'neon')
  assert.equal(parsed.fingerprint, pin)
  assert.equal(target(url.replace('fixture:fake-secret','another:password')).fingerprint, pin)
  assert.deepEqual(parsed.connection.ssl, { rejectUnauthorized: true })
  assert.throws(() => target(url.replace('sslmode=require', 'sslmode=disable')))
})

test('absent or mismatched evidence never connects, even with an ordinary DATABASE_URL', async () => {
  let attempts = 0
  const connect = () => { attempts++; throw Error('should not connect') }
  assert.equal((await preflight({ DATABASE_URL: url }, connect)).reason, 'recovery_database_url_missing')
  assert.equal((await preflight({ WEAVE_RECOVERY_DATABASE_URL: url }, connect)).reason, 'verified_fingerprint_required')
  assert.equal((await preflight({ ...env, WEAVE_EXPECTED_DATABASE_FINGERPRINT: 'a'.repeat(64) }, connect)).reason, 'wrong_database_endpoint')
  assert.equal(attempts, 0)
})

test('matched endpoint checks only row existence under a read-only transaction and rolls back', async () => {
  const seen = []
  const result = await preflight(env, () => ({
    async connect() { seen.push('connect') },
    async query(sql) { seen.push(sql); return { rows: [{ accounts: true }] } },
    async end() { seen.push('end') },
  }))
  assert.deepEqual(seen, [
    'connect', 'BEGIN READ ONLY', "SET LOCAL statement_timeout = '5s'",
    'SELECT EXISTS (SELECT 1 FROM public.users) AS accounts', 'ROLLBACK', 'end',
  ])
  assert.deepEqual(result, { status: 'verified_read_only', accountsPresent: true, provider: 'neon', fingerprint: pin })
})

test('empty database and driver failures are blocked without exposing sensitive errors', async () => {
  for (const accounts of [false, null]) {
    const seen = []
    const result = await preflight(env, () => ({
      async connect() {},
      async query(sql) {
        seen.push(sql)
        if (sql.startsWith('SELECT') && accounts === null) throw Error(url)
        return { rows: [{ accounts }] }
      },
      async end() {},
    }))
    assert.equal(result.reason, accounts === null ? 'database_read_failed' : 'no_visible_weave_accounts')
    assert.equal(seen.at(-1), 'ROLLBACK')
    assert.doesNotMatch(JSON.stringify(result), /fake-secret|example\.neon\.tech/)
  }
})
