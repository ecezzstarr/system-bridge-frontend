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
 CREATE TABLE company_client_staff_offers(id uuid,file_number text,token_hash text,candidate_name text,candidate_phone text,candidate_email text,status text,client_id uuid,ticket_amount_usdt numeric,applicant_contribution_usdt numeric,proposed_personal_loan_usdt numeric,folder_tier text,receipt_number text,appointment_approved_at timestamptz,registration_token_expires_at timestamptz);
 CREATE ROLE weave_folder_checkout_fixture_app LOGIN;
 GRANT USAGE ON SCHEMA public TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON file_folder_purchases,client_file_folders,file_folders,client_system_workshops,client_vaults,client_sibling_funds_wallets TO weave_folder_checkout_fixture_app;
 GRANT SELECT,INSERT ON public_file_folder_purchase_access,weave_receipts,notifications TO weave_folder_checkout_fixture_app;
 GRANT SELECT ON deposits,company_client_staff_offers TO weave_folder_checkout_fixture_app;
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
 console.log('Restricted-role public checkout: catalog gate / atomic token / retry / unauthorized duplicate / rollback passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(db)await db.close();else if(admin)await admin.end()})
