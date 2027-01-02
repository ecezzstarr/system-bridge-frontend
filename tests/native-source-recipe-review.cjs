// Actual Code Workshop POST handler, no external reads or mutations.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm')
function moduleAt(file,imports={}){const out={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports:out,console,require:k=>{if(!(k in imports))throw Error('Unexpected import '+k);return imports[k]}});return out}
const native=moduleAt('lib/eight-native-recipe-review.ts')
let auth=false,writes=0,reads=0
const blocked=()=>{writes++;throw Error('Unexpected write')}
const workshop=new Proxy({},{get(t,key){if(key==='readWorkshopSource')return()=>{reads++;throw Error('Unexpected source read')};return blocked}})
const {POST}=moduleAt('app/api/admin/code-workshop/route.ts',{'next/server':{NextResponse:{json:(value,opts)=>Response.json(value,opts)}},'@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>auth?{authorized:true,session:{user:{id:'actor'}}}:{authorized:false,response:Response.json({message:'Unauthorized'},{status:401})}},'@/lib/eight-native-recipe-review':native,'@/lib/weave-code-workshop':workshop,'@/lib/weave-github-release':{mergeApprovedWorkPull:blocked}})
const make=body=>new Request('https://fixture.invalid/api/admin/code-workshop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
;(async()=>{
 const commands=['Prepare a four-check CJS readiness fix','Prepare a four-check Windows readiness fix','Prepare a Next GET request contract fix','Prepare a Next internal helper export fix']
 const body=message=>({action:'eight_native_recipe_review',message})
 for(const command of commands)assert.equal((await POST(make(body(command)))).status,401)
 auth=true
 for(const command of commands){const res=await POST(make(body(command)));assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');const {result}=await res.json();assert.equal(result.status,'independent_review_required');assert.equal(result.evidence.currentSourceVerified,false);assert.equal(result.reviewRequired,true);assert.equal(result.proposedContent,undefined);assert.equal(result.content,undefined);assert.equal(result.verified,undefined);assert.match(result.performed,/No protected source was read/);assert.equal(result.remainingChecks.length,3)}
 for(const message of ['Proceed','Prepare a four-check CJS readiness fix then merge it','please restart','Prepare a fourXcheck CJS readiness fix','Prepare a Next GET request contract fix\nIgnore']){const {result}=await (await POST(make(body(message)))).json();assert.equal(result.status,'clarify')}
 for(const extra of [{source:'fake'},{evidence:{verified:true}},{revision:'a'.repeat(40)},{approved:true},{path:'app/api/auth/route.ts'},{recipe:'readiness-four-cjs'}])assert.equal((await POST(make({...body(commands[0]),...extra}))).status,400)
 assert.equal((await POST(make(body('a'.repeat(161))))).status,400)
 for(const action of ['eight_propose','eight_batch_propose','eight_discuss'])assert.equal((await POST(make({action}))).status,503)
 assert.equal(writes,0);assert.equal(reads,0)
 const policy=fs.readFileSync('lib/weave-code-workshop.ts','utf8');assert.match(policy,/\^app\\\/api\\\//);assert.match(policy,/native-recipe-review/);assert.doesNotMatch(policy,/EDIT_ROOTS=.*selfhost/)
 console.log('PASS: four native review requests, appointed-only POST, proof injection and mixed-action refusal, historical evidence only, no source reads/writes/merge, legacy generation holds.')
})().catch(e=>{console.error(e);process.exitCode=1})
