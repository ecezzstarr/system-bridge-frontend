const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {randomUUID}=require('node:crypto')
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const logic={}
vm.runInNewContext(compile('lib/flame-live-conversations.ts'),{exports:logic})
assert(logic.liveConversationIntent('Echo, start a live conversation with Administrations'))
assert(!logic.liveConversationIntent('How can I start a live conversation?'))
assert(!logic.liveConversationIntent('Start a live conversation with Administrations and send my chat: hello'))

;(async()=>{
 const pgUrl=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 const local=process.env.WEAVE_LIVE_PGLITE
 assert(pgUrl||local,'Set an isolated workflow PostgreSQL URL or the local PGlite module.')
 if(pgUrl&&!/127\.0\.0\.1|localhost/.test(new URL(pgUrl).hostname))throw Error('Use local test PostgreSQL only')
 const schema='flame_live_test_'+randomUUID().replace(/-/g,'')
 let raw,root,db
 if(pgUrl){
  const {Pool}=require('pg')
  root=new Pool({connectionString:pgUrl})
  await root.query('CREATE SCHEMA '+schema)
  db=new Pool({connectionString:pgUrl,options:'-c search_path='+schema+',public'})
 }else{
  const {PGlite}=require(local)
  raw=new PGlite()
  const connection={query:(query,args)=>raw.query(query,args),release(){}}
  db={query:connection.query,connect:async()=>connection}
 }
 try{
  await db.query('CREATE TABLE users(id uuid PRIMARY KEY,name text,role text,is_active boolean DEFAULT true,assigned_agent_id uuid,referred_by uuid,referred_by_bridger_id uuid)')
  await db.query('CREATE TABLE notifications(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,title text,content text,from_user_name text,link text)')
  const [admin,agent,bridger,client,manager,stranger]=Array.from({length:6},randomUUID)
  for(const [id,name,role,assigned,ref] of [
   [admin,'Admin fixture','admin',null,null],[agent,'Agent fixture','agent',null,null],
   [bridger,'Bridger fixture','bridger',agent,null],[client,'Client fixture','client',null,bridger],
   [manager,'Manager fixture','agent',null,null],[stranger,'Unassigned fixture','agent',null,null],
  ])await db.query('INSERT INTO users(id,name,role,assigned_agent_id,referred_by) VALUES($1,$2,$3,$4,$5)',[id,name,role,assigned,ref])
  const roles=new Map([[admin,'admin'],[agent,'agent'],[bridger,'bridger'],[client,'client'],[manager,'agent'],[stranger,'agent']])
  const [prepLead,prepAssistant,otherAssistant]=Array.from({length:3},randomUUID)
  for(const id of [prepLead,prepAssistant,otherAssistant]){
   await db.query("INSERT INTO users(id,name,role) VALUES($1::uuid,$2,'agent')",[id,id])
   roles.set(id,'agent')
  }
  let assignment=true
  const state={}
  const modules={
   'next/server':{NextResponse:{json:(body,opts)=>({body,status:opts?.status||200})}},
   '@/lib/flame-live-conversations':logic,'@/lib/db':{getPool:()=>db},
   '@/lib/auth-api':{getAuthUser:async r=>roles.has(r.actor)?{id:r.actor,role:roles.get(r.actor)}:null},
   '@/lib/request-origin':{trustedMutationOrigin:r=>r.origin!==false},
   '@/lib/company-support':{managerAssignedTo:async(w,m)=>assignment&&w===bridger&&m===manager,
    eligibleManagers:async()=>[],ensureCompanySupportSchema:async()=>{},managerKinds:async id=>id===manager?['regional']:[]},
   '@/lib/regional-manager-operations':{ensureRegionalOperationsSchema:async()=>{},regionalTeam:async()=>[]},
  }
  vm.runInNewContext(compile('app/api/flame-conversations/route.ts'),{exports:state,require:n=>modules[n],console})
  const req=(actor,body,query='',origin=true)=>({actor,origin,json:async()=>body,nextUrl:new URL('http://localhost/'+query),headers:{get:name=>name==='content-type'?'application/json':null}})
  const post=(actor,action)=>state.POST(req(actor,action))
  const get=(actor,query)=>state.GET(req(actor,null,query))
  const invite=(actor,target,requestId=randomUUID())=>post(actor,{action:'invite',recipientId:target,requestId})
  const notifications=async id=>(await db.query('SELECT user_id,content,link FROM notifications WHERE user_id=$1 ORDER BY title',[id])).rows
  assert.equal((await post(null,{action:'invite'})).status,401)
  assert.equal((await state.POST(req(bridger,{},'',false))).status,403)
  assert.equal((await invite(bridger,stranger)).status,403)
  const key=randomUUID()
  const first=await invite(bridger,admin,key)
  assert.equal(first.status,201);assert.equal(first.body.state,'pending')
  const id=first.body.id
  assert.equal((await notifications(admin)).length,1)
  assert.equal((await notifications(admin))[0].link,'/flame-conversations?conversation='+id)
  assert.equal((await invite(bridger,admin,key)).body.replayed,true)
  assert.equal((await invite(admin,bridger)).body.id,id)
  assert.equal((await notifications(admin)).length,1)
  assert.equal((await notifications(bridger)).length,0)
  assert.equal((await post(bridger,{action:'accept',conversationId:id})).status,409)
  const note={action:'message',conversationId:id,content:'Only this private message.',requestId:randomUUID()}
  assert.equal((await post(bridger,note)).status,409)
  assert.equal((await get(stranger,'?conversation='+id)).status,404)
  assert.equal((await post(admin,{action:'accept',conversationId:id})).body.state,'accepted')
  assert.equal((await notifications(bridger)).length,1)
  assert.equal((await post(bridger,note)).status,201)
  assert.equal((await post(bridger,note)).body.replayed,true)
  assert.equal((await get(admin,'?conversation='+id)).body.messages[0].body,note.content)
  assert.equal((await get(admin,'?conversation='+id)).body.messages.length,1)
  assert.equal((await post(admin,{action:'end',conversationId:id})).body.state,'ended')
  assert.equal((await post(bridger,note)).status,409)
  const reverse=await invite(admin,client)
  assert.equal(reverse.status,201)
  assert.equal((await notifications(client)).length,1)
  assert.equal((await post(client,{action:'decline',conversationId:reverse.body.id})).body.state,'declined')
  const peer=await invite(agent,bridger)
  assert.equal(peer.status,201)
  assert.equal((await invite(bridger,agent)).body.id,peer.body.id)
  const leadership=await invite(manager,bridger)
  assert.equal(leadership.status,201)
  assert.equal((await get(bridger,'?conversation='+leadership.body.id)).body.room.channel,'Regional Management · Assigned team')
  assignment=false
  assert.equal((await post(bridger,{action:'accept',conversationId:leadership.body.id})).status,403)
  assert.equal((await get(manager,'?conversation='+leadership.body.id)).status,403)
  // An installation without the Preparation schema still denies unrelated Agents.
  assert.equal((await invite(prepLead,prepAssistant)).status,403)
  await db.query('CREATE TABLE weave_food_preparation_managers(agent_id uuid PRIMARY KEY,position text,status text,reviewed_at timestamptz DEFAULT now())')
  for(const [id,position] of [[prepLead,'manager'],[prepAssistant,'assistant'],[otherAssistant,'assistant']]){
   await db.query("INSERT INTO weave_food_preparation_managers(agent_id,position,status) VALUES($1,$2,'approved')",[id,position])
  }
  const label='Food Preparation Management · Assigned team'
  for(const [from,to] of [[prepLead,prepAssistant],[prepAssistant,prepLead]]){
   const roomList=await get(from,'?people=1')
   assert.equal(roomList.body.contacts.find(contact=>contact.id===to)?.channel,label)
   const open=await invite(from,to)
   assert.equal(open.status,201)
   assert.equal((await post(to,{action:'accept',conversationId:open.body.id})).body.state,'accepted')
   assert((await notifications(to)).some(item=>item.link==='/flame-conversations?conversation='+open.body.id))
   if(from===prepLead)assert.equal((await post(from,{action:'end',conversationId:open.body.id})).body.state,'ended')
   else {
    await db.query("UPDATE weave_food_preparation_managers SET status='revoked' WHERE agent_id=$1",[prepAssistant])
    assert.equal((await get(to,'?conversation='+open.body.id)).status,403)
    assert.equal((await post(from,{action:'message',conversationId:open.body.id,content:'No longer authorized.',requestId:randomUUID()})).status,403)
   }
  }
  assert.equal((await get(prepLead,'?people=1')).body.contacts.some(contact=>contact.id===prepAssistant),false)
  assert.equal((await invite(prepAssistant,otherAssistant)).status,403)
  await db.query("UPDATE weave_food_preparation_managers SET status='approved' WHERE agent_id=$1",[prepAssistant])
  assert.equal((await invite(prepAssistant,otherAssistant)).status,403)
  await db.query('UPDATE users SET is_active=false WHERE id=$1',[prepAssistant])
  assert.equal((await invite(prepLead,prepAssistant)).status,403)
  for(const notice of await notifications(bridger))assert(!notice.content.includes(note.content))
  console.log('Live conversations: private and bidirectional invitations, accept/decline, scoped management, replay and notification privacy passed')
 }finally{
  if(raw)await raw.close()
  if(root){await db.end();await root.query('DROP SCHEMA '+schema+' CASCADE');await root.end()}
 }
})().catch(error=>{console.error(error);process.exitCode=1})
