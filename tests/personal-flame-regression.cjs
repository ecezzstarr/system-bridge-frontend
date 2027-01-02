const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const teaching={},f={}
const transpile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
vm.runInNewContext(transpile('lib/flame-teaching.ts'),{exports:teaching})
const presence={}
vm.runInNewContext(transpile('lib/flame-presence.ts'),{exports:presence})
const personalConversation={}
const contextualCalculation={}
vm.runInNewContext(transpile('lib/flame-contextual-calculation.ts'),{exports:contextualCalculation})
const contextualReasoning={}
vm.runInNewContext(transpile('lib/flame-contextual-reasoning.ts'),{exports:contextualReasoning,require:name=>{if(name==='./flame-contextual-calculation')return contextualCalculation;throw Error('Unexpected import '+name)}})
vm.runInNewContext(transpile('lib/flame-personal-conversation.ts'),{exports:personalConversation,require:name=>{if(name==='./flame-contextual-calculation')return contextualCalculation;if(name==='./flame-contextual-reasoning')return contextualReasoning;throw Error('Unexpected import '+name)}})
vm.runInNewContext(transpile('lib/personal-flame.ts'),{exports:f,require:name=>{if(name==='./flame-teaching')return teaching;if(name==='./flame-presence')return presence;if(name==='./flame-personal-conversation')return personalConversation;throw Error('Unexpected import '+name)}})
assert.equal(f.PERSONAL_FLAME_OWNER,'WEAVE')
assert.match(f.personalFlameNativeReply('What is presence?',[]),/attentive/)
assert.equal(f.personalFlameNativeReply('What is the capital of France?',[]),null)
const history=[{role:'user',mode:'native',content:'note: private thought'},{role:'user',mode:'model',content:'public question'}]
assert.match(f.personalFlameNativeReply('my notes',history),/private thought/)
assert(!JSON.stringify(f.personalFlameModelContext(history,'next question')).includes('private thought'))
const conversation=[]
function say(content){
 const reply=f.personalFlameNativeReply(content,conversation)
 assert.equal(typeof reply,'string')
 conversation.push({role:'user',mode:'native',content},{role:'assistant',mode:'native',content:reply})
 return reply
}
assert.match(say('What is Weave?'),/company/)
assert.match(say('I do not understand'),/Think of Weave/)
assert.match(say('Give me an example'),/File Folder/)
assert.match(say('What is a Bridger?'),/Hope/)
assert.match(say('Tell me more'),/qualifying work/)
assert.match(say('How can I earn in Weave?'),/position/)
assert.match(say('What is a File Folder?'),/Client/)
assert.match(say('Flame Words'),/memory/)
assert.match(say('Go deeper'),/not yet device-first/)
assert.equal(f.personalFlameNativeReply('continue',[]),null)
assert.equal(f.personalFlameNativeReply('delete all records',conversation),null)
assert.equal(f.personalFlameNativeReply('claim my daily free prospect',conversation),null)
assert.equal(f.personalFlameNativeReply('constructor',[]),null)
const route=fs.readFileSync('app/api/personal-flame/route.ts','utf8')
assert(route.includes('body?.allowExternal===true')&&!route.includes('chatWithRiver'))
assert(route.includes('WHERE user_id=\${userId}::uuid'))
assert(route.includes('DELETE FROM weave_personal_flame_turns WHERE user_id=\${user.id}::uuid'))
assert(!route.includes('body.userId'))
assert(!route.includes('generateConversationReply')&&!route.includes("'model_reply'"))
assert(!fs.readFileSync('app/layout.tsx','utf8').includes('PersonalFlameHost'))
assert(fs.readFileSync('app/(app)/flame/page.tsx','utf8').includes('FlamePrimaryWorkspace'))
assert(fs.readFileSync('components/app-header.tsx','utf8').includes("router.push('/flame')"))
assert(!fs.readFileSync('components/personal-flame.tsx','utf8').includes('role="dialog"'))
const usage=fs.readFileSync('lib/flame-usage.ts','utf8')
assert(usage.includes("owner===userId?'fee':'earning'"))
assert(usage.includes('rateCache')&&usage.includes('revalidate:60'))
assert(usage.indexOf('if(previous.rows[0])')<usage.indexOf('const quote=quotePlan(plan,await flameLiveRate())'))
const checkout=fs.readFileSync('components/flame-subscription.tsx','utf8')
assert(checkout.includes('localStorage.setItem(storageKey')&&checkout.includes('PURCHASE_REJECTED'))
assert(checkout.includes('Purchase confirmed')&&checkout.includes('/wallet/deposit-withdraw'))
console.log('Personal Flame source and native behavior regression passed')

assert.match(f.personalFlameNativeReply('Hello Flame',[],'bridger'),/Hope/)
assert.match(f.personalFlameNativeReply('What is my role?',[],'agent'),/Stability/)
assert.match(f.personalFlameNativeReply('where did we stop',history),/private thought/)
assert.match(f.personalFlameNativeReply('do it',history),/Specify the operation/)
assert.match(f.nativeFlameClarification('unknown direction','client'),/No action has been taken/)
assert(route.includes('nativeFlameClarification(message,user.role)'))
assert(fs.readFileSync('components/personal-flame.tsx','utf8').includes('FlameModelPilot'))

assert.match(f.personalFlameNativeReply('Just testing you',[],'bridger'),/Weave One/)
assert.equal(f.personalFlameNativeReply('just testing you claim my daily free prospect',[],'bridger'),null)
const flameUI=fs.readFileSync('components/personal-flame.tsx','utf8')
assert(flameUI.includes('setUsageRequired(true);updateInput(value);return'))
assert(!flameUI.includes("if(r.status===402)setSection('usage')"))
assert(flameUI.includes('onPurchased={()=>{setUsageRequired(false);setError('))
assert(checkout.includes('Confirm purchase')&&!checkout.includes('window.confirm'))

assert(flameUI.includes('export function FlameWorkshopConsole'))
assert(flameUI.includes("pathname==='/flame'"))
assert(flameUI.includes('hidden={!opened}'))
assert(flameUI.includes("setFlameDraft(owner,value)"))
assert(flameUI.includes("setSection('conversation')}}"))
assert(fs.readFileSync('components/world/weave-environment-surface.tsx','utf8').includes('{!compact && <FlameWorkshopConsole />}'))
assert(fs.readFileSync('components/flame-workshop-handoff.tsx','utf8').includes('response.status===402'))

assert.equal(teaching.WORKSHOP_DOCUMENTATION.length,11)
assert.equal(teaching.workshopDocumentationForPath('/wallet/deposit-withdraw?tab=history').key,'wallet records')
assert.equal(teaching.workshopDocumentationForPath('/unregistered-workshop'),undefined)
assert.match(f.personalFlameNativeReply('Explain flame usage',[]),/no automatic renewal/)
assert.match(f.personalFlameNativeReply('Explain file folder ownership',[]),/does not guarantee/)
assert.match(f.personalFlameNativeReply('What is Country Formation?',[]),/Rain and Dance hosts Country Formation/)
assert.match(f.personalFlameNativeReply('Explain Burning River',[]),/Sunshine.*Dream Lovely Siblings Funds/)
assert.equal(f.personalFlameNativeReply('rain and dance delete all records',[]),null)
assert(fs.readFileSync('components/weave/department-building-interior.tsx','utf8').includes('data-weave-workshop-documentation="true"'))
assert(fs.readFileSync('components/events/company-loop-two-scroll.tsx','utf8').includes('Rain and Dance hosts Country Formation'))

// Mechanized surface is bound to existing runtime states and original authorized routes.
const infrastructureCore=fs.readFileSync('components/flame-infrastructure-core.tsx','utf8')
const infrastructureCss=fs.readFileSync('components/flame-infrastructure-core.module.css','utf8')
const productiveWorld=fs.readFileSync('components/system-switch/file-folder-open-world.tsx','utf8')
assert(infrastructureCore.includes('data-flame-infrastructure="core"'))
assert(infrastructureCss.includes('prefers-reduced-motion')&&infrastructureCss.includes('city-material-atlas.png'))
assert(flameUI.includes("busy?'processing'")&&flameUI.includes("connected?'ready'"))
assert(flameUI.includes('Retry Echo connection')&&flameUI.includes('controller.abort()'))
assert(productiveWorld.includes('data-file-folder-flame-access="owner-workspace"')&&productiveWorld.includes('href="/flame"'))
assert(productiveWorld.includes('deriveProductiveInfrastructure(world)')&&productiveWorld.includes('infrastructure.activeSystems')&&productiveWorld.includes('infrastructure.formingBuilds'))

const coreScene=fs.readFileSync('components/flame-core-scene.tsx','utf8')
assert(infrastructureCore.includes("dynamic(()=>import('./flame-core-scene')")&&infrastructureCore.includes('!compact&&'))
assert(coreScene.includes('frameloop="demand"')&&coreScene.includes('FileFolderLuxuryMaterial')&&coreScene.includes('RenderBoundary'))
assert(infrastructureCss.includes('.model{')&&infrastructureCss.includes('prefers-reduced-motion'))

const presenceHistory=[]
function reflectSay(content){
 const reply=f.personalFlameNativeReply(content,presenceHistory,'client')
 assert.equal(typeof reply,'string')
 presenceHistory.push({role:'user',mode:'native',content},{role:'assistant',mode:'native',content:reply})
 return reply
}
assert.match(reflectSay('Describe me'),/cannot know you from two words/)
assert.match(reflectSay('reflect: I read a delivery notice'),/Reflection started/)
assert.match(reflectSay('outcome: finished'),/not the next reflection step/)
assert.match(reflectSay('understanding: I understood the date'),/Understanding recorded/)
assert.match(reflectSay('next movement: confirm delivery with the customer'),/Chosen movement recorded/)
assert.match(reflectSay('outcome: I received a reply'),/Observed outcome recorded/)
assert.match(reflectSay('what i learned: read the instructions carefully'),/Learning recorded/)
assert.match(reflectSay('describe me'),/I read a delivery notice/)
assert.match(reflectSay('review my reflection'),/Self-reported; no external outcome is verified/)
assert(!f.personalFlameNativeReply('describe me',[]).includes('delivery notice'))
assert.equal(f.personalFlameNativeReply('transfer money',presenceHistory,'client'),null)
assert.match(reflectSay('practice: reading'),/Which day is delivery/)
assert.match(reflectSay('answer: Monday'),/Not quite/)
assert.match(reflectSay('answer: Friday'),/Correct/)
assert.match(reflectSay('practice: arithmetic'),/400/)
assert.match(reflectSay('answer: 500'),/Correct/)
assert.match(reflectSay('practice: evidence'),/settled payment/)
assert.match(reflectSay('answer: no'),/Correct/)
assert.match(f.personalFlameNativeReply('answer: no',[]),/Start a practice exercise/)
assert(!JSON.stringify(f.personalFlameModelContext(presenceHistory,'public question')).includes('delivery notice'))
const lessonHistory=[{role:'user',mode:'native',content:'What is Weave?'},{role:'assistant',mode:'native',content:f.personalFlameNativeReply('What is Weave?',[])}]
assert.match(f.personalFlameNativeReply('continue',lessonHistory),/departments are connected/)
assert.match(f.personalFlameNativeReply('yes',lessonHistory),/departments are connected/)
assert.match(f.personalFlameNativeReply('do it',lessonHistory),/Specify the operation/)
console.log('Presence reflection, learning and bounded continuation regression passed')

// Private task commands must not fall through to a model or operational workshop.
const taskCommands={}
vm.runInNewContext(transpile('lib/flame-task-command.ts'),{exports:taskCommands})
const parseTask=taskCommands.flameTaskCommand
assert.equal(parseTask('Track:   Check  rollout').title,'Check rollout')
assert.equal(parseTask('Track: deploy production').kind,'track')
assert.equal(parseTask('Show me my tasks?').kind,'list')
assert.equal(parseTask('Recent tasks').recent,true)
assert.equal(parseTask('Complete task #ABCDEF123456').number,'abcdef123456')
assert.equal(parseTask('Cancel task abcdef123456').kind,'cancel')
assert.equal(parseTask('Complete task #invalid').kind,'invalid')
assert.equal(parseTask('Track: '+ 'x'.repeat(181)).kind,'invalid')
assert.equal(parseTask('go ahead'),null)
assert.equal(parseTask('how do I complete task #abcdef123456?'),null)
const taskDispatch=route.slice(route.indexOf('const task = flameTaskCommand'),route.indexOf('const previous=await history',route.indexOf('const task = flameTaskCommand')))
assert(taskDispatch.indexOf('body?.previewOnly === true') < taskDispatch.indexOf('handleFlameTask(user.id,task)'))
assert(!taskDispatch.includes('chatWithRiver')&&!taskDispatch.includes('runFlameEnvironment'))
const taskDb={}
let taskQuery=[]
let taskRows=[]
const taskSql=async(sql,...params)=>{taskQuery.push({sql:sql.join('?'),params});return taskRows}
vm.runInNewContext(transpile('lib/flame-task-records.ts'),{exports:taskDb,require:name=>{assert.equal(name,'@/lib/db');return {sql:taskSql}}})
;(async()=>{
  const owner='e72aee4a-6e82-474b-8862-b87be882079a'
  taskRows=[{number:'abcdef123456',title:'Check rollout'}]
  assert.match(await taskDb.handleFlameTask(owner,parseTask('Track: Check rollout')),/Tracking #abcdef123456/)
  assert.deepEqual(taskQuery.at(-1).params,[owner,'Check rollout'])
  assert.match(taskQuery.at(-1).sql,/ON CONFLICT/)
  assert.match(await taskDb.handleFlameTask(owner,parseTask('My tasks')),/Your open tasks/)
  assert.deepEqual(taskQuery.at(-1).params,[owner])
  assert.match(taskQuery.at(-1).sql,/WHERE user_id=.*state='open'/)
  assert.match(await taskDb.handleFlameTask(owner,parseTask('Complete task #abcdef123456')),/Marked #abcdef123456 completed/)
  assert.deepEqual(taskQuery.at(-1).params,['completed',owner,'abcdef123456'])
  taskRows=[]
  assert.match(await taskDb.handleFlameTask(owner,parseTask('Cancel task #abcdef123456')),/No open task/)
  assert.match(taskQuery.at(-1).sql,/WHERE user_id=.*number=.*state='open'/)
  console.log('Flame private task commands and account scope verified')
})().catch(error=>{console.error(error);process.exitCode=1})

assert.match(f.personalFlameNativeReply('Hello Echo',[],'client'),/Dream Lovely/)
assert.match(f.personalFlameNativeReply('Who are you?',[],'bridger'),/I am Echo/)
assert.match(f.personalFlameNativeReply('Draft my first message',[],'bridger'),/Not sent/)
assert.match(f.personalFlameNativeReply('Draft a TikTok post',[],'bridger'),/Not published/)
assert.equal(f.personalFlameNativeReply('draft my first message',[],'client'),null)
assert(flameUI.includes('data-weave-echo-workspace="inline"')&&flameUI.includes('Message Echo'))
assert(flameUI.includes("role==='bridger'&&flameOperationIntent(message)?.kind==='claim_daily_prospect'"))

assert.match(f.personalFlameListeningReply('Hi',[]).text,/What’s on your mind/)
assert.match(f.personalFlameListeningReply('I just want to talk',[]).text,/don’t have to start with a task/)
assert.match(f.personalFlameListeningReply('reflect: I learned to draw',[]).text,/Reflection started/)
const workText={role:'user',mode:'model',content:'work context'}
const personalText={role:'user',mode:'model',content:'personal context',conversationOnly:true}
const nativeText={role:'user',mode:'native',content:'not approved for the model',conversationOnly:true}
assert.deepEqual(Array.from(f.personalFlameModelContext([workText,personalText,nativeText],'new',true),m=>m.content),['personal context','new'])
assert.deepEqual(Array.from(f.personalFlameModelContext([workText,personalText,nativeText],'new'),m=>m.content),['work context','new'])
