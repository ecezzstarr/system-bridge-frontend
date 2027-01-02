import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const target='a'.repeat(40), prior='b'.repeat(40)
const operator='11111111-1111-4111-8111-111111111111'
const jobId='22222222-2222-4222-8222-222222222222'
const confirmation={jobId,operator}
const pkg={status:'ready',runId:5,artifactId:7,artifactName:'weave-windows-candidate-'+target,
 artifactDigest:'sha256:'+'c'.repeat(64)}
const liveAt=(sha)=>Response.json({status:'ready',releaseSha:sha,checks:{database:true,accounts:true,media:true,fileFolders:true}})
function harness({enabled=true,windows=true,active=prior,publicResponse=()=>liveAt(target)}={}){
 const source=readFileSync(new URL('../lib/weave-windows-release.ts',import.meta.url),'utf8')
 const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const env={WEAVE_RELEASE_SHA:active,WEAVE_WINDOWS_RELEASE_LEDGER:enabled?'1':'0'}
 const calls=[]
 let row=null,currentPackage=pkg
 const sql=async(strings,...args)=>{
  const query=strings.join('?')
  calls.push({query,args})
  if(query.includes('INSERT INTO')){row={id:jobId,target_sha:args[1],previous_sha:args[2],status:'queued',details:JSON.parse(args[4])};return [row]}
  if(query.includes('SELECT target_sha,previous_sha,details'))return row?.status==='queued'&&row.target_sha===args[2]&&row.previous_sha!==args[3]?[row]:[]
  if(query.includes('SELECT target_sha,details'))return row?.status==='queued'&&row.previous_sha===args[2]?[row]:[]
  if(query.includes('SELECT target_sha,status'))return ['running','healthy'].includes(row?.status)?[row]:[]
  if(query.includes('SELECT previous_sha,status'))return row?.status==='running'?[row]:[]
  if(query.includes("status='running',started_at")){row={...row,status:'running'};return [row]}
  if(query.includes("status='healthy',resolved_sha")){
   if(query.includes('reconciledLive')){
    if(row?.status!=='queued'||row.target_sha!==args[4]||row.previous_sha!==args[5]||JSON.stringify(row.details)!==args[6])return []
    row={...row,resolved_sha:args[0],status:'healthy',details:{...row.details,reconciledLive:true,verifiedBy:args[1]}}
    return [row]
   }
   row={...row,resolved_sha:args[0],status:'healthy'};return [row]
  }
  if(query.includes("status='rolled_back',resolved_sha")){row={...row,resolved_sha:args[0],status:'rolled_back'};return [row]}
  if(query.includes("status='cancelled',finished_at")){if(row?.status!=='queued'||row.previous_sha!==args[3]||row.target_sha===args[4])return [];row={...row,status:'cancelled'};return [row]}
  if(query.includes('SELECT id,server_key')) return row?[row]:[]
  throw Error(query)
 }
 const imports={
  '@/lib/db':{sql},
  '@/lib/weave-release-workshop':{
   ensureReleaseWorkshopSchema:async()=>{},fullReleaseSha:x=>typeof x==='string'&&/^[0-9a-f]{40}$/i.test(x),isWindowsReleaseHost:()=>windows,
  },
  '@/lib/weave-github-release':{inspectWindowsReleasePackage:async sha=>{assert.equal(sha,target);return currentPackage}},
 }
 const exports={}
 vm.runInNewContext(out,{
  exports,process:{env},AbortSignal,
  fetch:async(url,opts)=>{
   assert.equal(url,'https://weavingsystem.online/api/health/ready')
   assert.equal(opts.redirect,'manual')
   assert.equal(opts.credentials,'omit')
   assert.equal(opts.headers,undefined)
   return publicResponse()
  },
  require:(n)=>imports[n],
 })
 return {api:exports,env,calls,changePackage:p=>{currentPackage=p},getRow:()=>row,setRow:r=>{row=r}}
}

test('Windows approval requires opt-in, explicit authorization, exact eligible package and an existing previous release',async()=>{
 for(const config of [{enabled:false},{windows:false}]){
  const h=harness(config)
  assert.equal((await h.api.readWindowsReleaseApprovals()).length,0)
  await assert.rejects(h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'}),/not enabled/)
  assert.equal(h.calls.length,0)
 }
 const h=harness()
 await assert.rejects(h.api.approveWindowsRelease({sha:target,operator,confirmation:'DEPLOY'}),/Type RELEASE/)
 await assert.rejects(h.api.approveWindowsRelease({sha:'main',operator,confirmation:'RELEASE'}),/full checked/)
 h.changePackage({status:'artifact_missing'})
 await assert.rejects(h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'}),/verified Windows package/)
 assert.equal(h.calls.length,0)
 h.changePackage(pkg)
 const request=await h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'})
 assert.equal(request.status,'queued')
 assert.equal(request.target_sha,target)
 assert.equal(request.details.artifactId,7)
 assert.equal(request.details.artifactDigest,pkg.artifactDigest)
 await assert.rejects(h.api.verifyWindowsCutover({...confirmation,confirmation:'VERIFY'}),/not running the approved/)
})

test('cutover checks the approved artifact again; only exact live checks can close a recorded cutover',async()=>{
 const h=harness()
 await h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'})
 h.changePackage({...pkg,artifactId:8})
 await assert.rejects(h.api.beginWindowsCutover({...confirmation,confirmation:'BEGIN CUTOVER'}),/changed or expired/)
 h.changePackage(pkg)
 assert.equal((await h.api.beginWindowsCutover({...confirmation,confirmation:'BEGIN CUTOVER'})).status,'running')
 await assert.rejects(h.api.cancelWindowsApproval({...confirmation,confirmation:'CANCEL'}),/unused/)
 await assert.rejects(h.api.verifyWindowsCutover({...confirmation,confirmation:'VERIFY'}),/not running the approved/)
 h.env.WEAVE_RELEASE_SHA=target
 const result=await h.api.verifyWindowsCutover({...confirmation,confirmation:'VERIFY'})
 assert.equal(result.status,'healthy')
 assert.equal(result.resolved_sha,target)
})

test('a Pages redirect or incomplete health cannot verify the target',async()=>{
 const h=harness()
 for(const response of [()=>Response.redirect('https://weave-of-presence-public.pages.dev/',307),
  ()=>liveAt(prior),
  ()=>Response.json({status:'ready',releaseSha:target,checks:{database:true,accounts:true,media:true}}),
  ()=>Response.json({status:'ready',releaseSha:target,checks:{database:true,accounts:true,media:true,fileFolders:false}}),

  ()=>Response.json({status:'ready',releaseSha:target,checks:{database:true,accounts:false,media:true,fileFolders:true}})]) {
  await assert.rejects(h.api.assertWindowsPublicRelease(target,async()=>response()),/readiness|not ready/)
 }
 await h.api.assertWindowsPublicRelease(target,async()=>liveAt(target))
})

test('a queued but exactly live approval can be explicitly reconciled, never cancelled or faked as a prior handoff',async()=>{
 const h=harness()
 await h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'})
 const request={...confirmation,targetSha:target,confirmation:'RECONCILE LIVE'}
 await assert.rejects(h.api.reconcileWindowsLiveApproval(request),/equal the running laptop release/)
 h.env.WEAVE_RELEASE_SHA=target
 await assert.rejects(h.api.beginWindowsCutover({...confirmation,confirmation:'BEGIN CUTOVER'}),/No matching approval/)
 await assert.rejects(h.api.cancelWindowsApproval({...confirmation,confirmation:'CANCEL'}),/unused/)
 await assert.rejects(h.api.verifyWindowsCutover({...confirmation,confirmation:'VERIFY'}),/not running the approved/)
 await assert.rejects(h.api.reconcileWindowsLiveApproval({...request,confirmation:'VERIFY'}),/explicitly/)
 await assert.rejects(h.api.reconcileWindowsLiveApproval({...request,targetSha:prior}),/equal the running/)
 const original=h.getRow()
 h.setRow({...original,details:{...original.details,artifactDigest:undefined}})
 await assert.rejects(h.api.reconcileWindowsLiveApproval(request),/pinned package digest/)
 h.setRow(original)
 // Main/package status may have advanced or the artifact expired; the existing immutable approval is the evidence.
 h.changePackage({status:'artifact_missing'})
 const result=await h.api.reconcileWindowsLiveApproval(request)
 assert.equal(result.status,'healthy');assert.equal(result.resolved_sha,target)
 assert.equal(result.details.reconciledLive,true);assert.equal(result.details.verifiedBy,operator)
 const write=h.calls.find(x=>x.query.includes('reconciledLive'))
 assert.match(write.query,/started_at IS NULL/);assert.doesNotMatch(write.query,/started_at=now/)
 assert.match(write.query,/backup\/staging were not verified/)
 assert.match(write.query,/details=\?::jsonb/)
 await assert.rejects(h.api.reconcileWindowsLiveApproval(request),/No matching unresolved approval/)
})

test('reconciliation refuses public fallback, unhealthy evidence and a different live version without updating a record',async()=>{
 for(const publicResponse of [()=>Response.redirect('https://weave-of-presence-public.pages.dev/',307),()=>liveAt(prior),
    ()=>Response.json({status:'ready',releaseSha:target,checks:{database:true,accounts:true,media:false,fileFolders:true}})]){
  const h=harness({publicResponse})
  await h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'})
  h.env.WEAVE_RELEASE_SHA=target
  await assert.rejects(h.api.reconcileWindowsLiveApproval({...confirmation,targetSha:target,confirmation:'RECONCILE LIVE'}),/readiness|not ready/)
  assert.equal(h.getRow().status,'queued');assert.equal(h.calls.filter(x=>x.query.includes('reconciledLive')).length,0)
 }
})

test('recording a restore requires the previous package and its public evidence rather than a UI claim',async()=>{
 const h=harness({publicResponse:()=>liveAt(prior)})
 await h.api.approveWindowsRelease({sha:target,operator,confirmation:'RELEASE'})
 await h.api.beginWindowsCutover({...confirmation,confirmation:'BEGIN CUTOVER'})
 h.env.WEAVE_RELEASE_SHA=target
 await assert.rejects(h.api.recordWindowsRestore({...confirmation,confirmation:'RESTORED'}),/not running the recorded previous/)
 h.env.WEAVE_RELEASE_SHA=prior
 const result=await h.api.recordWindowsRestore({...confirmation,confirmation:'RESTORED'})
 assert.equal(result.status,'rolled_back')
 assert.equal(result.resolved_sha,prior)
})

function schemaHarness({windows,ready}) {
 const source=readFileSync(new URL('../lib/weave-release-workshop.ts',import.meta.url),'utf8')
 const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const queries=[]
 const exports={}
 vm.runInNewContext(out,{exports,process:{platform:windows?'win32':'linux',env:{}},
  require(specifier){
   if(specifier==='@/lib/db')return {sql:async(strings)=>{queries.push(strings.join('?'));return [{ready}]}}
   if(specifier==='node:crypto'||specifier==='@/lib/weave-deployment-records')return {}
   throw new Error('Unrecognized dependency: '+specifier)
  }})
 return {ensure:exports.ensureReleaseWorkshopSchema,queries}
}
test('Windows checks the owner-installed ledger without issuing DDL',async()=>{
 const {ensure,queries}=schemaHarness({windows:true,ready:true})
 await ensure();await ensure()
 assert.equal(queries.length,1)
 assert.match(queries[0],/^SELECT CASE/)
 assert.match(queries[0],/has_table_privilege/)
 assert.doesNotMatch(queries[0],/CREATE TABLE|CREATE INDEX/)
})
test('Windows refuses an absent ledger without attempting schema creation',async()=>{
 const {ensure,queries}=schemaHarness({windows:true,ready:false})
 await assert.rejects(ensure(),/database-owner setup/)
 assert.equal(queries.length,1)
})
test('self-hosted Linux keeps the existing schema initialization',async()=>{
 const {ensure,queries}=schemaHarness({windows:false,ready:false})
 await ensure()
 assert.equal(queries.length,4)
 assert.match(queries[0],/^CREATE TABLE IF NOT EXISTS/)
})
