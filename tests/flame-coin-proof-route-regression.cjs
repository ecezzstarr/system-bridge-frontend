const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const validId='80000000-0000-4000-8000-000000000001'
const exported={};let writes=0
const pool={query:async(text,args)=>{if(text.includes('SELECT payment_method'))return {rows:[{payment_method:'bank'}]};if(text.includes('SELECT id FROM'))return {rows:[]};if(text.includes('UPDATE weave_flame_coin_orders')){writes++;assert.equal(args[1],'qa.person@example.invalid');return {rows:[{id:validId,status:'proof_submitted'}]}};throw Error('Unexpected SQL')}}
let opened=0,released=0
const transactions=[]
pool.connect=async()=>{
 opened++
 return {query:async(text,args)=>{
  if(['BEGIN','COMMIT','ROLLBACK'].includes(text)){transactions.push(text);return {rows:[]}}
  return pool.query(text,args)
 },release:()=>{released++}}
}
const deps={'next/server':{NextResponse:{json:(x,opt)=>new Response(JSON.stringify(x),opt)}},'@/lib/db':{getPool:()=>pool},'@/lib/admin-order-notifications':{notifyAdminOrder:async()=>{}},'@/lib/weave-flame-coin-sales':{ensureFlameCoinSalesSchema:async()=>{},validFlameCoinAmount:()=>true,validFlameCoinOrderId:id=>id===validId,isFlameCoinPaymentMethod:x=>x==='bank',validFlameCoinProof:(_,ref)=>ref.length>=8}}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/public/weave-flame-coin-sales/route.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText,{exports:exported,require:name=>deps[name],Response,console})
;(async()=>{const make=email=>({json:async()=>({action:'submit_proof',orderId:validId,email,paymentReference:'QA-PROOF-ONLY'})});assert.equal((await exported.POST(make('qa.person@example.invalid'))).status,200,'Normal matching email must reach proof persistence');assert.equal(writes,1);for(const bad of ['broken','qa@@example.invalid','a b@example.invalid'])assert.equal((await exported.POST(make(bad))).status,400);assert.equal(writes,1,'Malformed email cannot write proof');assert.equal(opened,1,'Only valid input may open a write transaction');assert.equal(released,1,'Proof transaction releases its client');assert.deepEqual(transactions,['BEGIN','COMMIT'],'Proof persists once, without settlement');console.log('Flame Coin proof HTTP route: valid email accepted, malformed email blocked, no settlement or wallet mutation')})().catch(e=>{console.error(e);process.exitCode=1})
