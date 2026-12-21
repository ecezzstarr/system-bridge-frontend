'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const {recoveryStatus}=require('../selfhost/weave-recovery-status.cjs')
const current='c'.repeat(40),previous='b'.repeat(40)
const allowed=['http://127.0.0.1:31920/api/health/ready','https://weavingsystem.online/api/health/ready']
const record=(releaseSha=current,checks={database:true,accounts:true,media:true})=>{
 const success=Object.values(checks).every(Boolean)
 return Response.json({status:success?'ready':'blocked',releaseSha,checks,untrusted:'NEVER IN EVIDENCE'},{status:success?200:503})
}
const probe=(local,remote,seen=[])=>recoveryStatus(async(url,opts)=>{
 assert.equal(opts.redirect,'manual')
 assert.equal(opts.cache,'no-store')
 assert(allowed.includes(url))
 seen.push(url)
 const create=url===allowed[0]?local:remote
 return create()
},new Date('2026-12-21T16:00:00.000Z'))

test('only fixed readiness paths are queried, and healthy is not a schema verdict',async()=>{
 const called=[]
 const r=await probe(()=>record(),()=>record(),called)
 assert.deepEqual(called,allowed)
 assert.equal(r.status,'paths_ready')
 assert.match(r.next,/does not certify the schema or release approval/)
 assert.doesNotMatch(JSON.stringify(r),/NEVER IN EVIDENCE/)
})
test('local dependency failure is different from a down listener',async()=>{
 const blocked=await probe(()=>record(current,{database:false,accounts:false,media:true}),()=>record())
 assert.equal(blocked.status,'laptop_dependency_blocked')
 assert.deepEqual(blocked.loopback.checks,{database:false,accounts:false,media:true})
 const down=await probe(()=>{throw Error('do not expose local error')},()=>record())
 assert.equal(down.status,'laptop_app_unverified')
 assert.doesNotMatch(JSON.stringify(down),/do not expose/)
})
test('a redirected public brochure or non-readiness HTML does not pass',async()=>{
 const redirect=await probe(()=>record(),()=>new Response('',{status:302,headers:{location:'https://public.weavingsystem.online/'}}))
 assert.equal(redirect.status,'public_route_unverified')
 assert.equal(redirect.canonical.httpStatus,302)
 const html=await probe(()=>record(),()=>new Response('<h1>Healthy</h1>',{headers:{'content-type':'text/html'}}))
 assert.equal(html.status,'public_route_unverified')
})
test('a mismatched SHA or malformed readiness cannot recommend a cutover',async()=>{
 assert.equal((await probe(()=>record(),()=>record(previous))).status,'release_mismatch')
 const lying=await probe(()=>record(),()=>Response.json({status:'ready',releaseSha:current,checks:{database:false,accounts:true,media:true}}))
 assert.equal(lying.status,'public_route_unverified')
})
