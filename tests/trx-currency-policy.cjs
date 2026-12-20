const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8')
function load(p,deps={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(read(p),{compilerOptions:{module:1,target:9}}).outputText,
  {exports,require:n=>{assert(n in deps,'Unexpected dependency '+n);return deps[n]},console})
 return exports
}
const coin=load('lib/flame-coin.ts')
for(const name of ['Flame Coin','FLAME_COIN','System Switch','TRX'])assert.equal(coin.displayCurrencyName(name),'TRX')
for(const name of ['USD','NGN','USDT','BTC'])assert.equal(coin.displayCurrencyName(name),name)
assert.equal(coin.ngnToTrxUnits(5000,500),10)
assert.equal(coin.trxUnitsToNgn(10,500),5000)
for(const role of ['bridger','agent','admin'])assert(coin.isStaffCurrencyRole(role))
assert(!coin.isStaffCurrencyRole('client'));assert(!coin.isStaffCurrencyRole('visitor'))
const chain=load('lib/tron-deposit-proof.ts',{'@/lib/world/constants':{WORLD_RULES:{}}})
const hash='a'.repeat(64),recipient='41'+'b'.repeat(40),owner='41'+'c'.repeat(40)
const tx={txID:hash,ret:[{contractRet:'SUCCESS'}],raw_data:{contract:[{type:'TransferContract',parameter:{value:{to_address:recipient,owner_address:owner,amount:10_000_000}}}]}}
assert(chain.matchesNativeTrxTransfer(tx,hash,recipient,10))
assert(!chain.matchesNativeTrxTransfer(tx,'d'.repeat(64),recipient,10))
assert(!chain.matchesNativeTrxTransfer(tx,hash,owner,10))
assert(!chain.matchesNativeTrxTransfer(tx,hash,recipient,10.000001))
assert(!chain.matchesNativeTrxTransfer({...tx,ret:[{contractRet:'REVERT'}]},hash,recipient,10))
assert(!chain.matchesNativeTrxTransfer({...tx,raw_data:{contract:[{...tx.raw_data.contract[0],type:'TriggerSmartContract'}]}},hash,recipient,10))
assert(!chain.matchesNativeTrxTransfer({},hash,recipient,10))
const trx=read('app/api/deposit/tron/route.ts'),paystack=read('app/api/deposit/paystack/route.ts'),opay=read('app/api/wallet/withdraw/opay/route.ts'),withdraw=read('app/api/wallet/withdraw/route.ts')
assert(trx.includes("user.role!=='client'")&&trx.includes("status:'pending'")&&trx.includes("flameCoinMethodEnabled('trx')"))
assert(paystack.includes('!isStaffCurrencyRole(user.role)')&&paystack.includes("rateSource!=='live'"))
assert(opay.includes('!isStaffCurrencyRole(authedUser.role)')&&opay.includes("source !== 'live'"))
assert(withdraw.includes("user.role !== 'client'"))
const deposit=read('lib/client-trx-deposits.ts')
assert(deposit.includes('ownershipConfirmed!==true')&&deposit.includes('await verifyConfirmedTrxDeposit(hash,amount)'))
assert(deposit.indexOf('await verifyConfirmedTrxDeposit(hash,amount)')<deposit.indexOf('UPDATE wallets SET balance_trx'))
for(const file of ['lib/client-trx-deposits.ts','app/api/bridge/file-folder/purchase/route.ts','app/api/bridge/[code]/deposit/route.ts','app/api/public/weave-flame-coin-sales/route.ts']){
 const source=read(file);assert(source.includes('pg_advisory_xact_lock')&&source.includes('client-tron:'))
}
console.log('PASS: TRX denomination, role separation, exact confirmed native transfer, live-rate guards, and shared proof locks')
