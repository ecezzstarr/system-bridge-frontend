import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const moduleFrom=(path,environment={})=>{
 const exports={}
 const output=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 vm.runInNewContext(output,{exports,process:{env:{}},AbortSignal,Buffer,TextDecoder,...environment})
 return exports
}

test('Eight opens the GitHub workshop and links to coding and independent release',()=>{
 const {eightWorkshopGuide}=moduleFrom('lib/eight-workshop-directory.ts')
 assert.equal(eightWorkshopGuide('open GitHub Workshop').navigate,'/admin/github-workshop')
 const page=read('app/(app)/admin/github-workshop/page.tsx')
 assert.match(page,/user\?\.role!==['"]admin['"]/)
 assert.match(page,/href="\/admin\/code-workshop"/)
 assert.match(page,/href="\/admin\/release-workshop"/)
 const api=read('app/api/admin/work-github-release/route.ts')
 assert.equal(api.match(/await requireWorkshopAuthorization\(request\)/g)?.length,2)
 const gui=read('components/admin/work-github-oracle-flow.tsx')
 assert.match(gui,/pull\.securityCheck\.state==='passed'/)
 assert.match(gui,/main\.securityCheck\?\.state==='passed'/)
 assert.match(gui,/selectedPr\.headSha!==pull\.headSha/)
 assert.match(gui,/setSelectedPr\(\{number:pr\.number,headSha:pr\.headSha\}\)/)
 assert.match(read('lib/weave-code-workshop.ts'),/github-workshop\|release-workshop/)
})

test('Windows audit reads table privileges and requires each permission without schema CREATE',async()=>{
 const calls=[]
 const {hasWindowsWorkshopAudit}=moduleFrom('lib/weave-github-workshop-audit.ts',{
  process:{env:{},platform:'win32'},
  require:()=>({getPool:()=>({query:async (query,args)=>{
   calls.push([query,...args])
   return {rows:[{ready:args[0]!=='public.weave_code_workshop_conversations'}]}
  }})}),
 })
 assert.equal(await hasWindowsWorkshopAudit('promotion'),true)
 assert.equal(await hasWindowsWorkshopAudit('source'),false)
 assert.equal(calls.length,3)
 for(const [query] of calls){assert.match(query,/has_table_privilege/);assert.doesNotMatch(query,/CREATE|ALTER|GRANT/i)}
 assert.match(read('migrations/2026-12-18-github-workshop-audit.sql'),/GRANT SELECT, INSERT ON public\.weave_code_workshop_events/)
 assert.doesNotMatch(read('migrations/2026-12-18-github-workshop-audit.sql'),/GRANT CREATE|GRANT ALL/i)
})

test('Eight native drafting uses only the fixed loopback model and never follows redirects',async()=>{
 const {localEightCodeModel,draftWithLocalEight}=moduleFrom('lib/eight-local-code-provider.ts',{
  process:{env:{WEAVE_EIGHT_LOCAL_CODE_MODEL:'offline-code:fixture'}},
 })
 let attempts=0
 assert.equal(localEightCodeModel(),'offline-code:fixture')
 const result=await draftWithLocalEight(localEightCodeModel(),'untrusted data only','synthetic source',async (url,options)=>{
  attempts++
  assert.equal(url,'http://127.0.0.1:11434/v1/chat/completions')
  assert.equal(options.redirect,'error')
  assert.equal(JSON.parse(options.body).model,'offline-code:fixture')
  return Response.json({choices:[{message:{content:JSON.stringify({success:true,message:'Review this proposal',data:{instruction:'Synthetic test'}})}}]})
 })
 assert.equal(result.success,true)
 assert.equal(attempts,1)
 assert.equal((await draftWithLocalEight('fixture','prompt','source',async()=>Response.redirect('https://example.com'))).success,false)
})

test('local model refuses concurrent and oversized requests without contacting the server',async()=>{
 const {draftWithLocalEight}=moduleFrom('lib/eight-local-code-provider.ts')
 let settle
 const hold=()=>new Promise(resolve=>{settle=resolve})
 const pending=draftWithLocalEight('fixture','prompt','source',hold)
 const unexpected=()=>assert.fail('The model should not have been contacted')
 assert.match((await draftWithLocalEight('fixture','prompt','next',unexpected)).message,/another local proposal/)
 assert.match((await draftWithLocalEight('fixture','prompt','x'.repeat(100000),unexpected)).message,/smaller file/)
 settle(Response.json({choices:[{message:{content:'{"success":true,"message":"done"}'}}]}))
 assert.equal((await pending).success,true)
})

test('Windows launcher separates draft and promotion credentials and local model configuration',()=>{
 const require=createRequire(import.meta.url)
 const {configuration}=require('../selfhost/windows-candidate.cjs')
 const sha='a'.repeat(40)
 const input={releaseSha:sha,port:31921,mediaRoot:new URL('../tests',import.meta.url).pathname,
  authSecret:'fixture_'.repeat(5),databaseUrl:'postgresql://weave_app:fixture@127.0.0.1:5432/qa',
  githubCodeToken:'synthetic_code_credential_123',githubPromotionToken:'synthetic_promotion_credential_123',
  eightLocalCodeModel:'coding-fixture:latest'}
 const env=configuration(input,sha,new URL('../selfhost',import.meta.url).pathname)
 assert.equal(env.WEAVE_GITHUB_CODE_TOKEN,input.githubCodeToken)
 assert.equal(env.WEAVE_GITHUB_PROMOTION_TOKEN,input.githubPromotionToken)
 assert.equal(env.WEAVE_EIGHT_LOCAL_CODE_MODEL,input.eightLocalCodeModel)
 assert.throws(()=>configuration({...input,eightLocalCodeModel:' http://invalid'},sha,new URL('../selfhost',import.meta.url).pathname))
})
