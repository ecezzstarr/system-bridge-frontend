const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),{randomUUID}=require('node:crypto')
function load(path,deps={}){
 const module={exports:{}}
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>{if(!(id in deps))throw Error(id);return deps[id]}})
 return module.exports
}
const packagePath='/weave/lifestyles/sunshine/presence'
function assertPackageNavigation(){
 const agent=load('lib/agent-workplace-catalog.ts')
 const bridger=load('lib/bridger-workplace-catalog.ts')
 const admins=load('lib/admin-workplace-catalog.ts')
 const directory=load('lib/department-buildings.ts',{
  '@/lib/agent-workplace-catalog':agent,'@/lib/admin-workplace-catalog':admins,
  '@/lib/weave-action-search':{departmentRedirectTarget:()=>null,getWeaveSearchDirectory:role=>{
   const entries=role==='agent'?agent.AGENT_SPACES.flatMap(space=>space.stations.map(station=>({title:station.title,href:station.href,department:space.title,access:station.access}))):
    role==='bridger'?bridger.BRIDGER_WORKPLACE_SPACES.flatMap(space=>space.places.map(place=>({title:place.label,href:place.href,department:space.name,access:place.access}))):[]
   return entries
  }},
  '@/lib/weave-page-directory':{weavePageCopyForPath:()=>null},
  '@/lib/weave-native-blueprint':load('lib/weave-native-blueprint.ts')
 })
 for(const department of ['hope','stability']){
  const door=directory.departmentBuildings(department,[packagePath])
  assert.equal(door.length,1,'one canonical package doorway in '+department)
  assert.equal(door[0].href,packagePath)
  assert.equal(door[0].title,'Sunshine · Returning staff package')
  assert(!['lifestyle','approval'].includes(door[0].access),'no paid Lifestyle or appointment gate on entry')
  assert.equal(directory.departmentBuildings(department,[]).length,0,'unregistered pages are not invented')
 }
 assert.equal(directory.departmentBuildings('dream-lovely',[packagePath]).length,0,'no staff package in client department')
}

async function main(){
 assertPackageNavigation()
 assert(process.env.WEAVE_PGLITE_MODULE||process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,'Use isolated test PostgreSQL only')
 const embedded=Boolean(process.env.WEAVE_PGLITE_MODULE)
 const raw=embedded?new (require(process.env.WEAVE_PGLITE_MODULE).PGlite)():new (require('pg').Client)({connectionString:process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL})
 if(!embedded)await raw.connect()
 const db={query:(...args)=>raw.query(...args),exec:sql=>embedded?raw.exec(sql):raw.query(sql)}
 const namespace='sunshine_pkg_'+randomUUID().replaceAll('-',''),role='pkg_role_'+randomUUID().replaceAll('-','')
 try{
  await db.exec(`CREATE SCHEMA ${namespace}; CREATE ROLE ${role}; GRANT USAGE ON SCHEMA ${namespace} TO ${role}; SET search_path TO ${namespace},pg_catalog;`)
  await db.exec(` CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active bool,name text);
   CREATE TABLE wallets(id uuid PRIMARY KEY,user_id uuid,balance_trx numeric(30,8),is_primary bool,updated_at timestamptz);
   CREATE TABLE departmental_codes(id uuid PRIMARY KEY,used_by uuid,status text);
   CREATE TABLE ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,entry_type text,amount numeric(20,6),currency text,balance_before numeric(20,6),balance_after numeric(20,6),description text,metadata jsonb,created_at timestamptz DEFAULT now());
   CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,title text,content text,from_user_name text,link text);
   GRANT SELECT,UPDATE ON users,wallets TO ${role}; GRANT SELECT ON departmental_codes TO ${role};
   GRANT SELECT,INSERT ON ledger_entries,notifications TO ${role};`)
  await db.exec(fs.readFileSync('migrations/20261223_sunshine_entry_debt_packages.sql','utf8').replaceAll('TO weave_app','TO '+role))
  await db.exec(fs.readFileSync('migrations/20261231_sunshine_returning_staff_publication.sql','utf8').replaceAll('TO weave_app','TO '+role))
  assert.equal((await db.query('SELECT count(*)::int AS n FROM weave_sunshine_returning_staff_publication')).rows[0].n,0)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM notifications')).rows[0].n,0)
  const insertUser=async(role,loan)=>{
    const id=randomUUID(),code=randomUUID(),wallet=randomUUID()
    await db.query('INSERT INTO users VALUES($1,$2,true,$3)',[id,role,role+' fixture'])
    if(loan!==undefined){
     await db.query('INSERT INTO wallets VALUES($1,$2,$3,true,now())',[wallet,id,-loan])
     await db.query("INSERT INTO departmental_codes VALUES($1,$2,'USED')",[code,id])
     if(loan>0)await db.query("INSERT INTO ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after,metadata) VALUES($1,'debit',$2,'TRX',0,-$2::numeric,$3::jsonb)",[id,loan,JSON.stringify({source:'registration_entry_loan',used_code_id:code})])
    }
    return {id,role}
  }
  const admin=await insertUser('admin'),worker=await insertUser('agent',9),other=await insertUser('bridger',6),client=await insertUser('client',2),newStaff=await insertUser('agent',0)
  const legacy=await insertUser('bridger',3), inactive=await insertUser('agent',2)
  await db.query('UPDATE users SET is_active=false WHERE id=$1',[inactive.id])
  // A pre-existing request must be reviewable and claimable even before publication.
  const legacyLedger=(await db.query('SELECT id FROM ledger_entries WHERE user_id=$1',[legacy.id])).rows[0].id
  const legacyPkg=(await db.query(`INSERT INTO weave_sunshine_entry_debt_packages(user_id,original_ledger_id,reason,evidence_reference,requested_amount)
    VALUES($1,$2,'Returning from an earlier request','legacy prior staff proof',3) RETURNING id`,[legacy.id,legacyLedger])).rows[0].id
  await db.exec('SET ROLE '+role)
  const conn={query:(...args)=>db.query(...args),release:()=>{}}
  const route=load('app/api/sunshine/entry-debt/route.ts',{'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},'@/lib/auth-api':{getAuthUser:async r=>r.actor},'@/lib/db':{getPool:()=>({...conn,connect:async()=>conn})},'@/lib/sunshine-entry-debt':load('lib/sunshine-entry-debt.ts')})
  const nativeEcho=load('lib/echo-sunshine-entry.ts',{'./sunshine-entry-debt':load('lib/sunshine-entry-debt.ts')})
  const pool={...conn,connect:async()=>conn}
  const inspect=actor=>nativeEcho.readEchoSunshineEntry(pool,actor.id,actor.role)
  assert(nativeEcho.echoSunshineEntryIntent('Check my Sunshine package'))
  assert(nativeEcho.echoSunshineEntryIntent('How do I claim my Sunshine package?'))
  assert(!nativeEcho.echoSunshineEntryIntent('Claim my package'))
  assert(!nativeEcho.echoSunshineEntryIntent('Claim my Sunshine package and pay someone'))
  assert(!nativeEcho.echoSunshineEntryIntent('Write a story about my Sunshine package'))
  assert.equal(await inspect(client),null)
  assert.match(await inspect(worker),/has not yet published availability/)
  // Invoke the actual Echo route; no quota reservation, no provider calls, no proof disclosure.
  const source=fs.readFileSync('app/api/personal-flame/route.ts','utf8')
  const deps=Object.fromEntries([...source.matchAll(/from ['"]([^'"]+)['"]/g)].map(match=>[match[1],{}]))
  const echoWrites=[]
  Object.assign(deps,{
   'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},
   '@/lib/auth-api':{getAuthUser:async req=>req.actor},
   '@/lib/db':{getPool:()=>pool,sql:async(parts,...values)=>{
    const query=parts.join('?')
    if(query.includes('required(table_name,column_name)'))return [{ready:true}]
    if(query.includes('INSERT INTO weave_personal_flame_turns')){echoWrites.push({query,values});return []}
    if(query.includes('SELECT instruction,response'))return []
    throw Error('Unexpected Echo query: '+query)
   }},
   '@/lib/echo-sunshine-entry':nativeEcho,
   '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
   '@/lib/personal-flame':{PERSONAL_FLAME_MAX_MESSAGE:4000},
   '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
   '@/lib/flame-usage':{withFlameUsage:()=>{throw Error('Free Sunshine status cannot be metered')}},
   '@/lib/river-assistant':{chatWithRiver:()=>{throw Error('No external model')}},
  })
  const echo=load('app/api/personal-flame/route.ts',deps)
  const echoCall=(actor,message='Check my Sunshine package',previewOnly=false)=>echo.POST({actor,json:async()=>({message,previewOnly,allowExternal:true})})
  assert.equal((await echoCall(worker,undefined,true)).body.movement,null)
  assert.equal(echoWrites.length,0)
  assert.equal((await echoCall(client)).status,403)
  const initial=await echoCall(worker);assert.equal(initial.status,200);assert.match(initial.body.movement.summary,/has not yet published availability/)
  assert.equal(initial.body.movement.directions[0].href,nativeEcho.ECHO_SUNSHINE_PACKAGE_PATH)
  assert.equal(echoWrites.length,1)
  const call=(actor,body)=>route.POST({actor,json:async()=>body})
  const get=actor=>route.GET({actor})
  const request={action:'request',reason:'Returning to the company after migration',evidenceReference:'old account record 123'}
  assert.equal((await call(null,request)).status,401)
  assert.equal((await call(client,request)).status,403)
  assert.equal((await get(null)).status,401)
  assert.equal((await get(client)).status,403)
  assert.equal((await get(admin)).body.published,false)
  assert.equal((await get(worker)).body.published,false)
  assert.equal((await call(worker,request)).status,409)
  assert.equal((await call(worker,{action:'publish',confirmPublication:true})).status,403)
  assert.equal((await call(client,{action:'publish',confirmPublication:true})).status,403)
  assert.equal((await call(admin,{action:'publish'})).status,422)
  assert.equal((await call({...inactive,role:'admin'},{action:'publish',confirmPublication:true})).status,403)
  assert.equal((await get(admin)).body.packages[0].state,'requested')
  assert.equal((await call(admin,{action:'issue',id:legacyPkg,note:'Verified earlier staff record',confirmVerifiedReturningStaff:true})).status,200)
  assert.equal((await call(legacy,{action:'claim',id:legacyPkg,confirmClaim:true})).status,200)
  assert.equal((await get(legacy)).body.packages[0].state,'claimed')
  assert.equal((await call(admin,{action:'publish',confirmPublication:true})).status,201)
  assert.equal((await call(admin,{action:'publish',confirmPublication:true})).body.alreadyRecorded,true)
  assert.equal((await get(admin)).body.published,true)
  assert.equal((await get(worker)).body.published,true)
  const notices=await db.query("SELECT user_id,link,content FROM notifications WHERE title LIKE 'Sunshine%Returning staff package available'")
  assert.equal(notices.rows.length,4,'one announcement per active Agent/Bridger; clients, inactive accounts and admin excluded')
  assert(notices.rows.every(n=>n.link===nativeEcho.ECHO_SUNSHINE_PACKAGE_PATH))
  assert(notices.rows.every(n=>!n.content.includes(request.evidenceReference)&&!n.content.includes('TRX')&&n.content.includes('verify and issue it individually')))
  assert.equal((await get(worker)).body.packages.length,0,'publication creates no individual package')
  assert.equal((await db.query('SELECT balance_trx::text FROM wallets WHERE user_id=$1',[worker.id])).rows[0].balance_trx,'-9.00000000')
  assert.equal((await db.query('SELECT user_id FROM bridger_agentic_purchases WHERE user_id=$1',[worker.id])).rows.length,0)
  assert.match(await inspect(worker),/Open the package desk/)
  assert.equal((await call(newStaff,request)).status,409)
  assert.equal((await get(newStaff)).body.loanReview,'unverified')
  assert.equal((await get(newStaff)).body.canRequest,false)
  // Reproduce legacy Bridger history with a verified opening loan and an unrelated
  // incomplete deposit. A returning request must reach A Time, but the finance
  // authority cannot issue or claim until the complete loan is reconciled.
  await db.exec('RESET ROLE')
  const pending=await insertUser('bridger',12)
  // Pin the later synthetic movement after the opening loan. Embedded PostgreSQL can give both statements the same millisecond.
  await db.query("INSERT INTO ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after,metadata,created_at) SELECT $1,'deposit',1,'Flame Coin',NULL,NULL,'{}'::jsonb,MAX(created_at)+INTERVAL '1 millisecond' FROM ledger_entries WHERE user_id=$1",[pending.id])
  await db.exec('SET ROLE '+role)
  const pre=await get(pending)
  assert.equal(pre.status,200);assert.equal(pre.body.loanReview,'needs_reconciliation')
  assert.equal(pre.body.debt,null);assert.equal(pre.body.canRequest,true)
  assert.match(await inspect(pending),/submit prior staff proof now/i)
  const pendingRequest=await call(pending,request)
  assert.equal(pendingRequest.status,201);assert.equal(pendingRequest.body.needsReconciliation,true)
  const pendingPkg=(await get(pending)).body.packages[0]
  assert.equal(pendingPkg.state,'requested');assert.equal(pendingPkg.requested_amount,'12.000000')
  assert.equal(pendingPkg.approved_amount,null)
  assert.equal((await call(pending,request)).body.alreadyRecorded,true)
  assert.match(await inspect(pending),/awaiting Administrations verification/)
  assert.equal((await call(admin,{action:'issue',id:pendingPkg.id,note:'Verified identity but not records',confirmVerifiedReturningStaff:true})).status,409)
  assert.equal((await call(pending,{action:'claim',id:pendingPkg.id,confirmClaim:true})).status,409)
  assert.equal((await get(pending)).body.packages[0].state,'requested')
  assert.equal((await db.query('SELECT balance_trx::text AS balance FROM wallets WHERE user_id=$1',[pending.id])).rows[0].balance,'-12.00000000')
  assert.equal((await db.query('SELECT user_id FROM bridger_agentic_purchases WHERE user_id=$1',[pending.id])).rows.length,0)
  assert.equal((await db.query("SELECT count(*)::int AS n FROM ledger_entries WHERE user_id=$1 AND metadata->>'source'='sunshine_entry_debt_relief'",[pending.id])).rows[0].n,0)
  assert.equal((await get(worker)).body.packages.length,0,'pending proof is owner-scoped')
  assert.equal((await call(worker,{...request,evidenceReference:''})).status,422)
  const created=await call(worker,request);assert.equal(created.status,201,JSON.stringify(created))
  assert.equal((await call(worker,request)).body.alreadyRecorded,true)
  const workerRecord=(await get(worker)).body.packages[0];const id=workerRecord.id
  assert.equal((await get(other)).body.packages.length,0)
  assert.match((await echoCall(worker)).body.movement.summary,/awaiting Administrations/)
  assert.match((await echoCall(other)).body.movement.summary,/No returning-staff package request/)
  assert(!JSON.stringify(echoWrites).includes(request.evidenceReference))
  assert.equal((await get(admin)).body.packages.find(p=>p.id===id).requested_amount,'9.000000')
  assert.equal((await call(worker,{action:'claim',id,confirmClaim:true})).status,409)
  const issue={action:'issue',id,note:'Verified prior staff record 123',confirmVerifiedReturningStaff:true}
  assert.equal((await call(other,issue)).status,403)
  assert.equal((await call(admin,{...issue,confirmVerifiedReturningStaff:false})).status,422)
  assert.equal((await call(admin,issue)).status,200)
  assert.match((await echoCall(worker,'Claim my Sunshine package')).body.movement.summary,/Nothing has been claimed/)
  assert.equal((await get(worker)).body.packages[0].state,'issued')
  assert.equal((await call(other,{action:'claim',id,confirmClaim:true})).status,404)
  // Verified earnings reduced the debt after issuance. No positive balance or refund.
  await db.query('UPDATE wallets SET balance_trx=-4 WHERE user_id=$1',[worker.id])
  await db.query("INSERT INTO ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after) VALUES($1,'earning',5,'TRX',-9,-4)",[worker.id])
  const claim=await call(worker,{action:'claim',id,confirmClaim:true})
  assert.equal(claim.status,200,JSON.stringify(claim))
  assert.equal((await call(worker,{action:'claim',id,confirmClaim:true})).body.alreadyRecorded,true)
  assert.equal((await db.query('SELECT balance_trx::text FROM wallets WHERE user_id=$1',[worker.id])).rows[0].balance_trx,'0.00000000')
  assert.match((await echoCall(worker)).body.movement.summary,/has been claimed/)
  const row=(await db.query('SELECT paid_flame_coin::text,acquisition_source,sunshine_package_id FROM bridger_agentic_purchases WHERE user_id=$1',[worker.id])).rows[0]
  assert.equal(row.paid_flame_coin,'0.000000');assert.equal(row.acquisition_source,'sunshine_returning_staff');assert.equal(row.sunshine_package_id,id)
  assert.equal((await get(worker)).body.packages[0].claimed_amount,'4.000000')
  assert.equal((await db.query("SELECT count(*)::int AS n FROM ledger_entries WHERE user_id=$1 AND metadata->>'source'='sunshine_entry_debt_relief'",[worker.id])).rows[0].n,1)
  const purchase=load('lib/agentic-bridger-purchase.ts',{'@/lib/db':{getPool:()=>({...conn,connect:async()=>conn})},'@/lib/weave-receipts':{issueWeaveReceipt:async()=>{throw Error('No paid receipt for sponsored access')}},'@/lib/world/constants':{WORLD_RULES:{AGENTIC_BRIDGER_ONE_TIME_FLAME_COIN:11}}})
  const access=load('lib/weave-lifestyle.ts',{'@/lib/db':{getPool:()=>({...conn,connect:async()=>conn})},'@/lib/agentic-bridger-purchase':purchase,'@/lib/client-monthly-subscription':{},'@/lib/weave-lifestyle-catalog':{}})
  assert.equal((await access.getLifestyleAccess(worker.id)).active,true)
  assert.equal((await purchase.purchaseAgenticBridger(worker.id)).alreadyOwned,true)
  assert.equal((await db.query('SELECT balance_trx::text FROM wallets WHERE user_id=$1',[worker.id])).rows[0].balance_trx,'0.00000000')
  const requested=await call(other,request);assert.equal(requested.status,201)
  const otherId=(await get(other)).body.packages[0].id
  assert.equal((await call(admin,{action:'issue',id:otherId,note:'Verified prior account and receipt',confirmVerifiedReturningStaff:true})).status,200)
  // A different, unverified debit cannot be cancelled through the package.
  await db.query('UPDATE wallets SET balance_trx=-7 WHERE user_id=$1',[other.id])
  assert.equal((await call(other,{action:'claim',id:otherId,confirmClaim:true})).status,409)
  assert.equal((await get(other)).body.packages[0].state,'issued')
  assert.equal((await db.query('SELECT user_id FROM bridger_agentic_purchases WHERE user_id=$1',[other.id])).rows.length,0)
  // Revert the purely synthetic unreconciled balance; a newly issued Bridger
  // with the original verified loan can now explicitly claim, like an Agent.
  await db.query('UPDATE wallets SET balance_trx=-6 WHERE user_id=$1',[other.id])
  assert.equal((await call(other,{action:'claim',id:otherId,confirmClaim:true})).status,200)
  assert.equal((await call(other,{action:'claim',id:otherId,confirmClaim:true})).body.alreadyRecorded,true)
  assert.equal((await db.query('SELECT balance_trx::text FROM wallets WHERE user_id=$1',[other.id])).rows[0].balance_trx,'0.00000000')
  assert.equal((await access.getLifestyleAccess(other.id)).active,true)
  assert.equal((await purchase.purchaseAgenticBridger(other.id)).alreadyOwned,true)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM ledger_entries WHERE user_id=$1 AND metadata->>\'source\'=\'sunshine_entry_debt_relief\'',[other.id])).rows[0].n,1)
  console.log('PASS: restricted role; explicit, idempotent Administration publication with no automatic financial entitlement; existing claims preserved; verified request/issue/claim; owner authorization; partial prior repayment; no spendable bonus; permanent attainment; replay safety.')
 }finally{await db.exec(`ROLLBACK; RESET ROLE; SET search_path TO public; DROP SCHEMA IF EXISTS ${namespace} CASCADE; DROP ROLE IF EXISTS ${role};`).catch(()=>{});if(embedded)await raw.close();else await raw.end()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
