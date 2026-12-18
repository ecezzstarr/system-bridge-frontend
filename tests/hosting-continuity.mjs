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

test('workshop independently verifies application readiness and the public fallback',async()=>{
 const src=readFileSync(new URL('../lib/weave-hosting-continuity.ts',import.meta.url),'utf8')
 const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 vm.runInNewContext(out,{exports,AbortSignal})
 const ready={status:'ready',releaseSha:'a'.repeat(40),checks:{database:true,accounts:true,media:true}}
 const fetcher=(value)=>async(url,options)=>{
  assert.equal(options.redirect,'manual')
  assert.equal(options.cache,'no-store')
  if(url===host+'/api/health/ready') return Response.json(value)
  assert.equal(url,'https://weave-of-presence-public.pages.dev/')
  return new Response('<p>Public Weave</p>',{headers:{'content-type':'text/html'}})
 }
 assert.equal((await exports.hostingContinuityEvidence(fetcher(ready))).mode,'live')
 const report=await exports.hostingContinuityEvidence(fetcher({...ready,checks:{...ready.checks,media:false}}))
 assert.equal(report.mode,'public_only')
 assert.equal(report.live.sha,null)
 assert.equal((await exports.hostingContinuityEvidence(async()=>Response.redirect(host+'/login'))).mode,'unverified')
})
