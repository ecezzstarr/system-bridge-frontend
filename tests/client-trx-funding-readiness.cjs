const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8')
function load(file,deps={}){
 const out={};
 const compiled=ts.transpileModule(read(file),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText
 new Function('module','exports','require',compiled)({exports:out},out,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
 return out
}
const flags=['WEAVE_VASP_AUTHORIZED','WEAVE_CRYPTO_PAYMENTS_AUTHORIZED','WEAVE_TRON_WALLET_OWNERSHIP_VERIFIED']
const saved=Object.fromEntries(flags.map(k=>[k,process.env[k]]))
const rules={COMPANY_TRX_WALLET:'T'+'A'.repeat(33)}
const coin=load('lib/weave-flame-coin-sales.ts',{
 '@/lib/db':{getPool(){throw Error('Unexpected DB operation')}},
 '@/lib/weave-receipts':{},'@/lib/world/constants':{WORLD_RULES:rules}
})
;(async()=>{
 try{
  for(const k of flags)delete process.env[k]
  assert.deepEqual(coin.clientTrxFundingReadiness(),{enabled:false,vaspAuthorized:false,cryptoPaymentsAuthorized:false,tronWalletOwnershipVerified:false})
  // Every proper subset of the three flags remains blocked.
  for(let mask=0;mask<8;mask++){
   for(let i=0;i<3;i++)process.env[flags[i]]=mask&(1<<i)?'true':'false'
   assert.equal(coin.clientTrxFundingReadiness().enabled,mask===7)
  }
  const sha='a'.repeat(40)
  const {configuration}=require('../selfhost/windows-candidate.cjs')
  const conf={releaseSha:sha,databaseUrl:'postgresql://weave_app:fixture@127.0.0.1:5432/fixture',authSecret:'x'.repeat(48),port:31919,mediaRoot:__dirname,canonicalOrigin:'https://weavingsystem.online',windowsReleaseLedger:true}
  const env=configuration(conf,sha,require('node:path').join(__dirname,'../selfhost'))
  for(const key of flags){assert.equal(env[key],undefined);delete process.env[key]}
  let role='client',submissions=0,notifications=0,historyReads=0
  const user={id:'11111111-1111-4111-8111-111111111111',role:'client',name:'Fixture'}
  const next={NextResponse:{json:(body,o={})=>({body,status:o.status??200})}}
  const deps={'next/server':next,'@/lib/auth-api':{getAuthUser:async()=>role?{...user,role}:null},'@/lib/db':{sql:async()=>{historyReads++;return []}},'@/lib/world/constants':{WORLD_RULES:rules},'@/lib/weave-flame-coin-sales':coin,
   '@/lib/deposit-notifications':{notifyDepositSubmitted:async()=>{notifications++}},
   '@/lib/client-trx-deposits':{submitClientTronDeposit:async()=>{submissions++;return {id:'fixture-pending-only',amount:10,existing:false}}}}
  const client=load('app/api/deposit/tron/route.ts',deps)
  const admin=load('app/api/admin/client-deposits/route.ts',deps)
  const req={json:async()=>({amountTrx:10,txHash:'a'.repeat(64)})}
  const disabled=await client.GET(req)
  assert.equal(disabled.status,200);assert.equal(disabled.body.fundingEnabled,false);assert.equal(disabled.body.companyTrxWallet,null)
  assert.equal((await client.POST(req)).status,503);assert.equal(submissions,0);assert.equal(notifications,0)
  assert.equal((await admin.GET(req)).status,403)
  role='admin';const adminDisabled=await admin.GET(req)
  assert.equal(adminDisabled.body.funding.enabled,false);assert.equal(adminDisabled.body.funding.tronWalletOwnershipVerified,false)
  // Synthetic owner-protected launcher configuration only; no real payment or wallet operation.
  const explicit=configuration({...conf,clientTrxFunding:{vaspAuthorized:true,cryptoPaymentsAuthorized:true,tronWalletOwnershipVerified:true}},sha,require('node:path').join(__dirname,'../selfhost'))
  for(const k of flags)process.env[k]=explicit[k]
  assert.equal((await admin.GET(req)).body.funding.enabled,true)
  assert.equal((await client.POST(req)).status,403)
  role='client';const authorized=await client.GET(req)
  assert.equal(authorized.body.fundingEnabled,true);assert.equal(authorized.body.companyTrxWallet,rules.COMPANY_TRX_WALLET)
  const accepted=await client.POST(req)
  assert.equal(accepted.status,201);assert.equal(accepted.body.status,'pending');assert.equal(submissions,1);assert.equal(notifications,1)
  assert(!Object.hasOwn(accepted.body,'balance'))
  role=null;assert.equal((await client.GET(req)).status,403);assert.equal((await admin.GET(req)).status,403)
  const ui=read('app/(app)/wallet/deposit-withdraw/page.tsx')
  assert.match(ui,/clientFundingState!==\x27ready\x27/)
  assert.match(ui,/Refresh deposit availability/)
  assert.match(ui,/depositLock.current=true/)
  assert.match(ui,/Keep the original transaction hash; do not send another payment/)
  assert.match(ui,/AbortSignal.timeout\(20000\)/)
  assert(historyReads>0)
  console.log('PASS: native configuration, all 8 authorization combinations, owner-only status, blocked submissions, synthetic pending proof, and no wallet mutation')
 }finally{for(const k of flags)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}
})().catch(e=>{console.error(e);process.exitCode=1})
