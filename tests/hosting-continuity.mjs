import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import {continueRequest} from '../selfhost/hosting-continuity/edge-fallback.mjs'

const host='https://weavingsystem.online'
const noOrigin=async()=>new Response(null,{status:530})
const req=(path='',init)=>new Request(host+path,init)

test('only selected anonymous public pages can fall back; no user-controlled destination',async()=>{
 for(const method of ['GET','HEAD']){
  const res=await continueRequest(req('/',{method}),noOrigin)
  assert.equal(res.status,307)
  assert.equal(res.headers.get('location'),'https://weave-of-presence-public.pages.dev/')
  assert.match(res.headers.get('cache-control'),/no-store/)
 }
 for(const method of ['GET','HEAD']){
  const res=await continueRequest(req('/file-folder-preview',{method}),noOrigin)
  assert.equal(res.status,307)
  assert.equal(res.headers.get('location'),'https://weave-of-presence-public.pages.dev/#file-folders')
  assert.equal(res.headers.get('referrer-policy'),'no-referrer')
  assert.match(res.headers.get('cache-control'),/no-store/)
 }
 for(const request of [req('/file-folder-preview/private'),req('/file-folder-preview?email=example'),req('/file-folder-preview',{method:'POST'}),
  req('/file-folder-preview',{headers:{Cookie:'session=example'}}),req('/system-store'),req('/login'),req('/admin'),req('/api/payments/webhook',{method:'POST'}),
  req('/?secret=unused'),req('/',{headers:{Cookie:'session=example'}}),req('/',{headers:{Authorization:'Bearer example'}})]){
  const res=await continueRequest(request,noOrigin)
  assert.equal(res.status,530)
  assert.equal(res.headers.has('location'),false)
 }
})

test('healthy responses and origin redirects pass through; private exceptions are not redirected',async()=>{
 const ok=new Response('live')
 assert.equal(await continueRequest(req('/'),async()=>ok),ok)
 const redirect=Response.redirect(host+'/login')
 assert.equal(await continueRequest(req('/'),async(_,options)=>{assert.equal(options.redirect,'manual');return redirect}),redirect)
 const error=async()=>{throw Error('origin unreachable')}
 assert.equal((await continueRequest(req('/'),error)).status,307)
 assert.equal((await continueRequest(req('/login'),error)).status,503)
})

function moduleExports(path, imports = {}) {
 const src=readFileSync(new URL(path,import.meta.url),'utf8')
 const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 vm.runInNewContext(out,{
  exports,AbortSignal,TextDecoder,Date,
  require:(specifier)=>{
   assert.ok(Object.hasOwn(imports,specifier),'Unexpected import: '+specifier)
   return imports[specifier]
  },
 })
 return exports
}
const {hostingContinuityEvidence}=moduleExports('../lib/weave-hosting-continuity.ts')
const pages='https://weave-of-presence-public.pages.dev/'
const mainHome=host+'/'
const preview=host+'/file-folder-preview'
const health=host+'/api/health/ready'
const ready={status:'ready',releaseSha:'a'.repeat(40),checks:{database:true,accounts:true,media:true,fileFolders:true}}
const html=()=>new Response('<p>Public Weave</p>',{headers:{'content-type':'text/html; charset=utf-8'}})
const edge=(location)=>new Response(null,{status:307,headers:{location,'x-weave-continuity':'public-information-only'}})
function byTarget(entries, seen=[]) {
 return async (url,options)=>{
  seen.push(url)
  assert.equal(options.redirect,'manual')
  assert.equal(options.cache,'no-store')
  assert.equal(options.credentials,'omit')
  assert.equal(options.method,'GET')
  assert.equal(options.headers,undefined)
  assert.ok(options.signal instanceof AbortSignal)
  assert.ok(Object.hasOwn(entries,url),'Unexpected target: '+url)
  return entries[url]()
 }
}

test('all four allowlisted credential-free probes distinguish a healthy site and independent page',async()=>{
 const seen=[]
 const report=await hostingContinuityEvidence(byTarget({
  [health]:()=>Response.json(ready),[mainHome]:html,[preview]:html,[pages]:html,
 },seen))
 assert.deepEqual(seen.sort(),[health,mainHome,preview,pages].sort())
 assert.equal(report.mode,'live')
 assert.equal(report.live.sha,ready.releaseSha)
 assert.equal(report.live.checks.database,true)
 assert.equal(report.home.state,'live')
 assert.equal(report.fileFolders.state,'live')
 assert.equal(report.independent.state,'live')
 assert.equal(Number.isNaN(Date.parse(report.checkedAt)),false)
})

test('both exact redirects plus a reachable destination are required to verify public-only mode',async()=>{
 const entries={
  [health]:()=>new Response('error code: 1033',{status:530}),
  [mainHome]:()=>edge(pages),
  [preview]:()=>edge(pages+'#file-folders'),
  [pages]:html,
 }
 const report=await hostingContinuityEvidence(byTarget(entries))
 assert.equal(report.mode,'public_only')
 assert.equal(report.live.state,'unavailable')
 assert.equal(report.live.status,530)
 assert.equal(report.live.sha,null)
 assert.equal(report.fileFolders.state,'fallback')
 assert.equal(report.fileFolders.status,307)
 const partial=await hostingContinuityEvidence(byTarget({...entries,[preview]:()=>edge(pages)}))
 assert.equal(partial.mode,'partial')
 assert.equal(partial.fileFolders.state,'unexpected')
 const direct=await hostingContinuityEvidence(byTarget({
  ...entries,[mainHome]:()=>new Response(null,{status:530}),[preview]:()=>new Response(null,{status:530}),
 }))
 assert.equal(direct.mode,'partial')
 assert.equal(direct.home.state,'unavailable')
 assert.equal(direct.independent.state,'live')
 const unmarked=await hostingContinuityEvidence(byTarget({...entries,[mainHome]:()=>Response.redirect(pages,307)}))
 assert.equal(unmarked.mode,'partial')
 assert.equal(unmarked.home.state,'unexpected')
})

test('reported 503 checks are preserved without accepting payload secrets or confusing a broken app with a tunnel outage',async()=>{
 const status=()=>Response.json({
  status:'blocked',releaseSha:ready.releaseSha,
  checks:{database:false,accounts:false,media:true,fileFolders:true},secret:'unreported',
 },{status:503})
 const entries={ [health]:status,[mainHome]:html,[preview]:html,[pages]:html }
 const report=await hostingContinuityEvidence(byTarget(entries))
 assert.equal(report.mode,'partial')
 assert.equal(report.live.state,'blocked')
 assert.equal(report.live.sha,null)
 assert.equal(report.live.checks.database,false)
 assert.equal(report.live.checks.accounts,false)
 assert.equal(report.live.checks.media,true)
 assert.doesNotMatch(JSON.stringify(report),/unreported|secret/)
 const htmlErr=await hostingContinuityEvidence(byTarget({...entries,[health]:()=>new Response('outage',{status:503})}))
 assert.equal(htmlErr.live.state,'unavailable')
 const big=await hostingContinuityEvidence(byTarget({
  ...entries,[health]:()=>Response.json({...ready,checkPadding:'X'.repeat(9000)}),
 }))
 assert.equal(big.live.state,'unexpected')
 assert.equal(big.live.sha,null)
})

test('File Folder readiness is a separate fourth gate, not a responding preview',async()=>{
 const entries={ [health]:()=>Response.json(ready),[mainHome]:html,[preview]:html,[pages]:html }
 assert.equal((await hostingContinuityEvidence(byTarget(entries))).live.checks.fileFolders,true)
 const falseCheck=await hostingContinuityEvidence(byTarget({...entries,[health]:()=>Response.json({...ready,status:'blocked',checks:{...ready.checks,fileFolders:false}},{status:503})}))
 assert.equal(falseCheck.live.state,'blocked')
 assert.equal(falseCheck.live.checks.fileFolders,false)
 assert.equal(falseCheck.mode,'partial')
 for(const status of [200,503]){
  const missing=await hostingContinuityEvidence(byTarget({...entries,[health]:()=>Response.json({...ready,checks:{database:true,accounts:true,media:true}},{status})}))
  assert.equal(missing.live.state,'unexpected')
  assert.equal(missing.live.checks.fileFolders,null)
  assert.equal(missing.mode,'partial')
 }
 for(const [body,status] of [
  [{...ready,checks:{...ready.checks,fileFolders:false}},200],
  [{...ready,status:'blocked',checks:{...ready.checks,fileFolders:false}},200],
  [{...ready,status:'blocked'},503],
  [{...ready,checks:{...ready.checks,fileFolders:false}},503],
 ]) {
  const inconsistent=await hostingContinuityEvidence(byTarget({...entries,[health]:()=>Response.json(body,{status})}))
  assert.equal(inconsistent.live.state,'unexpected')
  assert.equal(inconsistent.live.checks.fileFolders,null)
  assert.equal(inconsistent.mode,'partial')
 }
 const ui=readFileSync(new URL('../app/(app)/admin/hosting-continuity/page.tsx',import.meta.url),'utf8')
 assert.match(ui,/\['fileFolders', 'File Folder entrances'\]/)
})

test('redirects to login or failed probes do not invent healthy services',async()=>{
 const report=await hostingContinuityEvidence(async()=>Response.redirect(host+'/login'))
 assert.equal(report.mode,'unverified')
 assert.equal(report.live.state,'unexpected')
 assert.equal(report.home.state,'unexpected')
 assert.equal(report.independent.state,'unexpected')
 const failure=await hostingContinuityEvidence(async()=>{ throw Error('network unavailable') })
 assert.equal(failure.mode,'unverified')
 assert.equal(failure.live.status,null)
 assert.equal(failure.home.status,null)
})

test('workshop route never runs a probe for anonymous or non-admin accounts and responses are private',async()=>{
 let user=null
 let called=0
 const {GET}=moduleExports('../app/api/admin/hosting-continuity/route.ts',{
  'next/server':{NextResponse:{json:(body,options)=>Response.json(body,options)}},
  '@/lib/auth-api':{getAuthUser:async()=>user},
  '@/lib/weave-hosting-continuity':{hostingContinuityEvidence:async()=>{ called++; return {mode:'partial'} }},
 })
 const request=new Request(host+'/api/admin/hosting-continuity?url=https://example.com/')
 for(const [candidate, status] of [[null,401],[{role:'agent'},403],[{role:'admin'},200]]) {
  user=candidate
  const response=await GET(request)
  assert.equal(response.status,status)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
 }
 assert.equal(called,1)
})
