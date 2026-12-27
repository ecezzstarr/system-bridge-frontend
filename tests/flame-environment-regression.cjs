const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8'),e={}
const phone={}
vm.runInNewContext(ts.transpileModule(read('lib/weave-phone-setup.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:phone})
const directory=[{title:'Prospect Market',href:'/weave/market/prospects',nextStep:'Review candidate',requirements:'Bridger'}]
vm.runInNewContext(ts.transpileModule(read('lib/flame-environment.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:e,require:name=>name==='@/lib/weave-phone-setup'?phone:({getWeaveSearchDirectory:role=>role==='bridger'?directory:[],isWeaveSearchRole:role=>['bridger','agent'].includes(role),searchWeaveActions:role=>role==='bridger'?directory:[]})})
assert.equal(e.flameOperationIntent('claim my daily free prospect').kind,'claim_daily_prospect')
assert.equal(e.flameOperationIntent('how do I claim a free prospect').kind,'navigate')
assert.equal(e.flameOperationIntent('how do I claim a free prospect').auto,false)
assert.equal(e.flameOperationIntent('Could you claim my daily free prospect please?').kind,'claim_daily_prospect')
assert.equal(e.flameOperationIntent('check production status').kind,'check_release')
assert.equal(e.flameOperationIntent('do it'),null)
assert.equal(e.flameOperationIntent('do not claim my free prospect'),null)
assert.equal(e.flameNavigate('bridger','Prospect Market',true).navigate,'/weave/market/prospects')
assert.equal(e.flameNavigate('bridger','prospect',true).navigate,undefined)
assert.equal(e.flameNavigate('agent','Prospect Market',true).state,'blocked')
const runtime=read('lib/flame-environment-runtime.ts'),route=read('app/api/personal-flame/route.ts')
assert(runtime.includes('await claimDailyProspect(request)')&&runtime.includes('role===\'bridger\'')&&runtime.includes('No message was sent'))
assert(route.includes('runFlameEnvironment(request,user.role,operationMessage)'))
assert(read('components/personal-flame.tsx').includes('router.push(href)'))
assert(!read('app/layout.tsx').includes('PersonalFlameHost'))
assert(read('app/(app)/flame/page.tsx').includes('FlamePrimaryWorkspace'))
assert(runtime.includes('if(previewOnly)return'))
assert(route.includes('body?.previewOnly===true'))
assert(read('components/personal-flame.tsx').includes('await execute(value)'))
assert(read('components/personal-flame.tsx').includes("b.movement?.kind==='navigation'"))
assert(!read('components/personal-flame.tsx').includes('role="dialog"'))
assert(read('components/bridger/daily-prospect-claim.tsx').includes('weave:flame-workshop-confirmed'))
console.log('Flame environment native navigation and execution contract passed')

const prior=e.flameNavigate('bridger','Prospect Market',false)
assert.equal(e.flameFollowupDirection('bridger','open it',prior),'open /weave/market/prospects')
assert.equal(e.flameFollowupDirection('agent','open it',prior),null)
assert.equal(e.flameFollowupDirection('bridger','do it',prior),null)

const handoff={}
vm.runInNewContext(ts.transpileModule(read('lib/flame-workshop-handoff.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:handoff})
handoff.scopeHandoff('alice:bridger')
handoff.setFlameDraft('alice:bridger','continue my work')
assert.equal(handoff.getFlameDraft('alice:bridger'),'continue my work')
assert.equal(handoff.getFlameDraft('bob:agent'),'')
handoff.scopeHandoff('bob:agent')
assert.equal(handoff.getFlameDraft('alice:bridger'),'')
handoff.setFlameDraft('alice:bridger','late request')
assert.equal(handoff.getFlameDraft('bob:agent'),'')
handoff.setFlameDraft('bob:agent','new instruction')
handoff.scopeHandoff(null)
assert.equal(handoff.getFlameDraft('bob:agent'),'')

const infrastructure={}
vm.runInNewContext(ts.transpileModule(read('lib/file-folder-productive-infrastructure.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:infrastructure})
const summarize=infrastructure.deriveProductiveInfrastructure
assert.equal(summarize(null),null)
assert.equal(summarize({systems:[]}),null)
const empty=summarize({systems:[],builds:[],customerDoor:null})
assert.equal(empty.activeSystems,0)
assert.equal(empty.activeConnections,null)
assert.equal(empty.recordedOrders,null)
assert.equal(empty.doorState,'not recorded')
const report=summarize({
 systems:[{status:'active',system_type:'customer_door'},{status:'active',system_type:'commerce_storefront'},{status:'inactive'}],
 builds:[{status:'building'},{status:'funding_gate'},{status:'complete'}],
 moduleConnections:[{status:'active'},{status:'configured_pending_runtime_adapter'},{status:'disabled'}],
 moduleRuntimeEvents:[{status:'received'}],
 customerDoor:{enabled:true,formation_status:'selling',active_offer_count:2,order_count:'3'}
})
assert.equal(report.activeSystems,2)
assert.equal(report.productiveSystems,1)
assert.equal(report.formingBuilds,1)
assert.equal(report.fundingGatedBuilds,1)
assert.equal(report.activeConnections,1)
assert.equal(report.pendingConnections,1)
assert.equal(report.recentRuntimeEvents,1)
assert.equal(report.recordedOrders,3)
assert.equal(report.doorState,'selling enabled')
assert.equal(summarize({systems:[],builds:[],customerDoor:{enabled:false,formation_status:'selling',order_count:-1}}).doorState,'disabled')
assert.equal(summarize({systems:[],builds:[],customerDoor:{order_count:-1}}).recordedOrders,null)
assert.match(infrastructure.describeProductiveInfrastructure(report),/not proof of service health, payment, fulfillment or profit/)
assert(runtime.includes('describeProductiveInfrastructure(infrastructure)'))
assert(read('components/system-switch/file-folder-open-world.tsx').includes('deriveProductiveInfrastructure(world)'))
console.log('Productive infrastructure projection and economic evidence boundaries passed')

assert.equal(e.flameOperationIntent('check my website status').kind,'check_website_hosting')
assert.equal(e.flameOperationIntent('is my member portal open?').kind,'check_website_hosting')
assert.equal(e.flameOperationIntent('publish my website'),null)
assert(read('components/personal-flame.tsx').includes("nativeKind==='check_website_hosting'"),'Client can inspect website in chat without mandatory navigation')
assert.equal(e.flameOperationIntent('check customer door').kind,'check_customer_door')
assert.equal(e.flameOperationIntent('Could you inspect my module connections please?').kind,'check_module_connections')
assert.equal(e.flameOperationIntent('show my system work queues').kind,'check_system_work')
assert.equal(e.flameOperationIntent('do not check customer door'),null)
assert.equal(e.flameOperationIntent('how do I check my customer door').kind,'navigate')
assert(runtime.includes("intent.kind==='check_customer_door'")&&runtime.includes("intent.kind==='check_module_connections'")&&runtime.includes("intent.kind==='check_system_work'"))
const curriculum={}
vm.runInNewContext(ts.transpileModule(read('lib/flame-operational-curriculum.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:curriculum})
assert.throws(()=>curriculum.approvedOperationalCurriculum(false))
const approved=curriculum.approvedOperationalCurriculum(true).trim().split('\n').map(JSON.parse)
assert.equal(approved.length,38)
assert.equal(new Set(approved.map(r=>r.source_id)).size,approved.length)
assert.equal(approved.filter(r=>r.split==='validation').length,12)
assert.equal(new Set(approved.map(r=>r.messages[0].content.toLowerCase().trim())).size,approved.length)
const roles=['eight','echo','river']
for (const role of roles) {
 const cases=approved.filter(r=>r.source_id.startsWith('weave-flame-role-practice-v2:'+role+':'))
 assert.equal(cases.filter(r=>r.split==='train').length,4)
 assert.equal(cases.filter(r=>r.split==='validation').length,2)
}
const probesText=read('flame-model/evaluate.py')
for (const name of ["eight_exact_main","eight_scope_correction","echo_staff_recovery","echo_fulfillment_evidence","river_unavailable_host","river_independent_roles"]) {
 assert(probesText.includes('"name":"'+name+'"'))
}
for (const row of approved) assert(!probesText.includes(JSON.stringify(row.messages[0].content)))
assert(probesText.includes('"release_approved":False'))
for(const row of approved){
 assert.equal(row.approved,true)
 assert.equal(row.messages[0].role,'user')
 assert.equal(row.messages[1].role,'assistant')
 assert(Buffer.byteLength(row.messages[1].content,'utf8')<=480)
}
assert(read('components/flame-training-workshop.tsx').includes('approvedOperationalCurriculum(curriculumReviewed)'))
assert(read('flame-model/evaluate.py').includes('configured_connection'))

const naturalQuestions=[
 ['Can you help me build a website for my customers?','website_setup'],
 ['Echo, how do I make a business website?','website_setup'],
 ['I want to create a platform where people can register','website_setup'],
 ['Could you see whether my website is live?','check_website_hosting'],
 ['Echo, can you tell me if my website is published?','check_website_hosting'],
 ['Is my website live?','check_website_hosting'],
 ['Has my website been published?','check_website_hosting'],
 ['What is my website hosting status?','check_website_hosting'],
 ['How many customer door orders are recorded?','check_customer_door'],
 ['What is the status of my customer door?','check_customer_door'],
 ['Which modules are connected?','check_module_connections'],
 ['How many module connections are active?','check_module_connections'],
 ['What are my system connections?','check_module_connections'],
 ['Could you tell me if I already collected my free prospect?','check_daily_prospect'],
 ['Have I already claimed my daily free prospect?','check_daily_prospect'],
 ['Check my website status','check_website_hosting'],
 ['Check my Customer Door orders','check_customer_door'],
 ['Review my system connections','check_module_connections'],
 ['Help me host my own website','website_setup'],
 ['What orders have my customers placed today?','check_customer_orders_day'],
 ['Which parts are installed in my business system?','check_installed_parts'],
]
const boundary=[
 'publish my website','check my website and publish it','do not check my website','can you buy a domain for my website?',
 'save my private website draft and publish','pay supplier','send payment','claim my free prospect and notify clients',
 'show me someone else’s orders','how much money did my customers pay today?',
 'can you tell me whether another client’s website is published?','do not claim my free prospect',
 'I want my customers to pay their fees automatically','Could you save this website draft and charge my wallet?',
 'open it','do it','I want to publish a website and buy parts','is my website live and can you publish it?',
 'Could you check the release and restart the laptop?','Tell me my customer door orders for December 27',
 'How do I claim a free prospect?', 'Do not save my private website draft: A | B | C | platform'
]

for(const [phrase,kind] of naturalQuestions)assert.equal(e.flameOperationIntent(phrase)?.kind,kind,phrase)
for(const phrase of boundary)assert(!['claim_daily_prospect','save_website_draft','check_customer_orders_day','check_installed_parts'].includes(e.flameOperationIntent(phrase)?.kind),phrase)
console.log('Natural-language read-only phrases and mutation boundaries passed')
