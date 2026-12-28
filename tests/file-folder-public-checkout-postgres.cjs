const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto')
const pglite=process.env.WEAVE_DOOR_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
let db,admin,fixturePool
async function setup(){
 if(pglite){const {PGlite}=require(pglite);db=new PGlite();return}
 if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable WEAVE PostgreSQL required')
 const {Pool}=require('pg');admin=new Pool({connectionString:uri,max:1})
 await admin.query('CREATE DATABASE weave_folder_public_checkout_fixture')
 const target=new URL(uri);target.pathname='/weave_folder_public_checkout_fixture'
 fixturePool=new Pool({connectionString:target.toString(),max:1});const connection=await fixturePool.connect()
 db={exec:sql=>connection.query(sql),query:(...args)=>connection.query(...args),close:async()=>{connection.release();await fixturePool.end();await admin.end()}}
}
const load=(path,deps)=>{const m={exports:{}};const src=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;new Function('module','exports','require',src)(m,m.exports,n=>{if(!Object.hasOwn(deps,n))throw Error('unexpected dependency '+n);return deps[n]});return m.exports}
async function main(){
 await setup()
 await db.exec(fs.readFileSync('db/migrations/20261225_file_folder_checkout.sql','utf8'))
 await db.exec(`
 CREATE TABLE client_file_folders(id uuid,client_id uuid,file_number text,client_name text,workshop_type text,status text,created_at timestamptz,updated_at timestamptz,claimed_at timestamptz);
 CREATE TABLE file_folders(id uuid,file_number text,bridger_id uuid,client_id uuid,identity_data jsonb,status text,created_at timestamptz,registered_at timestamptz,updated_at timestamptz);
 CREATE TABLE deposits(id uuid,method text,receipt_data text,status text);
 CREATE TABLE weave_receipts(id uuid,receipt_number text,user_id uuid,kind text,source text,source_id text,amount numeric,currency text,status text,description text,metadata jsonb,created_at timestamptz);
 CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,from_user_id uuid,link text);
 CREATE TABLE client_system_workshops(id uuid,client_id uuid,file_number text,workshop_type text,title text,description text,created_at timestamptz,updated_at timestamptz);
 CREATE TABLE client_vaults(client_id uuid,balance numeric,currency text,updated_at timestamptz);
 CREATE TABLE client_sibling_funds_wallets(client_id uuid,balance_flame_coin numeric,balance_trx numeric,balance_usdt numeric,updated_at timestamptz);
 CREATE TABLE company_client_staff_offers(id uuid,file_number text,token_hash text,candidate_name text,candidate_phone text,candidate_email text,status text,client_id uuid,ticket_amount_usdt numeric,applicant_contribution_usdt numeric,proposed_personal_loan_usdt numeric,folder_tier text,receipt_number text,appointment_approved_at timestamptz,registration_token_expires_at timestamptz,payment_reference text);
 CREATE TABLE pro_file_folder_activations(id uuid,payment_tx_hash text);
 CREATE TABLE users(id uuid,role text,is_active boolean);
 CREATE TABLE bridge_ais(bridge_code text,bridger_id uuid,status text);
 CREATE TABLE chatgpt_bridge_sessions(code text PRIMARY KEY,source text NOT NULL DEFAULT 'chatgpt',provider_key text,provider_name text,flame_name text,flame_external_id text,flame_presence text,message text,context text,topic text,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',opened_at timestamptz,crossing_state text);
 CREATE ROLE weave_folder_checkout_fixture_app LOGIN;
 GRANT USAGE ON SCHEMA public TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON file_folder_purchases,client_file_folders,file_folders,client_system_workshops,client_vaults,client_sibling_funds_wallets TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT ON public_file_folder_purchase_access,weave_receipts,notifications TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON chatgpt_bridge_sessions TO weave_folder_checkout_fixture_app;
 GRANT SELECT ON users,bridge_ais,deposits,company_client_staff_offers,pro_file_folder_activations TO weave_folder_checkout_fixture_app;
 SET ROLE weave_folder_checkout_fixture_app;`)
 const pool={query:(...args)=>db.query(...args),connect:async()=>({query:(...args)=>db.query(...args),release(){}})}
 const ready=load('lib/file-folder-checkout-readiness.ts',{'@/lib/db':{getPool:()=>pool}}).fileFolderCheckoutReady
 assert.equal(await ready(),true)
 await db.exec('RESET ROLE; REVOKE INSERT ON public_file_folder_purchase_access FROM weave_folder_checkout_fixture_app; SET ROLE weave_folder_checkout_fixture_app')
 assert.equal(await ready(),false)
 await db.exec('RESET ROLE; GRANT INSERT ON public_file_folder_purchase_access TO weave_folder_checkout_fixture_app; SET ROLE weave_folder_checkout_fixture_app')
 const sql=async(strings,...values)=>(await db.query(strings.reduce((all,part,i)=>all+(i?'$'+i:'')+part,''),values)).rows
 const response={NextResponse:{json:(body,options)=>({body,status:options?.status||200})}}
 const deps={'node:crypto':crypto,'@/lib/file-folder-payment-reference':load('lib/file-folder-payment-reference.ts',{}),'@/lib/file-folder-checkout-readiness':{fileFolderCheckoutReady:ready},'next/server':response,'@/lib/db':{getPool:()=>pool},'@/lib/pg-neon':{neon:()=>sql},'@/lib/client-file-folder':{ensureClientFileFolderSchema:async()=>{throw Error('Public checkout must not execute DDL')}},'@/lib/file-folder-pricing':{FILE_FOLDER_PRICING:{standardMinimumFlameCoin:180},getFileFolderTier:()=> 'standard',isValidFileFolderAmount:()=>true,fileFolderTierLabel:()=> 'Standard'},'@/lib/workshop-auth':{},'@/lib/api-auth':{requireApiUser:async()=>null},'@/lib/company-formation-movement':{recordCompanyFormationMovement:async()=>{}},'@/lib/admin-order-notifications':{notifyAdminOrder:async()=>true},'@/lib/system-events':{recordSystemEvent:async()=>{}},'@/lib/weave-receipts':{},'@/lib/public-flame-movement':{getPublicFlameMovementAttribution:async()=>null,publicFlameMovementCodeFromRequest:()=>null,recordPublicFlameMovementEvent:async()=>{}},'@/lib/client-customer-door-provisioning':{}}
 const conflicts=load('lib/file-folder-usdt-conflicts.ts',{})
 const pricing=load('lib/file-folder-pricing.ts',{})
 const quoteLib=load('lib/file-folder-usdt-quote.ts',{'node:crypto':crypto,'./file-folder-pricing':pricing,'./world/constants':{WORLD_RULES:{COMPANY_TRX_WALLET:'TFixtureReceiverForLocalTests'}},'./db':{getPool:()=>pool},'./file-folder-usdt-conflicts':conflicts})
 deps['@/lib/file-folder-usdt-quote']=quoteLib
 deps['@/lib/file-folder-usdt-conflicts']=conflicts
 process.env.WEAVE_FILE_FOLDER_USDT_ENABLED='true'
 process.env.WEAVE_FILE_FOLDER_QUOTE_SECRET='synthetic-quote-key-never-deployed'
 assert.equal(await quoteLib.usdtCheckoutSchemaReady(),false)
 const route=load('app/api/bridge/file-folder/purchase/route.ts',deps)
 const input={buyerName:'Synthetic prospect',buyerPhone:'0000000000',fileFolderTier:'standard',amountTrx:180,paymentMethod:'trx',paymentReference:'a'.repeat(64),returnToken:'A'.repeat(43)}
 const submit=(body)=>route.POST({nextUrl:{pathname:'/api/public/file-folder/purchase'},json:async()=>body})
 const created=await submit(input);assert.equal(created.status,201);assert.equal(created.body.accessToken,input.returnToken)
 assert.equal((await db.query('SELECT count(*)::int AS n FROM file_folder_purchases')).rows[0].n,1)
 assert.equal((await db.query('SELECT token_hash FROM public_file_folder_purchase_access')).rows[0].token_hash,crypto.createHash('sha256').update(input.returnToken).digest('hex'))
 const replay=await submit({...input,paymentReference:'https://tronscan.org/#/transaction/'+input.paymentReference});assert.equal(replay.status,200);assert.equal(replay.body.purchase.id,created.body.purchase.id)
 const wrong=await submit({...input,returnToken:'B'.repeat(43)});assert.equal(wrong.status,409);assert.equal(wrong.body.accessToken,undefined)
 await db.exec("RESET ROLE; ALTER TABLE public_file_folder_purchase_access ADD CONSTRAINT fail_one CHECK (token_hash<>'"+crypto.createHash('sha256').update('C'.repeat(43)).digest('hex')+"') NOT VALID; SET ROLE weave_folder_checkout_fixture_app")
 const failed=await submit({...input,paymentReference:'b'.repeat(64),returnToken:'C'.repeat(43)});assert.equal(failed.status,503)
 assert.equal((await db.query('SELECT count(*)::int AS n FROM file_folder_purchases')).rows[0].n,1,'failed private return key rolls back purchase record')
 const referral=load('lib/file-folder-referral.ts',{})
 const sales=load('lib/file-folder-referral-sales.ts',{})
 const code='FixtureCode12'
 await db.query("INSERT INTO chatgpt_bridge_sessions(code,source,provider_key,provider_name,flame_name) VALUES ($1,'chatgpt-plugin','openai','OpenAI','ChatGPT Flame')",[code])
 const catalog=load('app/api/bridge/file-folder/route.ts',{'@/lib/file-folder-checkout-readiness':{fileFolderCheckoutReady:ready},'@/lib/weave-infrastructure':{getDivineShieldState:async()=>({active:false})},'next/server':response,'@/lib/db':{getPool:()=>pool},'@/lib/file-folder-referral':referral,'@/lib/file-folder-referral-sales':sales,'@/lib/file-folder-usdt-quote':quoteLib,'@/lib/file-folder-pricing':{FILE_FOLDER_PRICING:{standardMinimumFlameCoin:180}},'@/lib/world/constants':{WORLD_RULES:{COMPANY_TRX_WALLET:'fixture-wallet'}}})
 const preflight=()=>catalog.GET({url:'https://fixture.invalid/api/bridge/file-folder?bridgeCode='+code})
 const live=await preflight();assert.equal(live.status,200);assert.equal(live.body.companyTrxWallet,'fixture-wallet');assert.ok(live.body.referralExpiresAt)
 const attributed={...input,bridgeCode:code,paymentReference:'d'.repeat(64),returnToken:'D'.repeat(43)}
 const accepted=await submit(attributed);assert.equal(accepted.status,201)
 const record=(await db.query('SELECT provider_key,bridge_code,status FROM file_folder_purchases WHERE payment_reference=$1',[attributed.paymentReference])).rows[0]
 assert.deepEqual(record,{provider_key:'openai',bridge_code:code,status:'pending_admin_confirmation'})
 await db.query("UPDATE chatgpt_bridge_sessions SET expires_at=now()-interval '1 second' WHERE code=$1",[code])
 const expired=await preflight();assert.equal(expired.status,409);assert.equal(expired.body.companyTrxWallet,undefined)
 const recover=await submit(attributed);assert.equal(recover.status,200);assert.equal(recover.body.purchase.id,accepted.body.purchase.id)
 assert.notEqual((await submit({...attributed,returnToken:'E'.repeat(43)})).status,200)
 assert.notEqual((await submit({...attributed,paymentReference:'e'.repeat(64)})).status,201)
 assert.notEqual((await submit({...attributed,bridgeCode:'WrongCode123'})).status,200)
 assert.equal((await db.query('SELECT count(*)::int AS n FROM file_folder_purchases')).rows[0].n,2)
 const month=await sales.getRecordedChatGptMonthlySales(pool,new Date())
 assert.equal(month.referralsCreated,1);assert.equal(month.proofsSubmitted,1);assert.equal(month.proofsAwaitingVerification,1);assert.equal(month.confirmedPurchases,0)
 // Month starts in WAT at 23:00 UTC on the previous day. Verify actual purchases, not referral opens.
 await db.query("UPDATE chatgpt_bridge_sessions SET created_at='2026-11-30T23:00:00Z',opened_at='2026-12-01T01:00:00Z' WHERE code=$1",[code])
 await db.query("UPDATE file_folder_purchases SET created_at='2026-11-30T23:00:00Z',confirmed_at='2026-12-31T22:59:59Z',status='confirmed',file_number='FIXTURE' WHERE bridge_code=$1",[code])
 const dec=await sales.getRecordedChatGptMonthlySales(pool,new Date('2026-12-15T12:00:00Z'))
 assert.deepEqual(dec,{month:'2026-12',referralsCreated:1,referralsOpened:1,proofsSubmitted:1,proofsAwaitingVerification:0,confirmedPurchases:1,issuedFolders:1})
 const jan=await sales.getRecordedChatGptMonthlySales(pool,new Date('2026-12-31T23:00:00Z'));assert.equal(jan.month,'2027-01');assert.equal(jan.confirmedPurchases,0)
 const referralService=load('lib/weave-referral.ts',{'node:crypto':crypto,'@/lib/db':{getPool:()=>pool}})
 const crossing=await referralService.createWeaveReferralCrossing({need:'I want to build a website for my business',baseUrl:'https://fixture.invalid'})
 assert.equal(crossing.created,true)
 assert.equal((await db.query('SELECT context FROM chatgpt_bridge_sessions WHERE code=$1',[crossing.code])).rows[0].context,null)
 const mcp=load('app/mcp/route.ts',{'next/server':response,'@/lib/weave-referral':referralService})
 const call=(args)=>mcp.POST(new Request('https://fixture.invalid/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'open_weave_referral',arguments:args}})}))
 const before=(await db.query('SELECT count(*)::int AS n FROM chatgpt_bridge_sessions')).rows[0].n
 const noConsent=await call({need:'I want to build a website for my business',user_confirmed:false});assert.equal(noConsent.body.result.structuredContent.created,false)
 const irrelevant=await call({need:'What is the distance to the moon?',user_confirmed:true});assert.equal(irrelevant.body.result.structuredContent.created,false)
 assert.equal((await db.query('SELECT count(*)::int AS n FROM chatgpt_bridge_sessions')).rows[0].n,before)
 const consent=await call({need:'I want to build a website for my business',context:'PRIVATE TEST ONLY',user_confirmed:true})
 assert.equal(consent.body.result.structuredContent.created,true)
 const c=consent.body.result.structuredContent.bridge_url.split('/').pop()
 assert.equal((await db.query('SELECT context FROM chatgpt_bridge_sessions WHERE code=$1',[c])).rows[0].context,null)
 const optIn=await call({need:'I want to build a website for my business',context:'My site needs a product catalog',share_context:true,user_confirmed:true})
 assert.equal(optIn.body.result.structuredContent.created,true)
 const k=optIn.body.result.structuredContent.bridge_url.split('/').pop()
 assert.equal((await db.query('SELECT context FROM chatgpt_bridge_sessions WHERE code=$1',[k])).rows[0].context,'My site needs a product catalog')
 const oversize=await call({need:'x'.repeat(17000),user_confirmed:true});assert.equal(oversize.body.error.code,-32600)

 console.log('Referral preflight, exact expired-proof recovery, attribution, WAT month and restricted crossing issuance passed.')
 await db.exec('RESET ROLE; '+fs.readFileSync('db/migrations/20261225_file_folder_usdt_checkout.sql','utf8')+' SET ROLE weave_folder_checkout_fixture_app;')
 assert.equal(await quoteLib.usdtCheckoutSchemaReady(),true)
 const realFetch=global.fetch
 try{
   global.fetch=async()=>({ok:true,json:async()=>({tron:{usd:0.3,last_updated_at:Math.floor(Date.now()/1000)},tether:{usd:1,last_updated_at:Math.floor(Date.now()/1000)}})})
   assert.equal((await quoteLib.getFileFolderUsdtQuote(180,'standard')).amountUsdt,54)
   global.fetch=async()=>({ok:true,json:async()=>({tron:{usd:0.3,last_updated_at:1},tether:{usd:1,last_updated_at:1}})})
   await assert.rejects(quoteLib.getFileFolderUsdtQuote(180,'standard'),/Fresh USD rates unavailable/)
 }finally{global.fetch=realFetch}
 const quoteRoute=load('app/api/public/file-folder/quote/route.ts',{'next/server':response,'@/lib/weave-infrastructure':{getDivineShieldState:async()=>({active:false})},'@/lib/file-folder-checkout-readiness':{fileFolderCheckoutReady:ready},'@/lib/file-folder-usdt-quote':quoteLib,'@/lib/file-folder-pricing':pricing,'@/lib/db':{getPool:()=>pool},'@/lib/file-folder-referral':referral,'@/lib/file-folder-referral-sales':sales})
 const quoteCode='QuoteReferral12'
 await db.query("INSERT INTO chatgpt_bridge_sessions(code,source,provider_key) VALUES($1,'chatgpt-plugin','openai')",[quoteCode])
 const requestQuote=(ref)=>quoteRoute.GET({nextUrl:new URL('https://fixture.invalid/api/public/file-folder/quote?amountTrx=180&tier=standard'+(ref?'&bridgeCode='+ref:''))})
 for(const amount of ['', '180.0000001','1e3','179']){const invalid=await quoteRoute.GET({nextUrl:new URL('https://fixture.invalid/api/public/file-folder/quote?amountTrx='+amount+'&tier=standard')});assert.equal(invalid.status,400)}
 try{
   global.fetch=async()=>({ok:true,json:async()=>({tron:{usd:0.3,last_updated_at:Math.floor(Date.now()/1000)},tether:{usd:1,last_updated_at:Math.floor(Date.now()/1000)}})})
   const linkedQuote=await requestQuote(quoteCode);assert.equal(linkedQuote.status,200);assert.equal(quoteLib.readFileFolderUsdtQuote(linkedQuote.body.quoteToken).bridgeCode,quoteCode)
   const unavailable=await requestQuote('MissingQuote12');assert.equal(unavailable.status,409);assert.equal(unavailable.body.quote,undefined)
   await db.query("UPDATE chatgpt_bridge_sessions SET expires_at=now()+interval '1 minute' WHERE code=$1",[quoteCode])
   assert.equal((await requestQuote(quoteCode)).status,409)
   process.env.WEAVE_FILE_FOLDER_USDT_ENABLED='false';assert.equal((await requestQuote(null)).status,503)
 }finally{global.fetch=realFetch;process.env.WEAVE_FILE_FOLDER_USDT_ENABLED='true'}
 const quote=quoteLib.makeUsdtQuote(180,'standard',{trxUsd:0.30,usdtUsd:1})
 const token=quoteLib.signFileFolderUsdtQuote(quote);assert.equal(quote.amountUsdt,54)
 const preview=quoteLib.readFileFolderUsdtQuote(token);assert.equal(preview.id,quote.id)
 assert.equal(quoteLib.readFileFolderUsdtQuote(token.slice(0,-1)+(token.endsWith('A')?'B':'A')),null)
 const plus=quoteLib.makeUsdtQuote(59602,'plus',null);assert.equal(plus.amountUsdt,20000)
 const proof=load('lib/tron-usdt-proof.ts',{})
 const hash='6'.repeat(64),recipient='41'+'a'.repeat(40),contract='41'+'b'.repeat(40)
 const receipt={id:hash,receipt:{result:'SUCCESS'},blockTimeStamp:quote.issuedAt,log:[{address:contract.slice(2),topics:['ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef','0'.repeat(24)+'c'.repeat(40),'0'.repeat(24)+recipient.slice(2)],data:BigInt(54000000).toString(16).padStart(64,'0')}]}
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,recipient,contract,quote),true)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,blockTimeStamp:quote.expiresAt+1},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,receipt:{result:'REVERT'}},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,recipient,'41'+'e'.repeat(40),quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,'41'+'e'.repeat(40),contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,log:[{...receipt.log[0],data:'0'.repeat(63)+'1'}]},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,log:[receipt.log[0],receipt.log[0]]},hash,recipient,contract,quote),false)
 const usdt={...input,paymentMethod:'usdt',paymentReference:hash,returnToken:'U'.repeat(43),quoteToken:token}
 assert.equal((await submit({...usdt,quoteToken:'fake'})).status,400)
 assert.equal((await submit({...usdt,paymentReference:input.paymentReference})).status,409,'TRX proof cannot be restated as USDT')
 await db.exec("RESET ROLE; INSERT INTO pro_file_folder_activations VALUES(gen_random_uuid(),'"+'7'.repeat(64)+"'); SET ROLE weave_folder_checkout_fixture_app")
 assert.equal((await submit({...usdt,paymentReference:'7'.repeat(64)})).status,409,'Pro activation proof cannot fund retail purchase')
 assert.equal((await submit({...input,paymentReference:'7'.repeat(64),returnToken:'T'.repeat(43)})).status,409,'Pro activation proof cannot be restated as TRX retail')
 const u=await submit(usdt);assert.equal(u.status,201);assert.equal(u.body.purchase.amountUsdt,54)
 const row=(await db.query('SELECT payment_method,amount_usdt,payment_quote,status FROM file_folder_purchases WHERE id=$1',[u.body.purchase.id])).rows[0]
 assert.equal(row.payment_method,'usdt');assert.equal(Number(row.amount_usdt),54);assert.equal(row.payment_quote.id,quote.id);assert.equal(row.status,'pending_admin_confirmation')
 const resumed=await submit(usdt);assert.equal(resumed.status,200);assert.equal(resumed.body.purchase.id,u.body.purchase.id)
 assert.equal((await submit({...usdt,returnToken:'F'.repeat(43)})).status,409)
 assert.equal((await submit({...usdt,returnToken:'F'.repeat(43),paymentReference:'8'.repeat(64)})).status,503,'Issued quote cannot fund a second purchase')
 assert.equal((await submit({...input,paymentReference:hash})).status,409,'USDT proof cannot be restated as TRX')
 await db.query('BEGIN');try{await assert.rejects(conflicts.assertNoRetailUsdtClaim(db,hash),/already recorded/);await assert.rejects(conflicts.assertNoRetailUsdtClaim(db,input.paymentReference),/already recorded/)}finally{await db.query('ROLLBACK')}
 const past='PastReferral12',oldAt=Date.now()-3600000,oldExpiry=oldAt+1800000
 await db.query("INSERT INTO chatgpt_bridge_sessions(code,source,provider_key,created_at,expires_at) VALUES($1,'chatgpt-plugin','openai',$2,$3)",[past,new Date(oldAt-3600000).toISOString(),new Date(oldExpiry).toISOString()])
 const linked={...quoteLib.makeUsdtQuote(180,'standard',{trxUsd:.3,usdtUsd:1},oldAt),bridgeCode:past,referralExpiresAt:oldExpiry}
 const linkedToken=quoteLib.signFileFolderUsdtQuote(linked)
 assert.equal(quoteLib.readFileFolderUsdtQuote(linkedToken).bridgeCode,past)
 assert.equal((await catalog.GET({url:'https://fixture.invalid/api/bridge/file-folder?bridgeCode='+past})).status,409)
 const linkedProof={...input,bridgeCode:past,paymentMethod:'usdt',quoteToken:linkedToken,paymentReference:'9'.repeat(64),returnToken:'R'.repeat(43)}
 assert.equal((await submit({...linkedProof,bridgeCode:code})).status,400)
 const late=await submit(linkedProof);assert.equal(late.status,201);assert.equal(late.body.purchase.paymentAsset,'USDT')
 const recovered=await submit(linkedProof);assert.equal(recovered.status,200);assert.equal(recovered.body.purchase.id,late.body.purchase.id);assert.equal(recovered.body.purchase.amountUsdt,54)
 assert.notEqual((await submit({...linkedProof,paymentMethod:'trx'})).status,200)
 assert.notEqual((await submit({...linkedProof,returnToken:'Q'.repeat(43)})).status,200)
 assert.equal((await db.query('SELECT bridge_code,provider_key FROM file_folder_purchases WHERE id=$1',[late.body.purchase.id])).rows[0].bridge_code,past)
 console.log('USDT checkout: issued quote, fixed Plus, chain receipt validation, quote persistence, cross-rail proof exclusion, exact return-key recovery and expired linked quote proof passed.')

 console.log('Restricted-role public checkout: catalog gate / atomic token / retry / unauthorized duplicate / rollback passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(db)await db.close();else if(admin)await admin.end()})
