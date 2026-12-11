const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const load=require('./helpers/load-ts-module.cjs')
const helper=load('lib/echo-regional-next-work.ts')
const ids={
 user:'11111111-1111-4111-8111-111111111111',
 manager:'22222222-2222-4222-8222-222222222222',
 assignment:'33333333-3333-4333-8333-333333333333',
}
const {REGIONAL_WORKSPACE_PATH,regionalAssignmentUrl}=load('lib/regional-first-work.ts')
const auth={id:ids.user,role:'agent'}
let mode='member',allowed=true,reads=[],writes=[],next=null,broken=false
const json=(body,opts={})=>({status:opts.status??200,json:async()=>body})
class Request {
 constructor(url,{headers}={}){this.url=String(url);this.nextUrl=new URL(url);this.headers=headers}
}
function route(file,bindings){
 const exports={}
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('exports','require',code)(exports,name=>bindings[name]??{})
 return exports
}
const shared={
 'next/server':{NextRequest:Request,NextResponse:{json}},
 '@/lib/auth-api':{getAuthUser:async req=>req.headers.get('Authorization')==='Bearer fixture'?auth:null},
 '@/lib/db':{getPool:()=>({query:async(sql,args)=>{
  if(sql.includes('FROM weave_regional_manager_appointments'))return {rows:allowed&&mode==='manager'?[{user_id:ids.user}]:[]}
  reads.push({sql,args})
  if(broken)throw new Error('Fixture outage')
  return {rows:next?[next]:[]}
 }}),sql:async(parts)=>{
  const statement=parts.join('')
  if(statement.includes('INSERT')||statement.includes('UPDATE weave_personal_flame_turns'))writes.push(statement)
  return []
 }},
 '@/lib/legion-employment':{getActiveLegionEmployment:async()=>({active:false})},
 '@/lib/regional-manager-operations':{ensureRegionalOperationsSchema:async()=>{},regionalTeam:async()=>allowed&&mode==='member'?[{manager_id:ids.manager}]:[]},
 '@/lib/regional-first-work':{REGIONAL_WORKSPACE_PATH,regionalAssignmentUrl},
 '@/lib/echo-regional-next-work':helper,
 '@/lib/personal-flame':{PERSONAL_FLAME_MAX_MESSAGE:4000},
 '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
 '@/lib/echo-department-work':{echoDepartmentRole:r=>r},
 '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
 '@/lib/river-assistant':{chatWithRiver:()=>{throw Error('Regional records never go to the model')}},
}
const workspace=route('app/api/regional-manager/workspace/route.ts',shared)
const echo=route('app/api/personal-flame/route.ts',{...shared,'@/app/api/regional-manager/workspace/route':workspace})
async function say(extra={}){
 const request=new Request('https://example.invalid/api/personal-flame',{headers:new Headers({Authorization:'Bearer fixture'})})
 request.json=async()=>({message:'Echo, what is my next regional assignment?',allowExternal:true,...extra})
 const response=await echo.POST(request)
 assert.equal(response.status,200)
 return response.json()
}
async function main(){
 assert.equal(helper.echoRegionalNextWorkIntent("What's my regional work?"),true)
 assert.equal(helper.echoRegionalNextWorkIntent("What should I do next in my region?"),true)
 assert.equal(helper.echoRegionalNextWorkIntent("What regional work needs review?"),true)
 assert.equal(helper.echoRegionalNextWorkIntent("Change my regional assignment"),false)
 assert.equal(helper.echoRegionalNextWorkIntent("Show someone else's regional work"),false)
 assert.equal((await say({previewOnly:true})).movement,null)
 assert.equal(reads.length,0)
 assert.match((await say()).movement.summary,/no recent regional assignment/)
 assert.deepEqual(reads.at(-1).args,[ids.manager,ids.user,['returned','in_progress','assigned']])
 assert.match(reads.at(-1).sql,/assigned_user_id=\$2::uuid/)
 next={id:ids.assignment,status:'returned',title:'No title in Echo',evidence_note:'No evidence in Echo'}
 const returned=await say()
 assert.equal(returned.liveRead,true)
 assert.equal(returned.movement.directions[0].href,regionalAssignmentUrl(ids.assignment))
 assert.match(returned.movement.directions[0].detail,/review note/)
 assert.ok(!JSON.stringify(returned).includes('No evidence in Echo'))
 assert.ok(!JSON.stringify(returned).includes('No title in Echo'))
 mode='manager';next={id:ids.assignment,status:'submitted'}
 const submitted=await say()
 assert.equal(submitted.movement.directions[0].title,'Open work for review')
 assert.deepEqual(reads.at(-1).args,[ids.user,null,['submitted']])
 next={id:'/admin',status:'submitted'}
 assert.equal((await say()).movement.state,'blocked')
 allowed=false
 const last=reads.length
 assert.match((await say()).movement.summary,/couldn’t verify/)
 assert.equal(reads.length,last)
 auth.role='client'
 assert.equal((await say()).movement.directions.length,0)
 assert.equal(reads.length,last)
 assert.equal(writes.length,0)
 console.log('PASS: Echo returns authorized regional next work, with no saved task details or writes')
}
main().catch(e=>{console.error(e);process.exitCode=1})
