'use strict'

const { test } = require('node:test')
const assert=require('node:assert/strict')
const { previewEnvironment } = require('../selfhost/windows-preview.cjs')
const sha='9876543210abcdef9876543210abcdef98765432'

test('Windows preview gets strictly limited environment and no production configuration', () => {
  const env=previewEnvironment({
    DATABASE_URL:'production', JWT_SECRET:'secret', PAYSTACK_SECRET_KEY:'private',
    OPENAI_API_KEY:'private', NODE_OPTIONS:'--require=untrusted', HOSTNAME:'0.0.0.0',
    SystemRoot:'C:\\Windows', TEMP:'C:\\Users\\Fixture\\Temp',
  }, sha)
  assert.equal(env.HOSTNAME,'127.0.0.1')
  assert.equal(env.PORT,'3100')
  assert.equal(env.SystemRoot,'C:\\Windows')
  assert.equal(env.WEAVE_RELEASE_SHA,sha)
  assert.equal(env.WEAVE_LOCAL_PREVIEW,'1')
  assert.match(env.DATABASE_URL,/@127\.0\.0\.1:1\//)
  for(const key of ['JWT_SECRET','PAYSTACK_SECRET_KEY','OPENAI_API_KEY','NODE_OPTIONS'])
    assert.equal(env[key],undefined)
})

test('Windows preview rejects missing source identity and invalid ports', () => {
  assert.throws(()=>previewEnvironment({}, 'main'), /SHA/)
  for(const port of ['443','65536','0','3100 --public'])
    assert.throws(()=>previewEnvironment({}, sha, port), /port/)
})
