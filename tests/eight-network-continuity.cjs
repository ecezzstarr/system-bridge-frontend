const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const test=require('node:test')
const source=fs.readFileSync('lib/eight-network-continuity.ts','utf8')
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const exportsObject={}
vm.runInNewContext(code,{exports:exportsObject,require:(name)=>{assert.equal(name,'@/lib/weave-hosting-continuity');return {hostingContinuityEvidence:async()=>{throw Error('offline')}}}})
const {readEightNetworkContinuity,networkContinuityIntent,networkBudgetReply}=exportsObject
test('native intent explicit; mutations, advanced prompts and URL injection excluded',()=>{
 for(const command of ['check network continuity','Please inspect our server connectivity status?','show internet connection'])assert.equal(networkContinuityIntent(command),true)
 for(const command of ['recharge Airtel','switch network continuity','check network continuity https://other.test','advanced: check network continuity'])assert.equal(networkContinuityIntent(command),false)
})
test('HTTP 200 cannot claim host telemetry or automatic changes',async()=>{
 const text=await readEightNetworkContinuity(async()=>({mode:'live',checkedAt:'2026-12-28T10:00:00Z',live:{state:'ready',status:200,sha:'a'.repeat(40),checks:{database:true,accounts:true,media:true}},independent:{state:'live'}}))
 assert.match(text,/ready on this public probe · HTTP 200/)
 assert.match(text,new RegExp('Public release SHA: '+'a'.repeat(40)))
 assert.match(text,/database passed; accounts passed; media passed/)
 assert.match(text,/File Folder readiness is not assessed/)
 assert.match(text,/remaining allowance, power and failover: not measured/)
 assert.match(text,/cannot purchase data, switch networks/)
 assert.match(text,/No network or payment settings changed/)
})
test('530 fallback and failure distinguish unknown, never infer carrier shutdown',async()=>{
 const fallback=await readEightNetworkContinuity(async()=>({mode:'public_only',checkedAt:'2026-12-28T10:00:00Z',live:{state:'unavailable',status:530},independent:{state:'live'}}))
 assert.match(fallback,/HTTP 530/)
 assert.match(fallback,/Public release SHA: not verified/)
 assert.match(fallback,/database not reported; accounts not reported; media not reported/)
 const blocked=await readEightNetworkContinuity(async()=>({mode:'partial',checkedAt:'2026-12-28T10:00:00Z',live:{state:'blocked',status:503,sha:'invalid',checks:{database:false,accounts:true,media:null}},independent:{state:'live'}}))
 assert.match(blocked,/database blocked; accounts passed; media not reported/)
 assert.match(blocked,/Public release SHA: not verified/)
 assert.match(fallback,/Public information fallback only/)
 assert.match(await readEightNetworkContinuity(),/Public application: not verified/)
})
test('budget uses measured usage and headroom only',()=>{
 const text=networkBudgetReply('estimate network data 2 GB over 24 hours, 30 days')
 assert.match(text,/Projected 30 days: 60 GB/)
 assert.match(text,/25% extra headroom: 75 GB/)
 assert.match(text,/not carrier balance/)
 assert.match(networkBudgetReply('estimate network data 2 GB over 0 hours, 30 days'),/positive measured/)
 assert.match(networkBudgetReply('estimate network data 0 GB over 24 hours, 30 days'),/positive measured/)
 assert.equal(networkBudgetReply('buy 30GB'),null)
})
test('Eight route keeps exact native command after appointed authorization and before history writes',()=>{
 const route=fs.readFileSync('app/api/eight/dev/route.ts','utf8')
 const consoleSource=fs.readFileSync('components/eight-primary-console.tsx','utf8')
 assert.ok(consoleSource.includes("fetch('/api/eight/dev',{method:'POST'")&&consoleSource.includes('approvedExternal:true}:{command}'))
 const post=route.slice(route.indexOf('export async function POST'))
 const gate=post.indexOf('Appointed Code Workshop operator required')
 const instrument=post.indexOf('networkBudgetReply(command)')
 assert.ok(gate>=0&&gate<instrument&&instrument<post.indexOf('await ensureEightHistory()'))
 assert.match(post.slice(gate,instrument),/if\(!assisted&&/)
})

test('actual Eight POST returns private native observation only to appointed operator',async()=>{
 let actor=null,appointment=false,probes=0,originReads=0
 const route=fs.readFileSync('app/api/eight/dev/route.ts','utf8')
 const transpiled=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const routeExports={}
 const dependencies={
  'next/server':{NextResponse:Response},
  '@google-cloud/vertexai':{VertexAI:class{getGenerativeModel(){throw Error('External model prohibited')}}},
  '@/lib/auth-api':{getAuthUser:async()=>actor},
  '@/lib/eight-workshop-directory':{eightWorkshopGuide:()=>null},
  '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:appointment,session:{user:{id:'operator'}}})},
  '@/lib/weave-laptop-worker':{eightReadOriginEvidence:async who=>{assert.equal(who,'operator');originReads++;return 'Fixture: local ready and canonical unavailable'}},
  '@/lib/eight-network-continuity':{...exportsObject,readEightNetworkContinuity:async(_,readOrigin)=>{probes++;return readEightNetworkContinuity(async()=>({mode:'partial',checkedAt:'2026-12-28T10:00:00Z',live:{state:'unavailable',status:530},independent:{state:'live'}}),readOrigin)}},
  '@/lib/db':{sql:()=>{throw Error('A native observation must not touch DB')}},
 }
 vm.runInNewContext(transpiled,{exports:routeExports,require:key=>dependencies[key]??{},process:{env:{}},console,Response})
 const ask=command=>routeExports.POST({json:async()=>({command})})
 assert.equal((await ask('Check network continuity')).status,403)
 actor={id:'operator',role:'client'}
 assert.equal((await ask('Check network continuity')).status,403)
 actor={id:'operator',role:'admin'}
 assert.equal((await ask('Check network continuity')).status,403)
 appointment=true
 actor={id:'different',role:'admin'}
 assert.equal((await ask('Check network continuity')).status,403)
 actor={id:'operator',role:'admin'}
 const approved=await ask('Check network continuity')
 assert.equal(approved.status,200)
 assert.equal(approved.headers.get('cache-control'),'private, no-store')
 const report=(await approved.json()).message
 assert.match(report,/HTTP 530/)
 assert.match(report,/Fixture: local ready and canonical unavailable/)
 assert.equal(originReads,1)
 assert.equal(probes,1)
 const budget=await ask('estimate network data 2 GB over 24 hours, 30 days')
 assert.match((await budget.json()).message,/75 GB/)
 assert.equal(probes,1)
})
