const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
async function run(){
 const engine=process.env.WEAVE_DOOR_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 let db,owner
 if(engine){const {PGlite}=require(engine);const memory=new PGlite();db={exec:s=>memory.exec(s),query:(...a)=>memory.query(...a),end:()=>memory.close()}}
 else {
   if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable WEAVE PostgreSQL required')
   const {Pool}=require('pg');owner=new Pool({connectionString:uri,max:1})
   await owner.query('CREATE DATABASE weave_folder_decision_fixture').catch(e=>{if(e.code!=='42P04')throw e})
   const target=new URL(uri);target.pathname='/weave_folder_decision_fixture'
   db=new Pool({connectionString:target.toString(),max:1})
 }
 try{
  await (db.exec?db.exec.bind(db):db.query.bind(db))(`
   DROP TABLE IF EXISTS users,notifications,weave_receipts,file_folder_purchases,client_file_folders CASCADE;
   CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean);
   CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,link text);
   CREATE TABLE weave_receipts(user_id uuid,kind text,source text,source_id text,status text);
   CREATE TABLE file_folder_purchases(id uuid PRIMARY KEY,client_id uuid,amount_trx numeric,file_folder_tier text,status text,buyer_name text,buyer_email text,bridger_id uuid,payment_method text,payment_reference text,file_number text,confirmed_at timestamptz,confirmed_by uuid);
   CREATE TABLE client_file_folders(file_number text PRIMARY KEY,client_name text,workshop_type text,status text,client_id uuid,updated_at timestamptz);
  `)
  const id=n=>'61000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const [seller,other,bridger,admin,inactive]=[1,2,3,4,5].map(id)
  await db.query("INSERT INTO users VALUES($1,'client',true),($2,'client',true),($3,'bridger',true),($4,'admin',true),($5,'client',false)",[seller,other,bridger,admin,inactive])
  const make=async(n,who,receiptOwner)=>{
    await db.query("INSERT INTO file_folder_purchases VALUES($1,$2,20,'standard','pending_admin_confirmation','PRIVATE NAME','private@invalid.example',$3,'trx','PRIVATE PAYMENT',NULL,NULL,NULL)",[id(n),who,bridger])
    if(receiptOwner)await db.query("INSERT INTO weave_receipts VALUES($1,'purchase','file_folder',$2,'pending')",[receiptOwner,id(n)])
  }
  await make(11,seller,seller);await make(12,seller,seller);await make(13,null,null)
  await make(14,other,seller);await make(15,inactive,inactive);await make(16,seller,null)
  await make(17,seller,seller)
  const sql=async(strings,...values)=>(await db.query(strings.reduce((a,s,i)=>a+(i?'$'+i:'')+s,''),values)).rows
  const bridgeNotices=[]
  let allowChain=false,allowNativeChain=false
  const deps={
    'next/server':{NextResponse:{json:(body,opt)=>Response.json(body,opt)}},
    '@/lib/db':{sql,getPool:()=>({connect:async()=>({query:(...args)=>db.query(...args),release(){}})})},
    '@/lib/file-folder-usdt-quote':{validStoredUsdtQuote:q=>q?.version===1&&q?.asset==='USDT'},
    '@/lib/tron-usdt-proof':{verifyConfirmedFileFolderUsdt:async()=>{if(!allowChain)throw Error('No solidified transfer')}},
    '@/lib/tron-deposit-proof':{verifyConfirmedTrxDeposit:async()=>{if(!allowNativeChain)throw Error('No native transfer')}},
    '@/lib/file-folder-usdt-conflicts':{findUsdtFeeConflict:async()=>false},'@/lib/auth-api':{getAuthUser:async r=>r.headers.get('authorization')==='admin'?{id:admin,role:'admin'}:null},
    '@/lib/flame-schema':{ensureFlameSchema:async()=>{}},'@/lib/company-formation-movement':{recordCompanyFormationMovement:async()=>{}},
    '@/lib/system-events':{recordSystemEvent:async()=>{}},'@/lib/fne':{generateFileNumber:async(_,{purchaseId})=>({file_number:'FN-'+purchaseId})},
    '@/lib/client-file-folder':{ensureClientFileFolderSchema:async()=>{}},
    '@/lib/file-folder-pricing':{FILE_FOLDER_PRICING:{},fileFolderTierLabel:()=> 'Standard',getFileFolderTier:()=> 'standard'},
    '@/lib/bridger-commission-router':{creditBridgerActivityCommission:async()=>({bridgerShare:true})},
    '@/lib/regional-manager-commission':{creditRegionalManagerFileFolderCommission:async()=>null},
    '@/lib/deposit-notifications':{notifyUser:async who=>bridgeNotices.push(who)},
    '@/lib/file-folder-purchase-activation':{
      resolveExistingClientForFileFolderPurchase:async(s,p)=>({id:p.client_id||seller,name:'Synthetic'}),
      activatePurchasedFileFolderForClient:async({clientId,purchaseId})=>{
        await db.query('UPDATE file_folder_purchases SET client_id=$1 WHERE id=$2 AND client_id IS NULL',[clientId,purchaseId])
        return {}
      }
    }
  }
  const mod={exports:{}},src=ts.transpileModule(fs.readFileSync('app/api/admin/bridge-deposits/verify/route.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText
  new Function('module','exports','require',src)(mod,mod.exports,n=>{if(!Object.hasOwn(deps,n))throw Error('Unexpected dependency '+n);return deps[n]})
  const decide=async(n,status,authorized=true)=>mod.exports.POST(new Request('https://example.test',{method:'POST',headers:authorized?{authorization:'admin'}:{},body:JSON.stringify({source:'file_folder_purchase',depositId:id(n),status})}))
  assert.equal((await decide(11,'approved',false)).status,403)
  assert.equal((await decide(11,'approved')).status,200)
  assert.equal((await decide(11,'approved')).status,200,'Approval replay')
  assert.equal((await decide(12,'rejected')).status,200)
  assert.equal((await decide(12,'rejected')).status,409,'Rejection replay')
  assert.equal((await decide(13,'approved')).status,200,'Guest could activate by existing matching logic but is not a trusted recipient')
  assert.equal((await decide(14,'rejected')).status,200,'Receipt for another account is not ownership')
  assert.equal((await decide(15,'rejected')).status,200,'Do not notify inactive account')
  assert.equal((await decide(16,'rejected')).status,200,'Backfilled Client binding without receipt does not authorize notification')
  const before=(await db.query('SELECT * FROM notifications ORDER BY title')).rows
  assert.deepEqual(before.map(x=>[x.user_id,x.title]),[[seller,'File Folder payment not verified'],[seller,'File Folder payment verified']])
  assert(!/PRIVATE|@invalid/.test(JSON.stringify(before)))
  const terminalBridgerNotices=bridgeNotices.length;assert.equal(terminalBridgerNotices,6)
  await db.query("ALTER TABLE notifications ADD CONSTRAINT fixture_fail CHECK (title<>'File Folder payment verified') NOT VALID")
  assert.equal((await decide(17,'approved')).status,500)
  const stillPending=(await db.query('SELECT status FROM file_folder_purchases WHERE id=$1',[id(17)])).rows[0]
  assert.equal(stillPending.status,'pending_admin_confirmation','Decision and its Client alert roll back together')
  assert.equal(bridgeNotices.length,terminalBridgerNotices)
  await db.query('ALTER TABLE notifications DROP CONSTRAINT fixture_fail')
  assert.equal((await decide(17,'approved')).status,200)
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM notifications')).rows[0].n,3)
  await db.query('ALTER TABLE file_folder_purchases ADD COLUMN amount_usdt numeric, ADD COLUMN payment_quote jsonb, ADD COLUMN payment_verified_at timestamptz')
  const quote={version:1,asset:'USDT',tier:'standard',amountTrx:20,amountUsdt:6}
  await db.query("INSERT INTO file_folder_purchases(id,amount_trx,file_folder_tier,status,buyer_name,payment_method,payment_reference,amount_usdt,payment_quote) VALUES($1,20,'standard','pending_admin_confirmation','Synthetic USDT buyer','usdt',$2,6,$3::jsonb)",[id(18),'d'.repeat(64),JSON.stringify(quote)])
  assert.equal((await decide(18,'approved',false)).status,403)
  assert.equal((await decide(18,'approved')).status,409)
  assert.deepEqual((await db.query('SELECT status,file_number,payment_verified_at FROM file_folder_purchases WHERE id=$1',[id(18)])).rows[0],{status:'pending_admin_confirmation',file_number:null,payment_verified_at:null})
  allowChain=true
  assert.equal((await decide(18,'approved')).status,200)
  const verified=(await db.query('SELECT status,file_number,payment_verified_at FROM file_folder_purchases WHERE id=$1',[id(18)])).rows[0]
  assert.equal(verified.status,'confirmed');assert.ok(verified.file_number);assert.ok(verified.payment_verified_at)
  await make(19,seller,seller)
  const previousFlag=process.env.WEAVE_FILE_FOLDER_USDT_ENABLED
  process.env.WEAVE_FILE_FOLDER_USDT_ENABLED='true'
  try {
    assert.equal((await decide(19,'approved')).status,409)
    assert.equal((await db.query('SELECT status FROM file_folder_purchases WHERE id=$1',[id(19)])).rows[0].status,'pending_admin_confirmation')
    allowNativeChain=true
    assert.equal((await decide(19,'approved')).status,200)
  }finally{if(previousFlag===undefined)delete process.env.WEAVE_FILE_FOLDER_USDT_ENABLED;else process.env.WEAVE_FILE_FOLDER_USDT_ENABLED=previousFlag}
  console.log('USDT decision path requires independent confirmation before File Number issuance; failed lookup leaves proof pending.')
  console.log('File Folder admin route: authenticated bound notifications, guest/no-proof exclusion, same decision replay, failure rollback and recovery passed')
 }finally{await db.end();if(owner)await owner.end()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
