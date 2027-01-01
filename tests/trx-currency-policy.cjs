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
assert.equal(coin.displayCurrencyName('FC'),'TRX')
assert.equal(coin.displayCurrencyName('GBP'),'GBP')
for(const text of ['System Switch · Bridge of Radiance','Enter System Switch','Open the System Switch app','Client crosses System Switch'])assert.equal(coin.displayMonetaryWording(text),text)
assert.equal(coin.displayMonetaryWording('11 System Switch credited to your wallet'),'11 TRX credited to your wallet')
assert.equal(coin.displayMonetaryWording('Purchase for 35,800 System Switch'),'Purchase for 35,800 TRX')
assert.equal(coin.displayMonetaryWording('System Switch wallet balance'),'TRX wallet balance')
assert.equal(coin.displayMonetaryWording('Balance 5 Flame Coin'),'Balance 5 TRX')
assert.equal(coin.displayMonetaryWording('Payment received: 20,000 USDT'),'Payment received: 20,000 USDT')
assert.equal(coin.displayFinancialNotice('commission','11 System Switch earned'),'11 TRX earned')
assert.equal(coin.displayFinancialNotice('flame_coin_purchase','Purchased System Switch credited'),'Purchased TRX credited')
assert.equal(coin.displayFinancialNotice('announcement','Open System Switch'),'Open System Switch')
const payable=read('app/file-folder/page.tsx'),preview=read('app/file-folder-preview/page.tsx')
assert(payable.includes('FILE_FOLDER_PRICING.plusTrx.toLocaleString()} TRX'))
assert(preview.includes("formatTrx(FILE_FOLDER_PRICING.plusTrx)+' TRX'"))
assert(!preview.includes("formatTrx(FILE_FOLDER_PRICING.plusFlameCoin)+' System Switch'"))
assert(read('lib/file-folder-pricing.ts').includes('plusFlameCoin: 60000'))
assert(read('lib/file-folder-pricing.ts').includes('plusTrx: 59602'))
assert(read('lib/file-folder-pricing.ts').includes('plusUsdt: 20000'))
assert(read('lib/admin-user-directory.ts').includes("currency IN ('Flame Coin','System Switch','TRX')"))
assert(read('lib/customer-door-settlement.ts').includes("'FLAME COIN','SYSTEM SWITCH','FLAME_COIN','FC'"))
assert(read('app/(app)/receipts/page.tsx').includes('displayCurrencyName(r.currency)'))
assert(read('components/escrow-list.tsx').includes('displayCurrencyName(record.currency)'))
assert(read('lib/weave-wording.ts').includes('displayMonetaryWording(text'))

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
// Scan authored app copy, including dynamic JSX amount suffixes. Historical
// agreement/proof strings and legacy matching aliases have explicit exceptions.
const path=require('node:path')
const legacyFiles=new Set(['lib/weave-terms.ts','lib/weave-loader-copy-history.ts','lib/agentic-bridger-purchase.ts','lib/echo-corpus-guidance.ts','lib/flame-coin.ts'])
function sourceFiles(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?sourceFiles(path.join(dir,e.name)):/\.tsx?$/.test(e.name)?[path.join(dir,e.name)]:[])}
const stale=[]
for(const file of ['app','components','lib'].flatMap(sourceFiles)){
 if(legacyFiles.has(file))continue
 for(const [index,line] of read(file).split('\n').entries()){
  if(/(?:\b\d[\d,.]*|\})\s+(?:more\s+)?System Switch\b|\bSystem Switch (?:wallet|balance|price|currency|fee|spending|earnings|credit|amount)\b/i.test(line))stale.push(file+':'+(index+1))
 }
}
assert.deepEqual(stale,[],'Active currency labels must use TRX rather than the product name')
console.log('PASS: TRX denomination, role separation, exact confirmed native transfer, live-rate guards, and shared proof locks')
