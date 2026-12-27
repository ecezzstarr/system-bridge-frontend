const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),{randomUUID}=require('node:crypto')
function load(file,deps){const m={exports:{}};const text=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;new Function('module','exports','require',text)(m,m.exports,n=>{if(!Object.hasOwn(deps,n))throw Error('Unexpected dependency '+n);return deps[n]});return m.exports}
const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
async function run(){
 let db,dispose,admin
 if(embedded){db=new(require(embedded).PGlite)();dispose=()=>db.close()}
 else{
  if(!uri||new URL(uri).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(uri).hostname))throw Error('Disposable loopback test database or embedded PG required')
  const {Pool}=require('pg');admin=new Pool({connectionString:uri,max:1});const name='weave_folder_open_'+randomUUID().replaceAll('-','')
  await admin.query('CREATE DATABASE '+name);const target=new URL(uri);target.pathname='/'+name
  const pool=new Pool({connectionString:target.toString(),max:1});const c=await pool.connect()
  db={query:(...a)=>c.query(...a),exec:q=>c.query(q)};dispose=async()=>{c.release();await pool.end();await admin.query('DROP DATABASE '+name);await admin.end()}
 }
 let roleCreated=false
 const owner=randomUUID(),other=randomUUID(),folder=randomUUID(),workshop=randomUUID(),withdrawal=randomUUID(),file='STD-FIXTURE-OWNER'
 const tierCases=[{tier:'standard',id:owner,file,amount:1000,token:'fixture-owner-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaa'},{tier:'pro',id:randomUUID(),file:'PRO-FIXTURE',amount:6500,activation:'payment_required'},{tier:'premium',id:randomUUID(),file:'PREMIUM-FIXTURE',amount:35800,activation:'payment_required'},{tier:'plus',id:randomUUID(),file:'PLUS-FIXTURE',amount:59602,activation:'payment_required'}]
 for(const p of tierCases)p.token??='fixture-'+p.tier+'-'+randomUUID()
 const sql=async(strings,...values)=>{const q=strings.reduce((s,v,i)=>s+(i?'$'+i:'')+v,'');return (await db.query(q,values)).rows}
 const next={NextResponse:Response}
 const mockFolder={getFileFolderDb:()=>sql,ensureClientFileFolderSchema:async()=>{},ensureCjDoradoFolder:async()=>{throw Error('Unrelated Client touched')},CJ_DORADO_FILE_NUMBER:'CJ-FIXTURE'}
 try{
  // These owner-managed tables reproduce the observed restricted schema.
  await db.exec(`CREATE ROLE weave_app NOLOGIN; CREATE SCHEMA weave_runtime AUTHORIZATION weave_app;
  CREATE TABLE public.users(id uuid primary key,name text,email text,whatsapp_number text,business_name text,file_number text,referred_by uuid,referred_by_bridger_id uuid,role text,is_active boolean,username text,departmental_code text);
  CREATE TABLE public.sessions(user_id uuid,token text,expires_at timestamptz);
  CREATE TABLE public.client_vaults(client_id uuid primary key,balance numeric,currency text,updated_at timestamptz default now());
  CREATE TABLE public.client_vault_ledger(id uuid);
  CREATE TABLE public.client_vault_withdrawals(id uuid primary key,client_id uuid,amount numeric,currency text,destination text,status text,requested_at timestamptz,reviewed_at timestamptz);
  CREATE TABLE public.client_sibling_funds_wallets(client_id uuid primary key,balance_flame_coin numeric,balance_trx numeric,balance_usdt numeric,updated_at timestamptz default now());
  CREATE TABLE public.client_sibling_funds_ledger(id uuid);
  CREATE TABLE public.wallets(id uuid primary key,user_id uuid,balance_trx numeric,balance_usdt numeric,is_primary boolean,is_eight_engine_controlled boolean,created_at timestamptz,updated_at timestamptz,private_key text);
  CREATE TABLE public.file_folder_global_releases(id uuid,version bigint,state text,config jsonb,published_at timestamptz);
  CREATE TABLE public.client_folder_upgrades(id uuid,client_id uuid,file_number text,tier text,status text,loan_principal_usdt numeric,loan_agreed_at timestamptz,loan_funded_at timestamptz,repayment_verified_usdt numeric,construction_note text);
  CREATE TABLE public.file_folder_purchases(client_id uuid,file_number text,status text,file_folder_tier text,amount_trx numeric,amount_usdt numeric,payment_method text,confirmed_at timestamptz,created_at timestamptz);
  CREATE TABLE weave_runtime.file_folder_purchases(LIKE public.file_folder_purchases INCLUDING ALL);
  ALTER TABLE weave_runtime.file_folder_purchases OWNER TO weave_app;
  CREATE TABLE weave_runtime.client_file_folders(id uuid primary key,client_id uuid,file_number text,status text,workshop_type text);
  CREATE TABLE weave_runtime.client_system_workshops(id uuid,client_id uuid,file_number text,workshop_type text,title text,description text);
  CREATE TABLE weave_runtime.client_workshop_agents(workshop_id uuid,agent_id uuid,active boolean);
  CREATE TABLE weave_runtime.bridge_ai_reports(id uuid,client_id uuid,summary text,insights text,recommended_actions text,source_message_count int,created_at timestamptz);
  GRANT USAGE ON SCHEMA public TO weave_app; GRANT SELECT ON public.users,public.sessions TO weave_app;
  GRANT SELECT(client_id,balance,currency),INSERT(client_id,balance,currency),UPDATE(currency,updated_at) ON public.client_vaults TO weave_app;
  GRANT SELECT(client_id,balance_flame_coin,balance_trx,balance_usdt,updated_at),INSERT(client_id,balance_flame_coin,balance_trx,balance_usdt),UPDATE(updated_at) ON public.client_sibling_funds_wallets TO weave_app;
  GRANT SELECT(user_id,balance_trx,balance_usdt,is_primary,created_at),INSERT(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled,created_at,updated_at) ON public.wallets TO weave_app;
  ALTER TABLE weave_runtime.client_file_folders OWNER TO weave_app;ALTER TABLE weave_runtime.client_system_workshops OWNER TO weave_app;ALTER TABLE weave_runtime.client_workshop_agents OWNER TO weave_app;ALTER TABLE weave_runtime.bridge_ai_reports OWNER TO weave_app;
  SET search_path=weave_runtime,public;`)
  roleCreated=true
  await db.query("INSERT INTO users(id,name,email,file_number,role,is_active,username) VALUES($1,'Owner','fixture@example.test',$3,'client',true,'fixture'),($2,'Other','other@example.test',$3,'client',true,'other')",[owner,other,file])
  await db.query("INSERT INTO sessions VALUES($1,'fixture-owner-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaa',now()+interval '1 hour'),($2,'fixture-other-token-bbbbbbbbbbbbbbbbbbbbbbbbbbbb',now()+interval '1 hour')",[owner,other])
  await db.query("INSERT INTO client_file_folders VALUES($1,$2,$3,'active','formation')",[folder,owner,file])
  await db.query("INSERT INTO client_system_workshops VALUES($1,$2,$3,'formation','Standard File Folder','Synthetic private workshop')",[workshop,owner,file])
  for(const fixture of tierCases){
   if(fixture.tier!=='standard'){
    await db.query("INSERT INTO users(id,name,email,file_number,role,is_active,username) VALUES($1,$2,'fixture@example.test',$3,'client',true,'fixture')",[fixture.id,fixture.tier,fixture.file])
    await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '1 hour')",[fixture.id,fixture.token])
    await db.query("INSERT INTO client_file_folders VALUES($1,$2,$3,'active','formation')",[randomUUID(),fixture.id,fixture.file])
    await db.query("INSERT INTO client_system_workshops VALUES($1,$2,$3,'formation','Private File Folder','Synthetic workshop')",[randomUUID(),fixture.id,fixture.file])
   }
   await db.query("INSERT INTO file_folder_purchases VALUES($1,$2,'confirmed',$3,$4,NULL,'trx',now(),now())",[fixture.id,fixture.file,fixture.tier,fixture.amount])
  }
  await db.query("INSERT INTO client_vaults VALUES($1,17,'Flame Coin',now())",[owner])
  await db.query("INSERT INTO client_sibling_funds_wallets VALUES($1,4,5,6,now())",[owner])
  await db.query("INSERT INTO wallets VALUES($1,$2,9,8,true,true,now(),now(),'fixture-secret-never-returned')",[randomUUID(),owner])
  await db.query("INSERT INTO client_vault_withdrawals VALUES($1,$2,2,'TRX','fixture destination','pending','2026-12-01T00:00:00Z',NULL)",[withdrawal,owner])
  await db.query("INSERT INTO file_folder_global_releases VALUES($1,7,'published',$2::jsonb,now())",[randomUUID(),JSON.stringify({headline:'Verified appearance'})])
  const vault=load('lib/client-vault.ts',{'@/lib/session-security':{isPredictableSessionToken:()=>false},'@/lib/pg-neon':{neon:()=>sql}})
  const ledger=load('lib/client-vault-ledger.ts',{'@/lib/client-file-folder':mockFolder,'@/lib/client-vault':vault})
  const money=load('lib/client-money-environment.ts',{'@/lib/client-vault':vault})
  const international=load('lib/client-international-payments.ts',{'@/lib/client-business-store':{getBusinessDb:()=>sql}})
  const global=load('lib/file-folder-world-release.ts',{'@/lib/db':{sql,getPool:()=>db},'@/lib/file-folder-pricing':{FILE_FOLDER_TIERS:['standard','pro','premium','plus']},'@/lib/file-folder-world-presets':{FILE_FOLDER_WORLD_APPEARANCES:{},validateFileFolderAppearance:v=>v}})
  const upgrade=load('lib/client-folder-upgrade.ts',{'@/lib/db':{sql},'@/lib/client-file-folder':mockFolder})
  const world={buildFunding:{initialFileFolderFlameCoin:100},builds:[],systems:[],items:[],blueprints:[],library:[]}
  const activation=async(id)=>{const record=tierCases.find(p=>p.id===id);return record?.activation?{status:record.activation}:null}
  const pricing=load('lib/file-folder-pricing.ts',{})
  const tier=load('lib/client-file-folder-tier.ts',{'@/lib/file-folder-pricing':pricing,'@/lib/client-folder-upgrade':upgrade,'@/lib/pro-file-folder-activation':{getProActivationState:activation}})
  const route=load('app/api/client/system-switch/route.ts',{'next/server':next,'@/lib/client-file-folder':mockFolder,'@/lib/client-vault':vault,
   '@/lib/client-system-workshop':{ensureClientWorkshopSchema:async()=>{},ensureCjDoradoWorkshop:async()=>{throw Error('Unrelated workshop')}},'@/lib/client-business-store':{ensureClientBusinessStore:async()=>null},
   '@/lib/client-vault-ledger':ledger,'@/lib/client-international-payments':international,'@/lib/enterprise-dream':{ensureEnterpriseDreamSchema:async()=>{},getEnterpriseDream:async()=>({application:null,legions:[]})},
   '@/lib/client-money-environment':money,'@/lib/client-file-folder-world':{getFileFolderWorldSnapshot:async()=>world},
   '@/lib/client-file-folder-tier':tier,
   '@/lib/pro-file-folder-activation':{getProActivationState:activation},'@/lib/file-folder-world-release':global})
  const request=t=>new Request('https://weavingsystem.online/api/client/system-switch',{headers:t?{authorization:'Bearer '+t}:{}})
  const token='fixture-owner-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaa'
  const oldEnv=process.env.NODE_ENV;process.env.NODE_ENV='production'
  try{
   await db.query('SET ROLE weave_app')
   const recovery=load('lib/recovery-cockpit.ts',{})
   assert.equal(await recovery.inspectFileFolderEntranceReadiness((q,v)=>db.query(q,v)),false,'unrehearsed schema is never green')
   const before=await route.GET(request(token));assert.equal(before.status,503);assert.match((await before.json()).error,/do not purchase another/i)
   await db.query('RESET ROLE')
   await db.exec(fs.readFileSync('db/migrations/20261227_standard_file_folder_entrance_owner.sql','utf8'))
   await db.query('SET ROLE weave_app')
   const unauth=await route.GET(request());assert.equal(unauth.status,401)
   const unauthorized=await route.GET(request('fixture-other-token-bbbbbbbbbbbbbbbbbbbbbbbbbbbb'));assert.equal(unauthorized.status,409)
   const result=await route.GET(request(token));const data=await result.json()
   assert.equal(result.status,200,JSON.stringify(data));assert.equal(data.verified,true);assert.equal(data.file_folder_tier,'standard')
   assert.equal(data.file_folder.file_number,file);assert.equal(data.workshop.type,'formation')
   assert.equal(data.file_folder_world_release.version,7);assert.equal(data.vault.balance,17);assert.equal(data.vault.main_wallet.flameCoin,9)
   assert.equal(new Date(data.vault.withdrawals[0].created_at).toISOString(),'2026-12-01T00:00:00.000Z')
   assert.equal(data.international_payments.client_id,owner);assert.equal(data.international_payments.enabled,false)
   assert.doesNotMatch(JSON.stringify(data),/fixture-secret-never-returned/)
   assert.equal((await db.query("SELECT has_column_privilege('public.wallets','private_key','SELECT') AS allowed")).rows[0].allowed,false)
   assert.equal((await db.query("SELECT has_column_privilege('public.wallets','balance_trx','UPDATE') AS allowed")).rows[0].allowed,false)
   assert.equal((await db.query("SELECT has_column_privilege('public.client_vault_withdrawals','amount','UPDATE') AS allowed")).rows[0].allowed,false)
   const repeat=await route.GET(request(token));assert.equal(repeat.status,200)
   const pro=tierCases.find(p=>p.tier==='pro')
   const gated=await route.GET(request(pro.token));assert.equal(gated.status,423)
   pro.activation='active'
   for(const fixture of tierCases.slice(1)){
    const result=await route.GET(request(fixture.token)),body=await result.json()
    assert.equal(result.status,200,JSON.stringify(body))
    assert.equal(body.file_folder_tier,fixture.tier)
    assert.equal(body.file_folder.file_number,fixture.file)
    assert.equal(body.premium_dj_enabled,['premium','plus'].includes(fixture.tier))
   }

   await db.query('RESET ROLE')
   assert.equal((await db.query("SELECT count(*)::int AS n FROM public.client_international_payment_profiles" )).rows[0].n,4)
   assert.equal((await db.query("SELECT created_at IS NULL AS historical_preserved FROM public.client_vault_withdrawals")).rows[0].historical_preserved,true)
   const stored=(await db.query("SELECT balance_trx::int AS trx FROM public.wallets WHERE user_id=$1",[owner])).rows[0];assert.equal(stored.trx,9)
   // Complete the synthetic catalog for the same production preflight. The
   // four migrated protected relations are never altered or granted here.
   const rules=recovery.RECOVERY_CATALOG.find(g=>g.id==='file-folder-entry').requires
   const protectedRelations=new Set(['client_vault_withdrawals','client_folder_upgrades','file_folder_global_releases','client_international_payment_profiles'])
   for(const relation of new Set(rules.map(r=>r.relation))){
    if(protectedRelations.has(relation))continue
    const rows=rules.filter(r=>r.relation===relation)
    const p=(await db.query("SELECT to_regclass($1)::text AS relation",[relation])).rows[0]
    if(!p.relation)await db.query('CREATE TABLE weave_runtime.'+relation+'('+[...new Set(rows.map(r=>r.column))].map(c=>c+' text').join(',')+')')
    const cols=(await db.query("SELECT attname FROM pg_attribute WHERE attrelid=to_regclass($1) AND attnum>0 AND NOT attisdropped",[relation])).rows.map(r=>r.attname)
    for(const column of new Set(rows.map(r=>r.column)))if(!cols.includes(column))await db.query('ALTER TABLE '+relation+' ADD COLUMN '+column+' text')
    for(const priv of new Set(rows.map(r=>r.privilege)))await db.query('GRANT '+priv+'('+rows.filter(r=>r.privilege===priv).map(r=>r.column).join(',')+') ON '+relation+' TO weave_app')
   }
   await db.query('SET ROLE weave_app')
   assert.equal(await recovery.inspectFileFolderEntranceReadiness((q,v)=>db.query(q,v)),true,'covered paid entrance is ready')
   const health=()=>load('app/api/health/ready/route.ts',{'next/server':next,'node:fs/promises':{access:async()=>{},stat:async()=>({isDirectory:()=>true})},'node:fs':{constants:{R_OK:4,W_OK:2}},'@/lib/db':{getPool:()=>({query:q=>typeof q==='string'?db.query(q):db.query(q.text,q.values)})},'@/lib/recovery-cockpit':recovery})
   const ready=await health().GET();assert.equal(ready.status,200);assert.equal((await ready.json()).checks.fileFolders,true)

   await db.query('RESET ROLE')
   await db.query('REVOKE SELECT(created_at) ON public.client_vault_withdrawals FROM weave_app')
   await db.query('SET ROLE weave_app')
   assert.equal(await recovery.inspectFileFolderEntranceReadiness((q,v)=>db.query(q,v)),false,'revoked column blocks next release readiness')
   const blocked=await health().GET();assert.equal(blocked.status,503);const blockedBody=await blocked.json();assert.equal(blockedBody.checks.database,true);assert.equal(blockedBody.checks.fileFolders,false)
   assert.doesNotMatch(JSON.stringify(blockedBody),/client_vault_withdrawals|fixture-secret/)

   await db.query('RESET ROLE')
   await db.query('GRANT SELECT(created_at) ON public.client_vault_withdrawals TO weave_app')
   await db.query('CREATE TABLE weave_runtime.client_folder_upgrades(LIKE public.client_folder_upgrades INCLUDING ALL)')
   await db.query('ALTER TABLE weave_runtime.client_folder_upgrades OWNER TO weave_app')
   await db.query('SET ROLE weave_app')
   assert.equal(await recovery.inspectFileFolderEntranceReadiness((q,v)=>db.query(q,v)),false,'shadow table never proves owner records are available')
   await db.query('RESET ROLE')
   console.log('PASS: reproduced opening failure, additive owner repair, all four verified tiers and Pro activation, exact private owner, real restricted-role ledger/profile/release reads, amount and historical date preservation, unauthorized denial and no wallet secret permission')
  }finally{process.env.NODE_ENV=oldEnv;await db.query('RESET ROLE').catch(()=>{})}
 }finally{
  if(roleCreated&&!embedded){await db.query('RESET ROLE').catch(()=>{});/* fixture DB disposal removes grants; role is shared and managed by test */ }
  await dispose()
  if(roleCreated&&!embedded){const {Pool}=require('pg');const p=new Pool({connectionString:uri,max:1});await p.query('DROP ROLE IF EXISTS weave_app').catch(()=>{});await p.end()}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
