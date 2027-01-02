const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8')
const compile=p=>ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function load(p,modules={},env={}){
 const out={}
 vm.runInNewContext(compile(p),{exports:out,require:id=>{if(!(id in modules))throw Error('Unexpected import '+id);return modules[id]},process:{env},fetch:()=>{throw Error('No provider should be contacted')},Buffer})
 return out
}
let databaseReads=0,authRole='bridger'
const identity='12345678-1234-4234-8234-123456789abc'
const institution=load('lib/company-flame.ts'),briefs=load('lib/flame-visual-briefs.ts')
const env={OPENAI_API_KEY:'stale-general',WEAVE_CREATIVE_API_KEY:'stale-provider',WEAVE_CREATIVE_ENABLED:'true',WEAVE_CREATIVE_IMAGE_MODEL:'gpt-image-2.5-flare',WEAVE_CREATIVE_TEXT_MODEL:'old-text',WEAVE_DOT_URL:'https://dot.invalid/render',WEAVE_DOT_TOKEN:'obsolete'}
const response={NextResponse:{json:(body,opts)=>({body,status:opts?.status||200,headers:opts?.headers})}}
const auth={getAuthUser:async()=>({role:authRole,id:identity})}
const imageWorkshop={IMAGE_PRESETS:{cinematic:'Cinematic'},IMAGE_SIZES:['1024x1024','1024x1536','1536x1024'],IMAGE_WORKSHOP_ROLES:new Set(['admin','client','agent','bridger','legion'])}
const native=load('lib/weave-creative-production.ts',{
 'next/server':response,'@/lib/company-flame':institution,'@/lib/flame-visual-briefs':briefs,
 '@/lib/weave-image-workshop':imageWorkshop,'@/lib/flame-usage-policy':{FLAME_USAGE_COST:{creative_image:50,creative_text:5}},
 '@/lib/db':{getPool:()=>({query:async(q,args)=>{databaseReads++;assert.match(q,/^SELECT .* WHERE user_id=\$1::uuid/);assert.deepEqual(Array.from(args),[identity]);return {rows:[]}}})}
},env)
const dot=load('lib/hope-dot.ts',{},env)
const registry=load('app/api/ai-registry/status/route.ts',{
 'next/server':response,'@/lib/auth-api':auth,'@/lib/company-flame':institution,'@/lib/weave-creative-production':native,'@/lib/hope-dot':dot
},env)
const api=load('app/api/image-workshop/production/route.ts',{'next/server':response,'@/lib/auth-api':auth,'@/lib/weave-image-workshop':imageWorkshop,'@/lib/weave-creative-production':native},env)
const hope=load('app/api/hope/amplify/route.ts',{'next/server':response,'@/lib/auth-api':auth,'@/lib/weave-creative-production':native},env)
;(async()=>{
 assert.equal((await registry.GET({})).status,401)
 authRole='admin'
 const status=await registry.GET({})
 assert.equal(status.body.provider.department,'A Time')
 assert.equal(status.body.provider.steward,'Administrations')
 assert.equal(status.headers['Cache-Control'],'private, no-store')
 assert.deepEqual(JSON.parse(JSON.stringify(status.body.creative)),{dot:false,image:false,text:false})
 assert.equal(Array.from(status.body.agents,a=>a.name).join(', '),'Eight, River, Echo, File Folder Flame')
 assert.equal(native.creativeAvailability('admin').costs.image,0)
 assert.equal(native.creativeAvailability('client').costs.image,50)
 assert.equal(native.flameCreativeIntent('generate image: sunset'),null)
 assert.equal(native.flameCreativeIntent('do not generate image with provider: sunset'),null)
 assert.equal(native.flameCreativeIntent('generate image with provider: sunset').kind,'image')
 assert.equal(native.flameCreativeIntent('write content with provider: an introduction').kind,'text')
 const body={kind:'image',prompt:'A sunset landscape',requestId:identity,allowProvider:true}
 assert.equal((await native.runCreativeProduction({id:identity,role:'visitor'},body)).status,403)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},{...body,allowProvider:false})).status,400)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},{...body,preset:'__proto__'})).status,400)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},{...body,prompt:'password: abc'})).status,400)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},body)).status,503)
 for(const [role,key,size] of [['bridger','hope-3d','1024x1536'],['agent','stability-3d','1024x1024'],['client','dream-3d','1536x1024']]){
  const designs=native.creativeAvailability(role).designs
  assert.equal(designs.length,2);assert.equal(designs.find(d=>d.id===key)?.size,size)
  assert.equal(native.flameCreativeIntent('generate image '+key+' with provider: a studio concept').preset,key)
  assert.equal((await native.runCreativeProduction({id:identity,role},{...body,preset:key})).status,503)
 }
 assert.equal(native.creativeAvailability('legion').designs.length,0)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},{...body,preset:'hope-3d'})).status,403)
 assert.equal((await native.runCreativeProduction({id:identity,role:'client'},{...body,kind:'text',preset:'dream-3d'})).status,400)
 assert.equal((await api.POST({json:async()=>({...body,kind:'text'})})).status,503)
 authRole='bridger'
 assert.equal((await hope.GET({})).body.dot,false)
 assert.equal((await hope.POST({get body(){throw Error('Portrait must not be read')}})).status,503)
 assert.equal(dot.dotConfig(),null)
 await assert.rejects(dot.renderDot(identity,'Wheel repair','Spoke wrench'),/not commissioned/)
 assert.equal((await native.runHopeDot({id:identity,role:'bridger'},identity,'Synthetic portrait',()=>{throw Error('No third-party generator')})).status,503)
 assert.equal(databaseReads,0,'Uncommissioned requests must not reserve jobs, query records or charge units')
 assert.equal((await api.GET({})).status,200)
 assert.equal(databaseReads,1,'Historical records remain owner-readable')
 assert(!JSON.stringify(status.body).includes('stale-provider'))
 for(const p of ['app/(app)/image-workshop/production/page.tsx','components/bridger/hope-threads.tsx','app/api/personal-flame/route.ts']){
  const file=ts.createSourceFile(p,read(p),ts.ScriptTarget.Latest,true,p.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS)
  assert.deepEqual(file.parseDiagnostics,[],p+' parses')
 }
 console.log('PASS: Native-only creative tools refuse stale configured providers, portraits, metering and upstream calls; historical owner records and private role checks preserved.')
})().catch(error=>{console.error(error);process.exitCode=1})
