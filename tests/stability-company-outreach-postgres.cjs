const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const pglite=process.env.WEAVE_DOOR_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
let db,admin,fixturePool
async function setup(){
 if(pglite){const {PGlite}=require(pglite);db=new PGlite();return}
 if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable WEAVE PostgreSQL required')
 const {Pool}=require('pg');admin=new Pool({connectionString:uri,max:1});await admin.query('CREATE DATABASE weave_stability_outreach_fixture')
 const target=new URL(uri);target.pathname='/weave_stability_outreach_fixture'
 fixturePool=new Pool({connectionString:target.toString(),max:1});const c=await fixturePool.connect()
 db={exec:sql=>c.query(sql),query:(...args)=>c.query(...args),close:async()=>{c.release();await fixturePool.end();await admin.end()}}
}
const load=(path,deps)=>{const m={exports:{}};const src=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;new Function('module','exports','require',src)(m,m.exports,n=>{if(!Object.hasOwn(deps,n))throw Error('unexpected dependency '+n);return deps[n]});return m.exports}
const actor=(n,role)=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),role})
const adminActor=actor(1,'admin'),agent=actor(2,'agent'),outsider=actor(3,'agent'),manager=actor(4,'bridger'),mandate=actor(5,'bridger'),forensic=actor(6,'bridger'),legion=actor(7,'agent')
async function main(){
 await setup()
 await db.exec(`
 CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean,name text);
 CREATE TABLE weave_regional_manager_appointments(user_id uuid,status text);
 CREATE TABLE weave_regional_manager_agents(regional_manager_user_id uuid,agent_user_id uuid,status text);
 CREATE TABLE enterprise_legions(source_user_id uuid,active boolean,employment_status text);
 CREATE TABLE bridger_agentic_purchases(user_id uuid);
 CREATE TABLE weave_guidance_staff_applications(user_id uuid,source_role text,status text,department text);
 CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_id uuid,from_user_name text,link text);
 `)
 await db.exec(fs.readFileSync('db/migrations/20261227_stability_company_outreach.sql','utf8'))
 for(const a of [adminActor,agent,outsider,manager,mandate,forensic,legion])await db.query('INSERT INTO users VALUES($1,$2,true,$2)',[a.id,a.role])
 await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'active')",[manager.id])
 for(const a of [agent,legion])await db.query("INSERT INTO weave_regional_manager_agents VALUES($1,$2,'active')",[manager.id,a.id])
 await db.query("INSERT INTO enterprise_legions VALUES($1,true,'active')",[legion.id])
 await db.query('INSERT INTO bridger_agentic_purchases VALUES($1),($2)',[mandate.id,forensic.id])
 await db.query("INSERT INTO weave_guidance_staff_applications VALUES($1,'bridger','approved','mandate'),($2,'bridger','approved','forensic')",[mandate.id,forensic.id])
 await db.exec(`CREATE ROLE weave_stability_outreach_fixture_app LOGIN; GRANT USAGE ON SCHEMA public TO weave_stability_outreach_fixture_app;
 GRANT SELECT ON users,weave_regional_manager_appointments,weave_regional_manager_agents,enterprise_legions,weave_guidance_staff_applications,bridger_agentic_purchases TO weave_stability_outreach_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON weave_stability_outreach_jobs TO weave_stability_outreach_fixture_app;
 GRANT SELECT,INSERT ON weave_stability_outreach_events,notifications TO weave_stability_outreach_fixture_app;
 SET ROLE weave_stability_outreach_fixture_app;`)
 const pool={query:(...args)=>db.query(...args),connect:async()=>({query:(...args)=>db.query(...args),release(){}})}
 const service=load('lib/stability-company-outreach.ts',{'@/lib/db':{getPool:()=>pool},'@/lib/reach-physical-jobs':load('lib/reach-physical-jobs.ts',{})})
 const run=(a,p,body)=>service.mutateStabilityOutreach(a,p,body),read=(a,p=[])=>service.readStabilityOutreach(a,p)
 const input={action:'create',companyName:'Synthetic hotel',serviceArea:'Fixture Town',publicAddress:'Artificial address only',assignment:'Introduce Weave to a willing manager and ask permission for Mandate followup.',rewardNgn:'6000.00',transportNgn:'500.00',managerId:manager.id}
 await assert.rejects(run(agent,[],input))
 const draft=await run(adminActor,[],{...input,draftKey:'a'.repeat(64)}),jobId=draft.id
 const replay=await run(adminActor,[],{...input,draftKey:'a'.repeat(64)});assert.equal(replay.id,jobId);assert.equal(replay.replayed,true)
 assert.equal(draft.status,'draft');assert.equal((await read(agent)).jobs.length,0)
 await assert.rejects(run(adminActor,[],{action:'fund',jobId,amountNgn:6500,fundingReference:'fixture-availability'}))
 await assert.rejects(run(forensic,['forensic'],{action:'fund',jobId,amountNgn:6000,fundingReference:'fixture-availability'}))
 await run(forensic,['forensic'],{action:'fund',jobId,amountNgn:6500,fundingReference:'fixture-availability'})
 assert.equal((await read(agent)).jobs[0].public_address,null);assert.equal((await read(agent)).jobs[0].can_claim,true);assert.equal((await read(forensic,['forensic'])).jobs[0].can_claim,false)
 assert.equal((await read(outsider)).jobs.length,0);assert.equal((await read(legion)).jobs.length,0)
 await assert.rejects(run(outsider,[],{action:'claim',jobId}));await assert.rejects(run(legion,[],{action:'claim',jobId}))
 await run(agent,[],{action:'claim',jobId});assert.equal((await read(agent)).jobs[0].public_address,'Artificial address only')
 await assert.rejects(run(agent,[],{action:'claim',jobId}))
 const proof={action:'submit',jobId,interactionSeconds:300,evidenceReference:'fixture-interaction',interactionSummary:'Synthetic manager agreed to discuss a site with Mandate.',followupAllowed:true}
 await assert.rejects(run(agent,[],{...proof,interactionSeconds:299}));await assert.rejects(run(agent,[],{...proof,followupAllowed:false}))
 await run(agent,[],proof)
 const verify={action:'verify',jobId,evidenceReference:proof.evidenceReference,reviewNote:'Independent synthetic conversation verified.',connectionConfirmed:true}
 await assert.rejects(run(agent,['mandate'],verify));await assert.rejects(run(mandate,['mandate'],{...verify,connectionConfirmed:false}))
 await run(mandate,['mandate'],{...verify,action:'return',reviewNote:'Synthetic evidence needs a correction.'})
 assert.equal((await read(agent)).jobs[0].status,'claimed');await run(agent,[],proof)
 await run(mandate,['mandate'],verify)
 const payout={action:'settle',jobId,amountNgn:6500,payoutReference:'fixture-completed-payment'}
 await db.exec("RESET ROLE; DELETE FROM bridger_agentic_purchases WHERE user_id='"+forensic.id+"'; SET ROLE weave_stability_outreach_fixture_app")
 await assert.rejects(run(forensic,['forensic'],payout))
 await db.exec("RESET ROLE; INSERT INTO bridger_agentic_purchases VALUES('"+forensic.id+"'); SET ROLE weave_stability_outreach_fixture_app")

 await assert.rejects(run(mandate,['forensic'],payout));await assert.rejects(run(forensic,['forensic'],{...payout,amountNgn:6000}));await assert.rejects(run(forensic,['forensic'],{...payout,payoutReference:'fixture-availability'}))
 await run(forensic,['forensic'],payout);await assert.rejects(run(forensic,['forensic'],payout))
 assert.equal((await read(agent)).jobs[0].status,'paid')
 const events=await db.query('SELECT action FROM weave_stability_outreach_events WHERE job_id=$1 ORDER BY created_at,id',[jobId]);assert.equal(events.rows.length,8)
 const alerts=await db.query("SELECT user_id,content FROM notifications WHERE type='stability_outreach'")
 assert.ok(alerts.rows.some(r=>r.user_id===agent.id));assert.ok(alerts.rows.some(r=>r.user_id===adminActor.id));assert.ok(alerts.rows.some(r=>r.user_id===mandate.id));assert.ok(alerts.rows.every(r=>!r.content.includes('Artificial')&&!r.content.includes('fixture-interaction')))
 assert.ok(alerts.rows.every(r=>r.user_id!==outsider.id&&r.user_id!==legion.id))
 console.log('Stability business visits: restricted schema, funded release, regional/Legion isolation, five-minute consented evidence, independent Mandate, exact verified payout, notifications, replay passed.')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(db)await db.close();else if(admin)await admin.end()})
