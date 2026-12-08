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
let role='bridger'
async function sql(strings,...args){
 const statement=strings.join('?')
 calls.push(statement)
 if(statement.includes('INSERT INTO weave_personal_flame_turns')){
  turns.unshift({userId:args[0],instruction:args[1],response:args[2],mode:'native'})
 }
 if(statement.includes('SELECT instruction,response'))return turns.filter(turn=>turn.userId===args[0])
 return []
}
const routes={}
const forbidden=(name)=>()=>{throw Error('Unexpected: '+name)}
const bindings={
 'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status})}},
 '@/lib/auth-api':{getAuthUser:async()=>({id:'fixture-'+role,role})},
 '@/lib/db':{sql},
 '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
 '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
 '@/lib/echo-department-work':{echoDepartmentRole:r=>r},
 '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:false})},
 '@/lib/flame-capabilities':e,
 '@/lib/personal-flame':{PERSONAL_FLAME_MAX_MESSAGE:4000},
 '@/lib/weave-creative-production':{creativeAvailability:()=>({image:false,text:false})},
 '@/lib/flame-usage':{withFlameUsage:forbidden('usage for help')},
 '@/lib/river-assistant':{chatWithRiver:forbidden('model for help')},
 '@/lib/flame-environment-runtime':{runFlameEnvironment:forbidden('workshop for help')},
}
vm.runInNewContext(compile('app/api/personal-flame/route.ts'),{
 exports:routes,require:name=>bindings[name]??{},process:{env:{}},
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
 assert(calls.every(s=>!s.includes('INSERT INTO weave_personal_flame_usage')))
 assert(main.indexOf('if(isFlameHelpQuestion(message))')<main.indexOf('const requestedOperation'))
 console.log('Basic Flame questions exercised through the actual signed-in POST handler for all workspaces')
})().catch(error=>{console.error(error);process.exitCode=1})
