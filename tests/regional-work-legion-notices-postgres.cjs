const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const {NextRequest,NextResponse}=require('next/server')
const {Pool}=require('pg')
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
  throw Error('Use isolated PostgreSQL fixtures.')
function load(path,mocks={}){
  const m={exports:{}}
  const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  new Function('module','exports','require',js)(m,m.exports,id=>mocks[id]??require(id))
  return m.exports
}
const id=n=>'aa18a100-0010-4000-8000-'+String(n).padStart(12,'0')
const roles={regional:'agent',lead:'bridger',assistant:'agent',outsider:'agent',owner:'client',otherClient:'client',applicant:'bridger',invitee:'agent',locked:'agent',failedApplication:'agent',raceWorker:'bridger',blockedOwner:'client'}
const users=Object.fromEntries(Object.entries(roles).map(([name,role],i)=>[name,{id:id(i+1),role}]))
const enterprise=id(99),blockedEnterprise=id(98)
async function run(){
  let db,owner
  try{
    if(embedded){
      const {PGlite}=require(embedded)
      const pg=new PGlite()
      db={query:async(q,args)=>{const res=await pg.query(q,args);return {...res,rowCount:res.rows.length||res.affectedRows||0}},
        ddl:q=>pg.exec(q),end:()=>pg.close()}
      db.connect=async()=>({...db,release(){}})
    }else{
      owner=new Pool({connectionString:url,max:1})
      const target=new URL(url);target.pathname='/weave_regional_legion_notice_test'
      try{await owner.query('CREATE DATABASE weave_regional_legion_notice_test')}catch(e){if(e.code!=='42P04')throw e}
      db=new Pool({connectionString:target.toString(),max:5})
      db.ddl=q=>db.query(q)
    }
    await db.ddl(`
      DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean,name text,email text);
      CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),
        type text NOT NULL,title text NOT NULL,content text NOT NULL,from_user_name text,link text);
      CREATE TABLE manager_employment(user_id uuid PRIMARY KEY,status text);
      CREATE TABLE weave_distribution_assistants(user_id uuid PRIMARY KEY,manager_user_id uuid,status text);
      CREATE TABLE weave_regional_manager_appointments(user_id uuid PRIMARY KEY,status text);
      CREATE TABLE weave_regional_daily_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),regional_manager_user_id uuid,
        assigned_user_id uuid,title text,instructions text,status text DEFAULT 'assigned',evidence_note text,manager_note text,
        completed_at timestamptz,updated_at timestamptz DEFAULT NOW());
      CREATE TABLE weave_regional_daily_task_history(event_order int GENERATED ALWAYS AS IDENTITY,task_id uuid,actor_user_id uuid,from_status text,to_status text,note text);
      CREATE TABLE enterprise_applications(id uuid PRIMARY KEY,client_id uuid,status text,file_number text,enterprise_name text);
      CREATE TABLE client_built_systems(client_id uuid,file_number text,system_type text,status text);
      CREATE TABLE enterprise_legions(id uuid PRIMARY KEY,source_user_id uuid,client_id uuid,active boolean,employment_status text);
      CREATE TABLE bridger_agentic_purchases(user_id uuid PRIMARY KEY);
      CREATE TABLE legion_lifestyle_applications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),applicant_user_id uuid,applicant_role text,
        client_id uuid,enterprise_application_id uuid,file_number text,direction text,status text,note text,function_title text,profit_participation text);
    `)
    for(const [name,u] of Object.entries(users))await db.query('INSERT INTO users VALUES($1,$2,$3,$4,$5)',[u.id,u.role,name!=='blockedOwner','PRIVATE '+name,name+'@example.test'])
    await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'active')",[users.regional.id])
    const sql=async(parts,...args)=>(await db.query(parts.map((part,i)=>i?'$'+i+part:part).join(''),args)).rows
    const shared={
      'next/server':{NextResponse},
      '@/lib/db':{getPool:()=>db,sql},
      '@/lib/auth-api':{getAuthUser:request=>users[request.headers.get('x-synthetic-person')]??null},
      '@/lib/legion-employment':{getActiveLegionEmployment:async()=>({active:false}),ensureLegionEmploymentSchema:async()=>{},activateLegionEmployment:async()=>{throw Error('Recruitment must not activate employment')}},
    }
    const lead={manager_id:users.regional.id,user_id:users.lead.id,role:'bridger',position:'Distribution Manager',level:'direct'}
    const assistant={manager_id:users.regional.id,user_id:users.assistant.id,role:'agent',position:'Assistant Distribution Manager',level:'assistant'}
    const regional=load('app/api/regional-manager/workspace/route.ts',{
      ...shared,
      '@/lib/regional-standard-kit':{},
      '@/lib/regional-manager-operations':{ensureRegionalOperationsSchema:async()=>{},regionalTeam:async(manager,member)=>
        manager===users.regional.id?[lead,assistant]:[lead,assistant].filter(row=>row.user_id===member)},
      '@/lib/regional-first-work':load('lib/regional-first-work.ts'),
      '@/lib/company-support':{},
    })
    async function post(api,name,data){
      const response=await api.POST(new NextRequest('https://fixture.invalid/api',{method:'POST',headers:{Authorization:'Bearer '+name,'x-synthetic-person':name,'content-type':'application/json'},body:JSON.stringify(data)}))
      return {status:response.status,data:await response.json()}
    }
    const assign={action:'assign',memberId:users.lead.id,title:'Review stock priority',instructions:'Inspect existing synthetic stock records and record a useful action.'}
    assert.equal((await post(regional,'assistant',assign)).status,403)
    assert.equal((await post(regional,'regional',{...assign,memberId:users.assistant.id})).status,422)
    const opened=await post(regional,'regional',assign)
    assert.equal(opened.status,200)
    const taskId=opened.data.taskId
    const progress=(actor,status,note='Synthetic progress evidence and reviewed outcome')=>post(regional,actor,{action:'task_progress',taskId,status,note})
    assert.equal((await progress('otherClient','submitted')).status,403)
    assert.equal((await progress('assistant','in_progress')).status,403)
    assert.equal((await progress('lead','in_progress')).status,200)
    assert.equal((await progress('lead','submitted','Short note')).status,403)
    assert.equal((await progress('lead','submitted')).status,200)
    assert.equal((await progress('lead','completed')).status,403)
    assert.equal((await progress('regional','returned')).status,200)
    assert.equal((await progress('regional','returned')).status,403)
    assert.equal((await progress('lead','in_progress')).status,200)
    assert.equal((await progress('lead','submitted')).status,200)
    assert.equal((await progress('regional','completed')).status,200)
    assert.equal((await progress('regional','completed')).status,403)
    assert.deepEqual((await db.query('SELECT to_status FROM weave_regional_daily_task_history ORDER BY event_order')).rows.map(r=>r.to_status),
      ['assigned','in_progress','submitted','returned','in_progress','submitted','completed'])
    const work=(await db.query("SELECT title,user_id,link FROM notifications WHERE type='regional_work'")).rows
    assert.equal(work.length,7)
    for(const event of work){
      const recipient=/in progress|submitted/.test(event.title)?users.regional:users.lead
      assert.equal(event.user_id,recipient.id)
      assert.equal(event.link,'/weave/lifestyles/regional-manager/workspace?assignment='+taskId)
    }
    await db.query("INSERT INTO manager_employment VALUES($1,'probation')",[users.lead.id])
    await db.query("INSERT INTO weave_distribution_assistants VALUES($1,$2,'approved')",[users.assistant.id,users.lead.id])
    const taskService=load('lib/distribution-team-tasks.ts',{
      ...shared,
      '@/lib/db':{...shared['@/lib/db'],getPool:()=>({connect:()=>db.connect(),query:(q,args)=>args?db.query(q,args):db.ddl(q)})},
      '@/lib/weave-lifestyle':{getLifestyleAccess:async()=>({active:true})},
      '@/lib/distribution-team-updates':{ensureDistributionTeamUpdateSchema:async()=>{},resolveDistributionTeamMember:async person=>
        person===users.lead.id?{manager_id:users.lead.id,member_position:'manager'}:
        person===users.assistant.id?{manager_id:users.lead.id,member_position:'assistant'}:null},
    })
    const distribution=load('app/api/manager/team/tasks/route.ts',{...shared,'@/lib/distribution-team-tasks':taskService})
    const delegate={action:'assign',assigneeId:users.assistant.id,title:'Confirm distribution counts',instructions:'Record how many synthetic orders were examined.'}
    assert.equal((await post(distribution,'regional',delegate)).status,403)
    assert.equal((await post(distribution,'lead',{...delegate,assigneeId:users.outsider.id})).status,403)
    const assigned=await post(distribution,'lead',delegate)
    assert.equal(assigned.status,200)
    const move=(person,status)=>post(distribution,person,{action:'update',taskId:assigned.data.result.id,status,note:'Synthetic distribution handoff report'})
    assert.equal((await move('assistant','in_progress')).status,200)
    assert.equal((await move('assistant','submitted')).status,200)
    assert.equal((await move('assistant','completed')).status,403)
    assert.equal((await move('lead','in_progress')).status,200)
    assert.equal((await move('assistant','submitted')).status,200)
    assert.equal((await move('lead','completed')).status,200)
    assert.equal((await move('lead','completed')).status,403)
    const noticesByRole=(await db.query("SELECT user_id,COUNT(*)::int AS total FROM notifications WHERE type IN ('distribution_team_task','distribution_task_progress') GROUP BY user_id ORDER BY user_id")).rows
    assert.deepEqual(noticesByRole,[{user_id:users.lead.id,total:3},{user_id:users.assistant.id,total:3}])
    await db.query("INSERT INTO enterprise_applications VALUES($1,$2,'approved','PRIVATE FOLDER','PRIVATE Enterprise'),($3,$4,'approved','PRIVATE CLOSED','PRIVATE Closed')",
      [enterprise,users.owner.id,blockedEnterprise,users.blockedOwner.id])
    await db.query("INSERT INTO client_built_systems VALUES($1,'PRIVATE FOLDER','legion_quarters','active'),($2,'PRIVATE CLOSED','legion_quarters','active')",[users.owner.id,users.blockedOwner.id])
    await db.query("INSERT INTO bridger_agentic_purchases VALUES($1),($2),($3),($4)",[users.applicant.id,users.invitee.id,users.failedApplication.id,users.raceWorker.id])
    const activity=[]
    const declared={
      ...shared,
      '@/lib/legion-recruitment-notices':load('lib/legion-recruitment-notices.ts',{'@/lib/db':shared['@/lib/db']}),
      '@/lib/client-vault':{resolveClientToken:async name=>users[name]?.role==='client'?users[name].id:null},
      '@/lib/enterprise-dream':{ensureEnterpriseDreamSchema:async()=>{}},
      '@/lib/agentic-bridger-purchase':{ensureAgenticBridgerPurchaseTable:async()=>{}},
      '@/lib/client-monthly-subscription':{getClientMonthlyStanding:async()=>({active:true})},
      '@/lib/client-growth-world':{getInstalledCapabilityTotals:async()=>({})},
      '@/lib/weave-lifestyle':{getLifestyleAccess:async applicant=>({active:applicant!==users.locked.id})},
      '@/lib/system-events':{recordSystemEvent:async event=>activity.push(event.eventType)},
      '@/lib/deposit-notifications':{notifyUser:async()=>{throw Error('Applicant and invite notices must use the transaction')}},
    }
    const worker=load('app/api/weave/lifestyles/legion/route.ts',declared)
    const client=load('app/api/client/enterprise/legion-market/route.ts',declared)
    const apply={action:'apply',enterpriseApplicationId:enterprise,clientId:users.otherClient.id,note:'PRIVATE applicant note'}
    const invite={action:'invite',userId:users.invitee.id,functionTitle:'PRIVATE role',profitParticipation:'PRIVATE earnings agreement'}
    assert.equal((await post(worker,'otherClient',apply)).status,403)
    assert.equal((await post(worker,'locked',apply)).status,403)
    assert.equal((await post(worker,'applicant',{...apply,enterpriseApplicationId:blockedEnterprise})).status,404)
    assert.equal((await post(client,'regional',invite)).status,401)
    assert.equal((await post(client,'otherClient',invite)).status,409)
    assert.equal((await post(client,'owner',{...invite,userId:users.locked.id})).status,404)
    assert.equal((await post(client,'owner',{...invite,profitParticipation:'x'})).status,400)
    const sent=await post(worker,'applicant',apply)
    assert.equal(sent.status,201)
    assert.equal((await post(worker,'applicant',apply)).data.alreadyPending,true)
    assert.equal((await post(client,'owner',{...invite,userId:users.applicant.id})).data.alreadyPending,true)
    assert.equal((await post(client,'owner',invite)).status,201)
    assert.equal((await post(client,'owner',invite)).data.alreadyPending,true)
    assert.equal((await post(worker,'invitee',apply)).data.alreadyPending,true)
    await db.query("UPDATE legion_lifestyle_applications SET status='offered' WHERE applicant_user_id=$1",[users.applicant.id])
    assert.equal((await post(worker,'applicant',apply)).data.alreadyPending,true)
    assert.equal((await post(client,'owner',{...invite,userId:users.applicant.id})).data.alreadyPending,true)
    const notices=(await db.query("SELECT user_id,link,title,content FROM notifications WHERE type LIKE 'legion_%' ORDER BY title")).rows
    assert.equal(notices.length,2)
    assert.equal(notices[0].user_id,users.owner.id)
    assert.equal(notices[1].user_id,users.invitee.id)
    assert.equal(notices[0].link,'/client/enterprise/legions')
    assert.equal(notices[1].link,'/weave/lifestyles/legion')
    assert(!JSON.stringify(notices).match(/PRIVATE|example.test|earnings agreement|SYNTHETIC/))
    assert.deepEqual(activity,['legion_application_submitted','legion_invitation_created'])
    assert.equal((await db.query('SELECT * FROM enterprise_legions')).rows.length,0)
    assert((await db.query('SELECT status FROM legion_lifestyle_applications')).rows.every(row=>['pending','offered'].includes(row.status)))
    if(!embedded){
      // Multiple backend connections exercise the same-pair lock on PostgreSQL.
      const statuses=await Promise.all([post(worker,'raceWorker',apply),post(client,'owner',{...invite,userId:users.raceWorker.id})])
      assert.deepEqual(statuses.map(result=>result.status).sort(),[200,201])
      assert.equal((await db.query('SELECT * FROM legion_lifestyle_applications WHERE applicant_user_id=$1',[users.raceWorker.id])).rows.length,1)
      assert.equal((await db.query("SELECT * FROM notifications WHERE type IN ('legion_application_submitted','legion_invitation_created')")).rows.length,3)
    }
    await db.ddl("ALTER TABLE notifications ADD CONSTRAINT synthetic_failure CHECK(type<>'legion_application_submitted') NOT VALID")
    assert.equal((await post(worker,'failedApplication',apply)).status,503)
    assert.equal((await db.query('SELECT * FROM legion_lifestyle_applications WHERE applicant_user_id=$1',[users.failedApplication.id])).rows.length,0)
    console.log('PASS: actual sustained Regional lead review and returned-work lifecycle, reciprocal Legion job authorization, routing, deduplication, privacy and atomic rollback')
  }finally{if(db)await db.end();if(owner)await owner.end()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
