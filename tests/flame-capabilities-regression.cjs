const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const e={},read=p=>fs.readFileSync(p,'utf8')
const compile=p=>ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const briefs={}
vm.runInNewContext(compile('lib/flame-visual-briefs.ts'),{exports:briefs})
vm.runInNewContext(compile('lib/flame-capabilities.ts'),{exports:e,require:p=>{
 assert.equal(p,'@/lib/flame-visual-briefs')
 return briefs
}})
for(const role of ['admin','bridger','agent','client','legion']){
 const a=e.flameCapabilities(role,false,{image:false,text:false}).actions
 assert.equal(a.find(x=>x.id==='web').available,false)
 assert.equal(a.find(x=>x.id==='creative').available,false)
 assert.equal(a.some(x=>x.id==='claim'),role==='bridger')
 assert.equal(a.some(x=>x.id==='release'),role==='admin')
 assert.equal(a.some(x=>x.id==='folder'),role==='client')
 assert.equal(a.some(x=>x.id==='website-inspection'),role==='client')
}
assert.equal(e.flameCapabilities('visitor',true,{image:true,text:true}).actions.length,0)
assert.equal(e.flameCapabilities('agent',true,{image:true,text:false}).actions.find(x=>x.id==='creative').available,true)
for(const [role,design] of [['bridger','hope-3d'],['agent','stability-3d'],['client','dream-3d']]){
 const enabled=e.flameCapabilities(role,false,{image:true,text:false}).actions
 const disabled=e.flameCapabilities(role,false,{image:false,text:true}).actions
 assert.equal(enabled.find(x=>x.id===design).command,'generate image '+design+' with provider: ')
 assert.equal(disabled.find(x=>x.id===design).available,false)
 assert.equal(enabled.filter(x=>x.command?.includes(' with provider: ')).length,2)
}
const ui=read('components/personal-flame.tsx')
assert(ui.includes('previewOnly:true')&&ui.includes('Open workshop')&&read('components/flame-workshop-handoff.tsx').includes('Confirm operation')&&read('components/flame-workshop-handoff.tsx').includes('claimHandoff(owner,pathname')&&ui.includes('if(!preview||busy||executionRef.current)return'))
assert(read('app/api/personal-flame/route.ts').includes('flameCapabilities(user.role'))
console.log('Flame capability isolation and operation preview contract passed')

for(const question of [
 'How can you assist?','How can you help me here?', 'What can you do for me?',
 'how do I get started?', 'How do I use Flame?', 'What should I ask Echo?',
 'Help me get started', '  HOW   CAN YOU ASSIST?!  ',
])assert.equal(e.isFlameHelpQuestion(question),true,question)
for(const other of [
 'How can you help me sell?', 'Can you open Hope?', 'Help me withdraw money',
 'How can you assist? open my wallet', 'Check distribution status',
])assert.equal(e.isFlameHelpQuestion(other),false,other)

const main=read('app/api/personal-flame/route.ts')
const turns=[]
const calls=[]
const modelInputs=[]
const paid=[]
const env={}
let role='bridger'
let physicalResult={assigned:2,moving:1,claimable:3}
const physicalReads=[]
const physical={}
async function sql(strings,...args){
 const statement=strings.join('?')
 calls.push(statement)
 if(statement.includes('INSERT INTO weave_personal_flame_turns')){
  turns.unshift({userId:args[0],instruction:args[1],response:args[2],mode:args[3]??'native',conversation_only:statement.includes('mode,conversation_only')})
 }
 if(statement.includes('SELECT instruction,response'))return turns.filter(turn=>turn.userId===args[0]&&turn.conversation_only===args[1])
 if(statement.includes('INSERT INTO weave_personal_flame_usage'))return [{requests:1}]
 return []
}
const routes={}
const forbidden=(name)=>()=>{throw Error('Unexpected: '+name)}
const personal={}
const teach={},presence={}
vm.runInNewContext(compile('lib/flame-teaching.ts'),{exports:teach})
vm.runInNewContext(compile('lib/flame-presence.ts'),{exports:presence})
const personalConversation={}
const contextualCalculation={}
vm.runInNewContext(compile('lib/flame-contextual-calculation.ts'),{exports:contextualCalculation})
const contextualReasoning={}
vm.runInNewContext(compile('lib/flame-contextual-reasoning.ts'),{exports:contextualReasoning,require:name=>{if(name==='./flame-contextual-calculation')return contextualCalculation;throw Error('Unexpected import '+name)}})
vm.runInNewContext(compile('lib/flame-personal-conversation.ts'),{exports:personalConversation,require:name=>{if(name==='./flame-contextual-calculation')return contextualCalculation;if(name==='./flame-contextual-reasoning')return contextualReasoning;throw Error('Unexpected import '+name)}})
vm.runInNewContext(compile('lib/personal-flame.ts'),{exports:personal,require:name=>name==='./flame-teaching'?teach:name==='./flame-personal-conversation'?personalConversation:presence})
const regionalTeam={}
vm.runInNewContext(compile('lib/echo-regional-team.ts'),{exports:regionalTeam})
vm.runInNewContext(compile('lib/echo-physical-jobs.ts'),{exports:physical})
const physicalDb={query:async (statement,args)=>{
 physicalReads.push({statement,args})
 if(physicalResult instanceof Error)throw physicalResult
 return {rows:physicalResult?[physicalResult]:[]}
}}
const bindings={
 '@/lib/echo-sunshine-entry':{echoSunshineEntryIntent:()=>false},
 '@/lib/echo-physical-jobs':physical,
 '@/lib/echo-regional-team':regionalTeam,
 'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status})}},
 '@/lib/auth-api':{getAuthUser:async()=>role?{id:'fixture-'+role,role}:null},
 '@/lib/db':{sql,getPool:()=>physicalDb},
 '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
 '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
 '@/lib/echo-department-work':{echoDepartmentRole:r=>r},
 '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:false})},
 '@/lib/flame-capabilities':e,
 '@/lib/personal-flame':personal,
 '@/lib/weave-creative-production':{creativeAvailability:()=>({image:false,text:false})},
 '@/lib/flame-usage':{withFlameUsage:async (id,r,kind,respond)=>{paid.push(kind);return respond()}},
 '@/lib/river-assistant':{chatWithRiver:async messages=>{modelInputs.push(messages);return 'What part of that would you like to talk through?'}},
 '@/lib/sunshine-presence':{presenceRoles:['bridger','agent','client'],sunshinePresenceIntent:forbidden('workshop detection in personal mode')},
 '@/lib/flame-environment-runtime':{runFlameEnvironment:forbidden('workshop for help')},
}
vm.runInNewContext(compile('app/api/personal-flame/route.ts'),{
 exports:routes,require:name=>bindings[name]??{},process:{env},
})
;(async()=>{
 const post=body=>routes.POST({json:async()=>body})
 const preview=await post({message:'How can you assist?',previewOnly:true})
 assert.equal(preview.status,200)
 assert.equal(preview.body.movement,null)
 assert.equal(calls.length,0)
 for(const [r,match,not] of [
  ['bridger',/Hope.*outreach[\s\S]*Draft a TikTok post/,/File Folder status|Check production status/],
  ['agent',/Stability[\s\S]*Check distribution status/,/TikTok|Check production status/],
  ['client',/Dream Lovely[\s\S]*Check customer door/,/TikTok|Check production status/],
  ['admin',/A Time[\s\S]*permission to see/,/TikTok|Check production status/],
  ['legion',/My tasks/,/TikTok|Check production status/],
 ]){
  role=r
  const res=await post({message:'How can you assist?',allowExternal:true})
  assert.equal(res.status,200,r)
  assert.equal(res.body.mode,'native')
  assert.equal(res.body.movement,null)
  assert.match(res.body.messages.at(-1).content,match)
  assert.doesNotMatch(res.body.messages.at(-1).content,not)
 }
 assert.equal(turns.length,5)
 role='bridger'
 assert.equal((await post({message:'Echo, amplify this post.',previewOnly:true})).body.movement,null)
 const threads=await post({message:'Echo, amplify this post.'})
 assert.equal(threads.body.movement.directions[0].href,'/distribution-studio#hope-threads')
 assert(calls.every(s=>!s.includes('INSERT INTO weave_personal_flame_usage')))
 assert(main.indexOf('if(isFlameHelpQuestion(message))')<main.indexOf('const requestedOperation'))
 assert.equal(paid.length,0)
 assert.equal(modelInputs.length,0)
 const check={message:'Show my physical jobs',userId:'other-account',allowExternal:true}
 role=null
 assert.equal((await post(check)).status,401)
 for(const position of ['client','bridger','legion','admin']){
  role=position
  assert.equal((await post(check)).status,403)
 }
 role='agent'
 assert.equal((await post({...check,previewOnly:true})).body.movement,null)
 assert.equal(physicalReads.length,0)
 for(const m of ['Show their physical jobs','Explain “Show my physical jobs”','Show my physical jobs and claim one'])
  assert.equal(physical.echoPhysicalJobsIntent(m),false,m)
 const available=await post(check)
 assert.equal(available.body.mode,'native')
 assert.equal(available.body.movement.kind,'inspection')
 assert.match(available.body.movement.summary,/2 assigned.*1 in movement.*3 available/)
 assert.equal(available.body.movement.directions[0].href,'/agent/work')
 assert.equal(physicalReads[0].args.join(','),'fixture-agent')
 assert.match(physicalReads[0].statement,/assigned_agent_id=u.id/)
 assert.match(physicalReads[0].statement,/a.agent_user_id=u.id/)
 assert.match(physicalReads[0].statement,/employment_status='active'/)
 assert.doesNotMatch(physicalReads[0].statement,/address|contact|receipt|reference|limit/i)
 physicalResult={assigned:0,moving:0,claimable:0}
 assert.match((await post(check)).body.movement.summary,/no regional jobs available/)
 physicalResult=null
 assert.equal((await post(check)).status,403)
 physicalResult=new Error('hidden failure')
 assert.equal((await post(check)).status,503)
 assert.equal(modelInputs.length,0)
 assert.equal(paid.length,0)
 role='member' // An authenticated account with no departmental position.
 const personalPost=(message,options={})=>post({message,conversationOnly:true,...options})
 const personalGet=()=>routes.GET({nextUrl:new URL('https://example.test/api/personal-flame?view=conversation')})
 const preflight=await personalPost('Hi',{previewOnly:true,allowExternal:true})
 assert.equal(preflight.body.movement,null)
 const greeting=await personalPost('Hi')
 assert.match(greeting.body.messages.at(-1).content,/What’s on your mind/)
 assert.equal(greeting.body.mode,'native')
 assert.equal((await personalPost('Can we talk?',{allowExternal:true})).status,503)
 assert.equal(modelInputs.length,0)
 assert.equal(paid.length,0)
 const personalNative=await personalPost('Rent is due and I do not have enough money')
 assert.equal(personalNative.body.mode,'native')
 assert.match(personalNative.body.messages.at(-1).content,/Money pressure/)
 const follow=await personalPost('What should I do?')
 assert.match(follow.body.messages.at(-1).content,/nearest real deadline/)
 assert.equal(follow.body.movement,null)
 assert.equal(modelInputs.length,0)
 assert.equal(paid.length,0)
 turns.unshift({userId:'fixture-member',instruction:'work-only plan',response:'work material',mode:'model',conversation_only:false})
 env.OPENAI_API_KEY='fixture-only'
 const first=await personalPost('I had a long day at school.',{allowExternal:true})
 assert.equal(first.status,503)
 const next=await personalPost('My exam is what I keep thinking about.')
 assert.equal(next.body.mode,'native')
 assert.equal(modelInputs.length,0)
 assert.equal(paid.filter(kind=>kind==='model_reply').length,0)
 assert.equal((await personalGet()).body.messages.filter(m=>m.content==='work-only plan').length,0)
 assert.equal((await personalGet()).body.conversationModelReady,false)
 for(const [message,expected] of [
  ['I spent 82.25 dollars at the supermarket, then got 13.10 back.',/\$69.15 net spending/],
  ['I also bought another item for 10.25.',/\$79.40 net spending/],
  ['Actually, the refund was 12 dollars, not 13.10.',/\$80.50 net spending/],
  ['Convert 7.50 dollars to euros today.',/cannot establish a live exchange rate/],
  ['Use 0.98 euros per dollar.',/€7.35/],
  ['Transfer the amount now.',/Nothing has been submitted/],
 ]){
  const response=await personalPost(message)
  assert.equal(response.status,200);assert.equal(response.body.mode,'native');assert.equal(response.body.movement,null)
  assert.match(response.body.messages.at(-1).content,expected)
 }
 assert.equal(paid.length,0);assert.equal(modelInputs.length,0)
 const beforeGuided=paid.length
 const planning='guide plan: learn chemistry | January 18 | 20 minutes daily | read one lecture'
 const corrected='guide revise: learn chemistry | January 20 | 30 minutes daily | read one lecture'
 assert.match((await personalPost('guide plan')).body.messages.at(-1).content,/target date/)
 assert.equal(paid.length,beforeGuided)
 assert.equal((await personalPost(planning,{previewOnly:true})).body.movement,null)
 assert.equal(paid.length,beforeGuided)
 const planned=await personalPost(planning)
 assert.match(planned.body.messages.at(-1).content,/Guided personal plan[\s\S]*January 18/)
 assert.equal(planned.body.movement,null)
 assert.equal(paid.length,beforeGuided+1)
 const revised=await personalPost(corrected)
 assert.match(revised.body.messages.at(-1).content,/January 20/)
 assert.doesNotMatch(revised.body.messages.at(-1).content,/January 18/)
 assert.equal(paid.length,beforeGuided+2)
 for(const step of ['send payment','deploy app','medication','password']){
  assert.doesNotMatch((await personalPost('guide plan: learn chemistry | January 18 | 20 minutes daily | '+step)).body.messages.at(-1).content,/Guided personal plan · your stated details/)
  assert.equal(paid.length,beforeGuided+2)
 }
 assert.doesNotMatch((await personalPost('continue')).body.messages.at(-1).content,/Guided personal plan · your stated details/)
 assert.equal(paid.length,beforeGuided+2)
 assert.match((await personalPost(corrected)).body.messages.at(-1).content,/no immediately preceding/)
 assert.equal(paid.length,beforeGuided+2)
 assert.equal((await personalPost(planning,{allowExternal:true})).status,503)
 role=null
 assert.equal((await personalPost(planning)).status,401)
 role='agent'
 assert.equal((await personalGet()).body.messages.length,0)
 const crossOwner=await personalPost(corrected,{userId:'fixture-member'})
 assert.match(crossOwner.body.messages.at(-1).content,/no immediately preceding/)
 assert.doesNotMatch(crossOwner.body.messages.at(-1).content,/January 18|January 20/)
 assert.equal(paid.length,beforeGuided+2)

 assert.equal((await personalPost('Show my outlets',{allowExternal:true})).status,503)
 assert.equal(modelInputs.length,0)
 assert.equal((await personalPost('reflect: I went back to school')).body.mode,'native')
 assert.equal(paid.at(-1),'native_reply')
 console.log('Personal conversation tested without a job: native context, retired provider rejection, billing, account isolation and no work execution')
 console.log('Basic Flame questions exercised through the actual signed-in POST handler for all workspaces')
})().catch(error=>{console.error(error);process.exitCode=1})
