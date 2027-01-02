const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')

const source=read('lib/echo-immediate.ts')
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const runtime={exports:{}}
vm.runInNewContext(compiled,{exports:runtime.exports},{filename:'lib/echo-immediate.ts'})
const {buildImmediateEchoResult}=runtime.exports
const blank={recentActivityCount:0,lastActivityType:null,lastActivityAt:null,unreadNotifications:0}
const expected={
  admin:'/admin/control-center',
  agent:'/agent/work',
  bridger:'/bridger/bridge-ai',
  client:'/client/system-switch',
  legion:'/weave/lifestyles/legion',
}
for(const [role,href] of Object.entries(expected)){
  const immediate=buildImmediateEchoResult(role,blank,new Date('2026-10-22T00:00:00Z'))
  assert.ok(immediate.nextMovements.some(move=>move.href===href),role+' receives a real role-specific operating route')
  assert.match(immediate.explanation,/No Echo activity/)
  assert.ok(!immediate.headline.toLowerCase().includes('sale'), 'No fake sales or conversion claims')
}
const urgent=buildImmediateEchoResult('agent',{...blank,unreadNotifications:2})
assert.match(urgent.headline,/2 unread WEAVE notifications/)
assert.match(urgent.explanation,/notification bell/)
const worked=buildImmediateEchoResult('bridger',{...blank,recentActivityCount:3})
assert.match(worked.explanation,/3 recorded activities/)
assert.equal(buildImmediateEchoResult('client',{...blank,unreadNotifications:null}).signals.unreadNotifications,null)

const api=read('app/api/echo/insights/route.ts')
const db=read('lib/echo-db.ts')
const client=read('app/(app)/echo/page.tsx')
const ingest=read('app/api/echo/ingest/route.ts')
const nav=read('lib/weave-role-districts.ts')
const model=read('lib/echo-model.ts')
assert.match(api,/buildImmediateEchoResult\(authUser.role,signals\)/,'Immediate guidance comes from authenticated position')
assert.match(api,/createEchoIdentity\(authUser.id\)/,'A registered user does not wait for Echo activation')
assert.match(api,/analysisStatus:'no_recorded_activity'/,'No-activity analysis returns useful guidance')
assert.match(db,/WHERE user_id=\$\{userId\}::uuid AND is_read=false/,'Read only the account notifications')
assert.match(db,/WHERE echo_id=\$\{echoId\}::uuid AND occurred_at>=now\(\)-interval '7 days'/,'Read current account activity')
assert.match(client,/data-echo-immediate="ready"/,'Results appear without Analyze button')
assert.match(client,/Refresh now/,'User can refresh right away')
assert.match(ingest,/createEchoIdentity\(authUser.id\)/,'Connected clients can ingest without advance activation')
assert.ok((nav.match(/href:'\/echo'/g)||[]).length>=4,'All four core departments expose Echo')
// Native analysis no longer starts an optional provider request or timeout.
// Exercise real bounded activity aggregation, not a retired implementation detail.
const nativeModel={exports:{}}
let transportAttempts=0
const refuse=()=>{transportAttempts++;throw Error('Outside inference or transport must not run')}
vm.runInNewContext(ts.transpileModule(model,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports:nativeModel.exports,fetch:refuse,require:refuse},{filename:'lib/echo-model.ts'})
;(async()=>{
 const {runEchoAnalysis}=nativeModel.exports
 const records=[{id:1,content:'PRIVATE_ACTIVITY',metadata:{secret:'PRIVATE_METADATA'}},{id:1},{id:2},{id:0},{id:-1},{id:1.5},{id:NaN}]
 const insight=await runEchoAnalysis(records,'bridger')
 assert.equal(insight.length,1)
 assert.equal(insight[0].summary,'2 recorded activities were available for this local review.')
 assert.deepEqual(Array.from(insight[0].evidenceIds),[1,2])
 assert.equal(insight[0].evidenceType,'fact')
 assert.match(insight[0].recommendedAction,/actual consent/)
 assert.doesNotMatch(JSON.stringify(insight),/PRIVATE_ACTIVITY|PRIVATE_METADATA/)
 assert.equal((await runEchoAnalysis([],'client')).length,0)
 const bounded=await runEchoAnalysis(Array.from({length:350},(_,i)=>({id:i+1})),'agent')
 assert.equal(bounded[0].evidenceIds.length,300)
 assert.match(bounded[0].recommendedAction,/stock, assignments and settlement evidence/)
 assert.equal(transportAttempts,0)
 console.log('PASS: Immediate private Echo for all WEAVE roles and zero-history accounts; bounded native activity analysis without provider traffic')
})().catch(error=>{console.error(error);process.exitCode=1})
