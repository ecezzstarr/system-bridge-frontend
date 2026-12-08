const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const source=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function load(path,mocks){const m={exports:{}};new Function('module','exports','require',source(path))(m,m.exports,k=>mocks[k]);return m.exports}
const [admin,manager,lead,other,excluded,assistant]=Array.from({length:6},(_,i)=>'11111111-1111-4111-8111-11111111111'+i)
async function run(){
 const original=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 const pglite=process.env.WEAVE_REGIONAL_TEAM_PGLITE_MODULE
 let owner,db
 if(pglite){
  const {PGlite}=require(pglite),memory=new PGlite()
  db={query:(q,v)=>memory.query(q,v),connect:async()=>({query:(q,v)=>memory.query(q,v),release(){}}),end:()=>memory.close()}
 }else{
  if(!original||new URL(original).pathname!=='/weave_switch_test')throw Error('Disposable /weave_switch_test required')
  const {Pool}=require('pg')
  owner=new Pool({connectionString:original,max:1})
  const url=new URL(original);url.pathname='/weave_regional_team_starter_test'
  await owner.query('CREATE DATABASE weave_regional_team_starter_test')
  db=new Pool({connectionString:url.toString(),max:2})
 }
 const sql=async(parts,...args)=>(await db.query(parts.map((p,i)=>i?'$'+i+p:p).join(''),args)).rows
 let role='admin',trusted=true
 const api=load('app/api/admin/regional-managers/route.ts',{
  'next/server':{NextResponse:Response},
  '@/lib/auth-api':{getAuthUser:async()=>({id:admin,role})},
  '@/lib/request-origin':{trustedMutationOrigin:()=>trusted},
  '@/lib/db':{sql,getPool:()=>db},
  '@/lib/regional-manager-commission':{ensureRegionalManagerCommissionSchema:async()=>{}},
  '@/lib/manager-employment':{ensureManagerEmploymentTable:async()=>{}},
  '@/lib/regional-manager-operations':{},
 })
 const setup={action:'assign_distribution_manager',userId:lead,regionalManagerId:manager,requireUnassigned:true}
 const send=body=>api.POST({json:async()=>body})
 const list=()=>api.GET({nextUrl:new URL('https://example.invalid/?view=team_setup')})
 try{
  for(const statement of (`CREATE TABLE users(id uuid PRIMARY KEY,name text,role text,is_active boolean);
    CREATE TABLE weave_regional_manager_appointments(user_id uuid PRIMARY KEY,source_role text,status text);
    CREATE TABLE manager_employment(user_id uuid PRIMARY KEY,status text);
    CREATE TABLE weave_regional_manager_distribution_managers(distribution_manager_user_id uuid PRIMARY KEY,regional_manager_user_id uuid,assigned_by uuid,status text,assigned_at timestamptz,updated_at timestamptz);
    CREATE TABLE weave_distribution_assistants(user_id uuid PRIMARY KEY,manager_user_id uuid,status text)`).split(';'))await db.query(statement)
  await db.query("INSERT INTO users VALUES($1,'Regional Manager','bridger',true),($2,'Lead','agent',true),($3,'Other regional manager','agent',true),($4,'Pending applicant','bridger',true),($5,'Assistant','agent',true)",[manager,lead,other,excluded,assistant])
  await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'bridger','active'),($2,'agent','active')",[manager,other])
  await db.query("INSERT INTO manager_employment VALUES($1,'probation'),($2,'pending_verification')",[lead,excluded])
  role='agent';assert.equal((await list()).status,403);assert.equal((await send(setup)).status,403)
  role='admin';trusted=false;assert.equal((await send(setup)).status,403)
  trusted=true
  const before=await (await list()).json()
  assert.deepEqual(before.leads,[{id:lead,name:'Lead',manager_id:null}])
  assert.deepEqual(before.assistants,[])
  assert.equal((await send({...setup,userId:manager})).status,422)
  assert.equal((await send({...setup,userId:excluded})).status,422)
  const first=await send(setup)
  assert.equal(first.status,200)
  assert.equal((await first.json()).assignment.regional_manager_user_id,manager)
  assert.equal((await (await send(setup)).json()).alreadyAssigned,true)
  assert.equal((await send({...setup,regionalManagerId:other})).status,409)
  let report=await (await list()).json()
  assert.equal(report.leads[0].manager_id,manager);assert.deepEqual(report.assistants,[])
  await db.query("INSERT INTO weave_distribution_assistants VALUES($1,$2,'approved')",[assistant,lead])
  report=await (await list()).json()
  assert.deepEqual(report.assistants,[{id:assistant,lead_id:lead,name:'Assistant'}])
  assert.equal((await db.query('SELECT status FROM manager_employment WHERE user_id=$1',[lead])).rows[0].status,'probation')
  console.log('PASS: two appointed people begin without an assistant; later assistant appears; authorization, eligibility and no-reassignment hold')
 }finally{
  await db.end()
  if(owner){await owner.query('DROP DATABASE IF EXISTS weave_regional_team_starter_test');await owner.end()}
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
