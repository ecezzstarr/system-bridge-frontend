const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const path = require('node:path')
const root = path.join(__dirname,'..')
const load = (file,dependencies,consoleOverride=console) => {
 const module={exports:{}}
 const content=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
 }).outputText
 vm.runInNewContext(content,{module,exports:module.exports,Error,console:consoleOverride,
  require:name=>{assert(Object.hasOwn(dependencies,name),name);return dependencies[name]}})
 return module.exports
}
const id=n=>'01234567-0000-4000-8000-'+String(n).padStart(12,'0')
async function run(){
 const helper=fs.readFileSync(path.join(root,'lib/flame-provider-notifications.ts'),'utf8')
 assert(helper.includes("'Weave Flame Provider','/admin/flame-provider'"))
 assert(!helper.includes('/admin/company-active-wallet')&&!helper.includes('?activity='),
  'Provider inbox links must not carry private IDs or route to the Pro external wallet')
 // Use a fixture connection if supplied in the environment; default CI uses a strict request-boundary double.
 let helperCalls=[]
 let signedIn={id:id(3),role:'client'}
 let purchase
 let buyError=false
 let settlement='ready',quoteReads=0
 let events=[]
 const route=load('app/api/flame-subscription/route.ts',{
  'next/server':{NextResponse:{json:(data,options)=>({data,...options})}},
  '@/lib/auth-api':{getAuthUser:async()=>signedIn},
  '@/lib/db':{getPool:()=>({})},
  '@/lib/flame-treasury':{flameTreasuryState:async()=>settlement},
  '@/lib/flame-provider-notifications':{notifyFlameProviderPurchase:async(...args)=>{events.push('notice');helperCalls.push(args)}},
  '@/lib/flame-usage':{
   buyFlamePack:async()=>{events.push('purchase');if(buyError)throw Error('Insufficient wallet balance');return purchase},
   readFlamePurchase:async()=>purchase?.purchase,readRecentFlamePurchases:async owner=>owner===id(3)?[{id:id(10)}]:[],flamePlanQuotes:async()=>{quoteReads++;return []},
   flameUsageStatus:async()=>({}),flameWalletBalance:async()=>100,
  }
 })
 const req={nextUrl:new URL('http://local/?requestId='+id(9)),json:async()=>({confirmation:'BUY FLAME USAGE',requestId:id(9),planId:'starter',expectedUsdCents:100,maxAmountTrx:10,purchaseId:id(97),ownerId:id(98)})}
 purchase={purchase:{id:id(10)},replayed:false}
 signedIn=null
 assert.equal((await route.POST(req)).status,401)
 signedIn={id:id(3),role:'admin'}
 assert.equal((await route.POST(req)).status,403)
 signedIn={id:id(3),role:'client'}
 assert.equal((await route.POST({...req,json:async()=>({})})).status,400)
 buyError=true
 assert.equal((await route.POST(req)).status,409)
 buyError=false
 assert.equal(helperCalls.length,0)
 settlement='primary_wallet_unavailable'
 const unavailable=await route.GET({...req,nextUrl:new URL('http://local/')})
 assert.equal(unavailable.status,200);assert.equal(unavailable.data.settlementReady,false);assert.equal(quoteReads,0);assert.equal(unavailable.data.walletBalance,100);assert.equal(unavailable.data.purchases[0].id,id(10))
 settlement='ready'
 const ready=await route.GET({...req,nextUrl:new URL('http://local/')})
 assert.equal(ready.status,200);assert.equal(ready.data.settlementReady,true);assert.equal(quoteReads,1)
 assert.equal(helperCalls.length,0,'Ordinary subscription reads do not emit alerts')
 events=[]
 assert.equal((await route.POST(req)).status,200)
 assert.deepEqual(events,['purchase','notice'])
 assert.deepEqual(helperCalls[0],[id(10),id(3)],'Only settled purchase and authenticated owner reach the notice adapter')
 purchase.replayed=true
 assert.equal((await route.POST(req)).status,200)
 assert.deepEqual(helperCalls[1],helperCalls[0],'Replay must retry the same durable notice key')
 assert.equal((await route.GET(req)).status,200)
 assert.deepEqual(helperCalls[2],helperCalls[0],'Only exact owned receipt recovery retries notice')
 purchase=null
 assert.equal((await route.GET(req)).status,200)
 assert.equal(helperCalls.length,3)
 if(!process.env.WEAVE_FLAME_NOTICE_POSTGRES_FIXTURE){
  console.log('Flame provider purchase route tests passed')
  return
 }
 const {PGlite}=require(process.env.WEAVE_FLAME_NOTICE_POSTGRES_FIXTURE)
 const db=new PGlite()
 const pool={query:(...args)=>db.query(...args),connect:async()=>({
  query:(...args)=>db.query(...args),release:()=>{}
 })}
 const {notifyFlameProviderPurchase:notify}=load('lib/flame-provider-notifications.ts',{'@/lib/db':{getPool:()=>pool}},{error(){}})
 try{
  await db.exec(`CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean);
    CREATE TABLE weave_flame_usage_purchases(id uuid PRIMARY KEY,user_id uuid NOT NULL,units int NOT NULL);
    CREATE TABLE notifications(user_id uuid NOT NULL,type text NOT NULL,title text NOT NULL,content text NOT NULL,from_user_name text,link text,
    CONSTRAINT test_delivery_gate CHECK(title <> 'Flame usage purchase settled'))`)
  await db.exec("CREATE ROLE weave_app; REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO weave_app")
  await db.exec(fs.readFileSync(path.join(root,'migrations/20261221_flame_provider_purchase_notices.sql'),'utf8'))
  await db.exec("GRANT SELECT ON users,weave_flame_usage_purchases TO weave_app; GRANT INSERT ON notifications TO weave_app")
  for(const [n,role,active] of [[1,'admin',true],[2,'admin',false],[3,'client',true],[4,'admin',true],[5,'agent',true]])
   await db.query('INSERT INTO users VALUES ($1,$2,$3)',[id(n),role,active])
  for(const n of [10,11,12])await db.query('INSERT INTO weave_flame_usage_purchases VALUES ($1,$2,60)',[id(n),id(3)])
  const notices=async()=> (await db.query('SELECT * FROM notifications ORDER BY user_id')).rows
  const claims=async()=> (await db.query('SELECT purchase_id FROM weave_flame_provider_purchase_notices ORDER BY purchase_id')).rows
  const notifyAsApp=async(...args)=>{await db.exec('SET ROLE weave_app');try{await notify(...args)}finally{await db.exec('RESET ROLE')}}
  await notifyAsApp(id(10),id(3))
  assert.equal((await claims()).length,0,'Failed inbox insertion cannot consume delivery receipt')
  await db.exec('ALTER TABLE notifications DROP CONSTRAINT test_delivery_gate')
  await notifyAsApp(id(10),id(5)); await notifyAsApp(id(999),id(3))
  assert.equal((await notices()).length,0,'Wrong owner and nonexistent source cannot emit')
  await notifyAsApp(id(10),id(3)); await notifyAsApp(id(10),id(3))
  const rows=await notices()
  assert.deepEqual(rows.map(x=>x.user_id),[id(1),id(4)])
  assert(rows.every(x=>x.type==='company_activity_flame_usage_purchased'&&x.content.includes('60 usage units')&&x.link==='/admin/flame-provider'))
  await db.exec('DELETE FROM notifications')
  await notifyAsApp(id(10),id(3))
  assert.equal((await notices()).length,0,'Deleting inbox history cannot rearm a settled event')
  await db.exec("UPDATE users SET is_active=false WHERE role='admin'")
  await notifyAsApp(id(11),id(3))
  assert.equal((await claims()).length,1,'No audience does not consume event')
  await db.exec("UPDATE users SET is_active=true WHERE role='admin'")
  await notifyAsApp(id(11),id(3)); await notifyAsApp(id(12),id(3))
  assert.equal((await claims()).length,3)
  assert.equal((await notices()).length,6)
 }finally{await db.close()}
 console.log('Flame provider purchase route and isolated PostgreSQL fixture tests passed')
}
run().catch(error=>{console.error(error);process.exitCode=1})
