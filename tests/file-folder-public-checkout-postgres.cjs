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
 CREATE ROLE weave_folder_checkout_fixture_app LOGIN;
 GRANT USAGE ON SCHEMA public TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON file_folder_purchases,client_file_folders,file_folders,client_system_workshops,client_vaults,client_sibling_funds_wallets TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT ON public_file_folder_purchase_access,weave_receipts,notifications TO weave_folder_checkout_fixture_app;
 GRANT SELECT ON deposits,company_client_staff_offers,pro_file_folder_activations TO weave_folder_checkout_fixture_app;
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
 await db.exec('RESET ROLE; '+fs.readFileSync('db/migrations/20261225_file_folder_usdt_checkout.sql','utf8')+' SET ROLE weave_folder_checkout_fixture_app;')
 assert.equal(await quoteLib.usdtCheckoutSchemaReady(),true)
 const realFetch=global.fetch
 try{
   global.fetch=async()=>({ok:true,json:async()=>({tron:{usd:0.3,last_updated_at:Math.floor(Date.now()/1000)},tether:{usd:1,last_updated_at:Math.floor(Date.now()/1000)}})})
   assert.equal((await quoteLib.getFileFolderUsdtQuote(180,'standard')).amountUsdt,54)
   global.fetch=async()=>({ok:true,json:async()=>({tron:{usd:0.3,last_updated_at:1},tether:{usd:1,last_updated_at:1}})})
   await assert.rejects(quoteLib.getFileFolderUsdtQuote(180,'standard'),/Fresh USD rates unavailable/)
 }finally{global.fetch=realFetch}
 const quote=quoteLib.makeUsdtQuote(180,'standard',{trxUsd:0.30,usdtUsd:1})
 const token=quoteLib.signFileFolderUsdtQuote(quote);assert.equal(quote.amountUsdt,54)
 const preview=quoteLib.readFileFolderUsdtQuote(token);assert.equal(preview.id,quote.id)
 assert.equal(quoteLib.readFileFolderUsdtQuote(token.slice(0,-1)+(token.endsWith('A')?'B':'A')),null)
 const plus=quoteLib.makeUsdtQuote(59602,'plus',null);assert.equal(plus.amountUsdt,20000)
 const proof=load('lib/tron-usdt-proof.ts',{})
 const hash='d'.repeat(64),recipient='41'+'a'.repeat(40),contract='41'+'b'.repeat(40)
 const receipt={id:hash,receipt:{result:'SUCCESS'},blockTimeStamp:quote.issuedAt,log:[{address:contract.slice(2),topics:['ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef','0'.repeat(24)+'c'.repeat(40),'0'.repeat(24)+recipient.slice(2)],data:BigInt(54000000).toString(16).padStart(64,'0')}]}
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,recipient,contract,quote),true)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,blockTimeStamp:quote.expiresAt+1},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,receipt:{result:'REVERT'}},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,recipient,'41'+'e'.repeat(40),quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer(receipt,hash,'41'+'e'.repeat(40),contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,log:[{...receipt.log[0],data:'0'.repeat(63)+'1'}]},hash,recipient,contract,quote),false)
 assert.equal(proof.matchesConfirmedUsdtTransfer({...receipt,log:[receipt.log[0],receipt.log[0]]},hash,recipient,contract,quote),false)
 const usdt={...input,paymentMethod:'usdt',paymentReference:hash,returnToken:'D'.repeat(43),quoteToken:token}
 assert.equal((await submit({...usdt,quoteToken:'fake'})).status,400)
 assert.equal((await submit({...usdt,paymentReference:input.paymentReference})).status,409,'TRX proof cannot be restated as USDT')
 await db.exec("RESET ROLE; INSERT INTO pro_file_folder_activations VALUES(gen_random_uuid(),'"+'e'.repeat(64)+"'); SET ROLE weave_folder_checkout_fixture_app")
 assert.equal((await submit({...usdt,paymentReference:'e'.repeat(64)})).status,409,'Pro activation proof cannot fund retail purchase')
 const u=await submit(usdt);assert.equal(u.status,201);assert.equal(u.body.purchase.amountUsdt,54)
 const row=(await db.query('SELECT payment_method,amount_usdt,payment_quote,status FROM file_folder_purchases WHERE id=$1',[u.body.purchase.id])).rows[0]
 assert.equal(row.payment_method,'usdt');assert.equal(Number(row.amount_usdt),54);assert.equal(row.payment_quote.id,quote.id);assert.equal(row.status,'pending_admin_confirmation')
 const resumed=await submit(usdt);assert.equal(resumed.status,200);assert.equal(resumed.body.purchase.id,u.body.purchase.id)
 assert.equal((await submit({...usdt,returnToken:'F'.repeat(43)})).status,409)
 assert.equal((await submit({...usdt,returnToken:'F'.repeat(43),paymentReference:'f'.repeat(64)})).status,503,'Issued quote cannot fund a second purchase')
 assert.equal((await submit({...input,paymentReference:hash})).status,409,'USDT proof cannot be restated as TRX')
 await db.query('BEGIN');try{await assert.rejects(conflicts.assertNoRetailUsdtClaim(db,hash),/already recorded/)}finally{await db.query('ROLLBACK')}
 console.log('USDT checkout: issued quote, fixed Plus, chain receipt validation, quote persistence, cross-rail proof exclusion and exact return-key recovery passed.')
 console.log('Restricted-role public checkout: catalog gate / atomic token / retry / unauthorized duplicate / rollback passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(db)await db.close();else if(admin)await admin.end()})
