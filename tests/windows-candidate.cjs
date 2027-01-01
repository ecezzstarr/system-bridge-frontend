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

test('uses the exact configured canonical origin for auth and Weave links', () => {
  for (const origin of ['http://127.0.0.1:31919', 'https://weavingsystem.online']) {
    const env = configuration({...input, canonicalOrigin: origin}, sha, root)
    assert.equal(env.NEXTAUTH_URL, origin)
    assert.equal(env.WEAVE_PUBLIC_ORIGIN, origin)
    assert.equal(env.NEXTAUTH_URL_INTERNAL, 'http://127.0.0.1:31919')
    assert.equal(env.HOSTNAME, '127.0.0.1')
  }
  assert.equal(configuration(input, sha, root).NEXTAUTH_URL, 'http://127.0.0.1:31919')
})
test('rejects noncanonical origins, credentials, suffixes and alternate ports', () => {
  for (const canonicalOrigin of [null, '', 'http://weavingsystem.online', 'ftp://weavingsystem.online',
    'https://weavingsystem.online.example.invalid', 'https://user:pass@weavingsystem.online',
    'https://weavingsystem.online@other.invalid', 'https://weavingsystem.online:8443',
    'https://weavingsystem.online/path', 'https://weavingsystem.online?redirect=x',
    'https://weavingsystem.online#fragment', 'http://127.0.0.1:31920']) {
    assert.throws(() => configuration({...input, canonicalOrigin}, sha, root))
  }
})
test('scoped release settings come only from protected native launcher input', () => {
  assert.equal(configuration(input, sha, root).WEAVE_WINDOWS_RELEASE_LEDGER, undefined)
  const env=configuration({...input,windowsReleaseLedger:true,githubReadToken:'fixture_read_only_token_xx',githubWindowsPackageToken:'fixture_actions_token_xx'},sha,root)
  assert.equal(env.WEAVE_WINDOWS_RELEASE_LEDGER,'1')
  assert.equal(env.WEAVE_GITHUB_READ_TOKEN,'fixture_read_only_token_xx')
  assert.equal(env.WEAVE_GITHUB_WINDOWS_PACKAGE_TOKEN,'fixture_actions_token_xx')
  assert.equal(env.WEAVE_GITHUB_PROMOTION_TOKEN,undefined)
  assert.throws(()=>configuration({...input,githubReadToken:'bad value'},sha,root))
  assert.throws(()=>configuration({...input,windowsReleaseLedger:'true'},sha,root))
})

test('phone push defaults off and requires explicit canonical ledger opt-in', () => {
  const canonical = { ...input, canonicalOrigin: 'https://weavingsystem.online' }
  assert.equal(configuration({ ...canonical, windowsReleaseLedger: true }, sha, root).WEAVE_DISABLE_PUSH_WORKER, '1')
  assert.throws(() => configuration({ ...canonical, windowsPhonePush: true }, sha, root))
  assert.throws(() => configuration({ ...input, windowsReleaseLedger: true, windowsPhonePush: true }, sha, root))
  assert.throws(() => configuration({ ...canonical, windowsReleaseLedger: true, windowsPhonePush: 'true' }, sha, root))
  const enabled = configuration({ ...canonical, windowsReleaseLedger: true, windowsPhonePush: true }, sha, root)
  assert.equal(enabled.WEAVE_DISABLE_PUSH_WORKER, '0')
  assert.equal(enabled.WEAVE_PUSH_OWNER_SCHEMA, '1')
})

test('origin device appointment is exact, protected and canonical-only', () => {
  const id='10000000-0000-4000-8000-000000000001'
  const canonical={...input,canonicalOrigin:'https://weavingsystem.online',windowsReleaseLedger:true}
  assert.equal(configuration(canonical,sha,root).WEAVE_ORIGIN_LAPTOP_DEVICE_ID,undefined)
  assert.equal(configuration({...canonical,originLaptopDeviceId:id},sha,root).WEAVE_ORIGIN_LAPTOP_DEVICE_ID,id)
  for(const invalid of [null,'',id.toUpperCase().replace('1','A'),id+' '+id,'https://weavingsystem.online',true]){
    assert.throws(()=>configuration({...canonical,originLaptopDeviceId:invalid},sha,root))
  }
  assert.throws(()=>configuration({...input,originLaptopDeviceId:id,windowsReleaseLedger:true},sha,root))
  assert.throws(()=>configuration({...canonical,originLaptopDeviceId:id,windowsReleaseLedger:false},sha,root))
})


test('Flame treasury is an explicit native setting and cannot be inherited or guessed', () => {
  const id='10000000-0000-4000-8000-000000000001'
  const old=process.env.FLAME_TREASURY_USER_ID
  try{
    process.env.FLAME_TREASURY_USER_ID=id
    assert.equal(configuration(input,sha,root).FLAME_TREASURY_USER_ID,undefined)
    assert.equal(configuration({...input,flameTreasuryUserId:id},sha,root).FLAME_TREASURY_USER_ID,id)
    const canonical={...input,canonicalOrigin:'https://weavingsystem.online',windowsReleaseLedger:true}
    assert.equal(configuration({...canonical,flameTreasuryUserId:id},sha,root).FLAME_TREASURY_USER_ID,id)
    for(const invalid of [null,'',true,123,'TFT8e4EbMTvfQUGBHSz6LWTi4wokRBBz32',id+'\n',id+' '+id,'http://example.invalid']){
      assert.throws(()=>configuration({...canonical,flameTreasuryUserId:invalid},sha,root))
    }
    assert.throws(()=>configuration({...canonical,windowsReleaseLedger:false,flameTreasuryUserId:id},sha,root))
    assert.throws(()=>configuration({...input,canonicalOrigin:'https://weavingsystem.online',flameTreasuryUserId:id},sha,root))
  }finally{if(old===undefined)delete process.env.FLAME_TREASURY_USER_ID;else process.env.FLAME_TREASURY_USER_ID=old}
})


test('Standard Paystack requires two protected explicit canonical authorizations',()=>{
 const canonical={...input,canonicalOrigin:'https://weavingsystem.online',windowsReleaseLedger:true}
 assert.equal(configuration(canonical,sha,root).WEAVE_STANDARD_PAYSTACK_PROVIDER_AUTHORIZED,undefined)
 assert.equal(configuration(canonical,sha,root).WEAVE_STANDARD_PAYSTACK_LEGAL_AUTHORIZED,undefined)
 for(const providerAuthorized of [false,true])for(const legalAuthorized of [false,true]){
  const e=configuration({...canonical,standardPaystackWallet:{providerAuthorized,legalAuthorized,merchantKeySha256:'a'.repeat(64)}},sha,root)
  assert.equal(e.WEAVE_STANDARD_PAYSTACK_PROVIDER_AUTHORIZED,providerAuthorized?'1':undefined)
  assert.equal(e.WEAVE_STANDARD_PAYSTACK_LEGAL_AUTHORIZED,legalAuthorized?'1':undefined)
 }
 assert.throws(()=>configuration({...canonical,standardPaystackWallet:{providerAuthorized:'true',legalAuthorized:true}},sha,root))
 assert.throws(()=>configuration({...input,standardPaystackWallet:{providerAuthorized:true,legalAuthorized:true}},sha,root))
})

test('native Client TRX funding is explicit, fail closed and does not inherit payment flags',()=>{
 const flags=['WEAVE_VASP_AUTHORIZED','WEAVE_CRYPTO_PAYMENTS_AUTHORIZED','WEAVE_TRON_WALLET_OWNERSHIP_VERIFIED','WEAVE_BANK_FLAME_COIN_APPROVED','WEAVE_USDT_WALLET_OWNERSHIP_VERIFIED']
 const saved=Object.fromEntries(flags.map(key=>[key,process.env[key]]))
 const canonical={...input,canonicalOrigin:'https://weavingsystem.online',windowsReleaseLedger:true}
 const approved={vaspAuthorized:true,cryptoPaymentsAuthorized:true,tronWalletOwnershipVerified:true}
 try{
  for(const key of flags)process.env[key]='true'
  const disabled=configuration(canonical,sha,root)
  for(const key of flags)assert.equal(disabled[key],undefined,'Ambient payment setting must not be inherited')
  const explicit=configuration({...canonical,clientTrxFunding:approved},sha,root)
  for(const key of flags.slice(0,3))assert.equal(explicit[key],'true')
  for(const key of flags.slice(3))assert.equal(explicit[key],undefined,'Other rails remain disabled')
  assert.equal(configuration({...canonical,clientTrxFunding:{...approved,tronWalletOwnershipVerified:false}},sha,root).WEAVE_TRON_WALLET_OWNERSHIP_VERIFIED,'false')
  for(const invalid of [null,true,{}, {...approved,vaspAuthorized:'true'}, {...approved,bankApproved:true}]){
   assert.throws(()=>configuration({...canonical,clientTrxFunding:invalid},sha,root))
  }
  assert.throws(()=>configuration({...canonical,windowsReleaseLedger:false,clientTrxFunding:approved},sha,root))
 }finally{for(const key of flags)if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key]}
})
