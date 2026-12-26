const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {NextRequest,NextResponse}=require('next/server')
function load(path,deps,date=Date){
 const exports={}
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,
   {exports,Date:date,Intl,console,require:id=>{if(!(id in deps))throw Error(id);return deps[id]}},{filename:path})
 return exports
}
const dates=load('lib/company-loop-two.ts',{})
const periods=load('lib/weave-world-collaboration-period.ts',{'./company-loop-two':dates})
const now=stamp=>new Date(stamp)
assert.equal(periods.getWorldCollaborationPeriod(now('2026-11-30T23:59:59+01:00'),true).key,'flame-event-01')
assert.equal(periods.getWorldCollaborationPeriod(now('2026-12-01T00:00:00+01:00'),true).key,'flame-event-02')
assert.equal(periods.getWorldCollaborationPeriod(now('2027-01-15T10:00:00+01:00'),false).key,'flame-event-02')
assert.equal(periods.getWorldCollaborationPeriod(now('2027-02-28T23:59:59.999+01:00'),false).key,'flame-event-02')
assert.equal(periods.getWorldCollaborationPeriod(now('2027-03-01T00:00:00+01:00'),false),null)
assert.equal(periods.getWorldCollaborationPeriod(now('2027-03-01T00:00:00+01:00'),true),null,'Stale Burning River status cannot reopen new formation at Loop 3')
const id=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0')
const owner=id(1),partner=id(2),ownerDomain=id(3),partnerDomain=id(4),connection=id(5)
const captures=[]
let legacyLookups=0
class January extends Date{constructor(...args){super(...(args.length?args:['2027-01-15T10:00:00+01:00']))}}
const sql=async(parts,...args)=>{
 const key=parts.join('?')
 captures.push({key,args})
 if(key.includes('WHERE d.client_id='))return [{id:ownerDomain,client_id:owner,world_slot:1,owner_name:'QA',tier:'standard',collaboration_open:true}]
 if(key.includes('d.collaboration_open=true'))return [{id:partnerDomain,client_id:partner}]
 if(key.includes('requested_by='))return [{total:0}]
 if(key.includes('INSERT INTO weave_open_world_connections'))return [{id:connection,status:'pending'}]
 if(key.includes('SELECT c.id,c.loop_key'))return [{id:connection,loop_key:'flame-event-01',domain_a:ownerDomain,domain_b:partnerDomain,requested_by:ownerDomain,status:'accepted'}]
 if(key.includes('SELECT p.id')||key.includes('SELECT b.id,b.title'))return []
 throw Error(key)
}
const notifications=[]
const route=load('app/api/client/company-loop-connections/route.ts',{
 'next/server':{NextRequest,NextResponse},
 '@/lib/auth-api':{getAuthUser:async()=>({id:owner,role:'client'})},
 '@/lib/client-business-store':{getBusinessDb:()=>sql},
 '@/lib/client-vault':{resolveClientToken:async()=>null},
 '@/lib/weave-open-world-store':{ensureWeaveOpenWorldSchema:async()=>{}},
 '@/lib/weave-event':{resolveEventStatus:()=> 'closed'},
 '@/lib/weave-event-store':{getFlameEvent:async()=>{legacyLookups++;throw Error('Burning River closed; legacy read unavailable')}},
 '@/lib/weave-world-collaboration-period':periods,
 '@/lib/deposit-notifications':{notifyUser:async(...args)=>notifications.push(args)},
},January)
const path='https://weave.example/api/client/company-loop-connections'
;(async()=>{
 const response=await route.POST(new NextRequest(path,{method:'POST',body:JSON.stringify({action:'request_connection',targetDomainId:partnerDomain})}))
 assert.equal(response.status,201)
 assert.equal(legacyLookups,0,'The active Country Formation does not depend on the legacy event read')
 const write=captures.find(x=>x.key.includes('INSERT INTO weave_open_world_connections'))
 assert.equal(write.args[0],'flame-event-02','New invitations are attributed to Country Formation')
 assert.deepEqual(Array.from(write.args.find(Array.isArray)),['flame-event-01','flame-event-02'])
 assert.match(notifications[0][1].title,/Country Formation/)
 const ownerView=await (await route.GET(new NextRequest(path))).json()
 assert.equal(ownerView.loop,'flame-event-02')
 assert.equal(ownerView.connections[0].loop,'flame-event-01','Existing connections keep their identity and remain accessible')
 assert.doesNotMatch(JSON.stringify(ownerView),new RegExp(partner),'No private partner owner ID')
 console.log('PASS: active Country Formation after Burning River closure, prior connection continuity, boundary dates, and owner scope')
})().catch(error=>{console.error(error);process.exitCode=1})
