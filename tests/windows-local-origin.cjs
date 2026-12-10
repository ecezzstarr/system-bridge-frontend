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

test('portable copies materialize approved links, exclude config and reject outside links', (t) => {
  const f=require('node:fs')
  const { join }=require('node:path')
  const { tmpdir }=require('node:os')
  const { copyPortableTree }=require('../selfhost/windows-package.cjs')
  const root=f.mkdtempSync(join(tmpdir(),'weave-portable-'))
  t.after(()=>f.rmSync(root,{recursive:true,force:true}))
  const source=join(root,'source'), dependency=join(root,'dep'), unrelated=join(root,'unrelated'), out=join(root,'out')
  for(const p of [source,dependency,unrelated])f.mkdirSync(p)
  f.writeFileSync(join(dependency,'package.js'),'required component')
  f.writeFileSync(join(dependency,'.env'),'fixture secret')
  const type=process.platform==='win32'?'junction':'dir'
  f.symlinkSync(dependency,join(source,'linked'),type)
  copyPortableTree(source,out,[source,dependency])
  assert.equal(f.readFileSync(join(out,'linked','package.js'),'utf8'),'required component')
  assert.equal(f.lstatSync(join(out,'linked')).isSymbolicLink(),false)
  assert.equal(f.existsSync(join(out,'linked','.env')),false)
  f.symlinkSync(unrelated,join(source,'external'),type)
  assert.throws(()=>copyPortableTree(source,join(root,'blocked'),[source,dependency]),/outside approved/)
})
