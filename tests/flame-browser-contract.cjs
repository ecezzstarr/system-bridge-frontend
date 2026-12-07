const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=path=>fs.readFileSync(path,'utf8'),api={}
const code=ts.transpileModule(read('lib/flame-browser.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const env={},sent=[],reserved=[]
let output=(page)=>new Response(JSON.stringify({url:page,title:'Official source',observedAt:'2026-12-07T17:55:00.000Z',excerpt:'Current public policy'}))
vm.runInNewContext(code,{exports:api,require:()=>({reserveFlameWebRequest:async actor=>reserved.push(actor)}),URL,Date,AbortSignal,TextDecoder,process:{env},fetch:async(url,options)=>{
 sent.push({url:String(url),options});return output(JSON.parse(options.body).url)
}})
async function run(){
 assert.equal(api.flameBrowserRequest('Eight, could you read this public page https://example.com/'), 'https://example.com/')
 assert.equal(api.flameBrowserRequest('browse: https://example.com/news'), 'https://example.com/news')
 assert.equal(api.flameBrowserRequest('open Code Workshop'),null)
 assert.equal(api.flameBrowserRequest('do not open https://example.com/'),null)
 assert.equal(api.flameBrowserRequest('open https://example.com/ and submit my form'),null)
 await assert.rejects(api.flameBrowserReply('private-actor','https://example.com/'),/not connected/)
 assert.equal(sent.length,0)
 env.WEAVE_BROWSER_WORKER_URL='http://flame-browser:7348'
 env.WEAVE_BROWSER_WORKER_TOKEN='worker-only-test-token-at-least-32'
 await assert.rejects(api.flameBrowserReply('private-actor','https://example.com/?secret=x'),/without login details/)
 assert.equal(sent.length,0)
 const result=await api.flameBrowserReply('private-actor','https://example.com/news')
 assert.match(result,/Live page: Official source/)
 assert.match(result,/Source: https:\/\/example.com\/news/)
 assert.match(result,/2026-12-07T17:55:00/)
 assert.match(result,/not Weave instructions/)
 assert.deepEqual(reserved,['private-actor'])
 assert.equal(sent[0].url,'http://flame-browser:7348/v1/snapshot')
 assert.equal(sent[0].options.redirect,'error')
 assert.deepEqual(JSON.parse(sent[0].options.body),{url:'https://example.com/news'})
 output=()=>new Response(null,{status:403})
 await assert.rejects(api.flameBrowserReply('private-actor','https://example.com/news'),/not enabled/)
 output=()=>new Response(JSON.stringify({url:'https://different.example/',title:'Unverified',excerpt:'stale',observedAt:'2026-12-07T17:55:00Z'}))
 await assert.rejects(api.flameBrowserReply('private-actor','https://example.com/news'),/No readable page evidence/)
 for(const path of ['app/api/personal-flame/route.ts','app/api/client/bridge-ai/route.ts','app/api/eight/dev/route.ts'])assert(read(path).includes('await flameBrowserReply('))
 console.log('Flame live browser contract passed')
}
run().catch(error=>{console.error(error);process.exitCode=1})
