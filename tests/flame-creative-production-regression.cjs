const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8'),out={}
const engine=read('lib/weave-creative-production.ts')
const js=ts.transpileModule(engine,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const env={}
const institution={},briefs={}
const compile=p=>ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
vm.runInNewContext(compile('lib/company-flame.ts'),{exports:institution})
vm.runInNewContext(compile('lib/flame-visual-briefs.ts'),{exports:briefs})
let upstream=0,db=0,authRole='bridger'
const modules={
 'node:crypto':{randomUUID:()=> 'id'},
 'next/server':{NextResponse:{json:(body,opts)=>({body,status:opts?.status||200,headers:opts?.headers})}},
 '@/lib/company-flame':institution,
 '@/lib/flame-visual-briefs':briefs,
 '@/lib/auth-api':{getAuthUser:async()=>({role:authRole})},
 '@/lib/db':{getPool:()=>{db++;throw Error('Unexpected DB')}},
 '@/lib/weave-media-storage':{},
 '@/lib/weave-image-workshop':{IMAGE_MODELS:['gpt-image-2.5-flare'],IMAGE_PRESETS:{cinematic:'Cinematic'},IMAGE_SIZES:['1024x1024','1024x1536','1536x1024'],IMAGE_WORKSHOP_ROLES:new Set(['admin','client','agent','bridger','legion'])},
 '@/lib/flame-usage':{},
 '@/lib/flame-usage-policy':{FLAME_USAGE_COST:{creative_image:50,creative_text:5}},
}
vm.runInNewContext(js,{exports:out,require:p=>modules[p],process:{env},fetch:()=>{upstream++;throw Error('Unexpected provider')}})
const registry={}
modules['@/lib/weave-creative-production']=out
vm.runInNewContext(compile('app/api/ai-registry/status/route.ts'),{exports:registry,require:p=>modules[p],process:{env}})
async function run(){
 assert.equal((await registry.GET({})).status,401)
 authRole='admin'
 let status=await registry.GET({})
 assert.equal(status.body.provider.department,'A Time')
 assert.equal(status.body.provider.steward,'Administrations')
 assert.equal(status.headers['Cache-Control'],'private, no-store')
 assert.equal(status.body.creative.image,false)
 assert.equal(status.body.creative.text,false)
 assert.equal(out.creativeAvailability('client').provider,'A Time')
 assert.equal(Array.from(status.body.agents,a=>a.name).join(', '),'Eight, River, Echo, File Folder Flame')
 assert.equal(out.creativeAvailability('client').image,false)
 assert.equal(out.creativeAvailability('admin').costs.image,0)
 assert.equal(out.creativeAvailability('client').costs.image,50)
 assert.equal(out.flameCreativeIntent('generate image: sunset'),null)
 assert.equal(out.flameCreativeIntent('do not generate image with provider: sunset'),null)
 assert.equal(out.flameCreativeIntent('generate image with provider: sunset').kind,'image')
 assert.equal(out.flameCreativeIntent('write content with provider: an introduction').kind,'text')
 const id='12345678-1234-4234-8234-123456789abc'
 const body={kind:'image',prompt:'A sunset landscape',requestId:id,allowProvider:true}
 assert.equal((await out.runCreativeProduction({id,role:'visitor'},body)).status,403)
 assert.equal((await out.runCreativeProduction({id,role:'client'},{...body,allowProvider:false})).status,400)
 assert.equal((await out.runCreativeProduction({id,role:'client'},{...body,preset:'__proto__'})).status,400)
 assert.equal((await out.runCreativeProduction({id,role:'client'},{...body,prompt:'password: abc'})).status,400)
 assert.equal((await out.runCreativeProduction({id,role:'client'},body)).status,503)
 for(const [role,key,size] of [['bridger','hope-3d','1024x1536'],['agent','stability-3d','1024x1024'],['client','dream-3d','1536x1024']]){
  const designs=out.creativeAvailability(role).designs
  assert.equal(designs.length,2)
  assert.equal(designs.find(d=>d.id===key)?.size,size)
  assert.equal(out.flameCreativeIntent('generate image '+key+' with provider: a studio concept').preset,key)
 }
 assert.equal(out.creativeAvailability('legion').designs.length,0)
 assert.equal((await out.runCreativeProduction({id,role:'client'},{...body,preset:'hope-3d'})).status,403)
 assert.equal((await out.runCreativeProduction({id,role:'client'},{...body,kind:'text',preset:'dream-3d'})).status,400)
 assert.equal(db,0);assert.equal(upstream,0)
 env.WEAVE_CREATIVE_API_KEY='test-only';env.WEAVE_CREATIVE_IMAGE_MODEL='gpt-image-2.5-flare'
 assert.equal(out.creativeAvailability('client').image,false)
 env.WEAVE_CREATIVE_ENABLED='true'
 assert.equal(out.creativeAvailability('client').image,true)
 status=await registry.GET({})
 assert.equal(status.body.creative.image,out.creativeAvailability('client').image)
 assert.equal(status.body.creative.text,out.creativeAvailability('client').text)
 assert(!JSON.stringify(status.body).includes('test-only'))
 assert.equal(db,0);assert.equal(upstream,0)

 // Exercise the server's actual generation branch for each department with a
 // synthetic PNG, controlled DB doubles and no paid request to an external tool.
 const generated={},saved=[],sent=[],billed=[]
 const jobs=new Map()
 function execute(q,args=[]){
  if(q.startsWith('SELECT user_id,kind,prompt,preset,'))return {rows:jobs.has(args[0])?[jobs.get(args[0])]:[]}
  if(q.startsWith('SELECT COUNT(*)'))return {rows:[{total:0,personal:0}]}
  if(q.startsWith('INSERT INTO weave_creative_jobs'))jobs.set(args[0],{user_id:args[1],kind:args[2],prompt:args[3],preset:args[4],image_size:args[5],status:'running'})
  if(q.startsWith("UPDATE weave_creative_jobs SET status='completed',asset_id"))Object.assign(jobs.get(args[0]),{status:'completed',asset_id:args[2]})
  return {rows:[]}
 }
 const connection={query:async(q,args)=>execute(q,args),release(){}}
 const pool={query:connection.query,connect:async()=>connection}
 const engineModules={...modules,
  'node:crypto':{randomUUID:()=> '12345678-1234-4234-8234-123456789ddd'},
  '@/lib/db':{getPool:()=>pool},
  '@/lib/weave-image-workshop':{...modules['@/lib/weave-image-workshop'],ensureImageWorkshopSchema:async()=>{}},
  '@/lib/weave-media-storage':{saveMediaObject:async(path,bytes)=>saved.push({path,bytes})},
  '@/lib/flame-usage':{withFlameUsage:async(user,role,type,fn)=>{billed.push({user,role,type});return fn()}},
 }
 const image=Buffer.from([137,80,78,71,13,10,26,10,0])
 vm.runInNewContext(js,{exports:generated,require:p=>engineModules[p],process:{env},Buffer,TextDecoder,AbortSignal,
  fetch:async(url,options)=>{assert.equal(url,'https://api.openai.com/v1/images/generations');sent.push(JSON.parse(options.body));return new Response(JSON.stringify({data:[{b64_json:image.toString('base64')}]}))}
 })
 for(const [i,[role,preset,size,detail]] of [
  ['bridger','hope-3d','1024x1536','mobile framing'],
  ['agent','stability-3d','1024x1024','clear silhouette'],
  ['client','dream-3d','1536x1024','tactile materials'],
 ].entries()){
  const owner={id:'12345678-1234-4234-8234-123456789ee'+i,role}
  const requestId='12345678-1234-4234-8234-123456789ff'+i
  const request={requestId,kind:'image',prompt:'An unbranded blue object',preset,allowProvider:true}
  const result=await generated.runCreativeProduction(owner,request)
  assert.equal(result.status,200)
  assert.equal(result.body.kind,'image')
  assert.equal(sent[i].size,size);assert.equal(sent[i].quality,'high')
  assert(sent[i].prompt.includes(detail)&&sent[i].prompt.includes(request.prompt)&&!sent[i].prompt.includes(owner.id))
  assert(saved[i].path.startsWith('weave-private/images/'+owner.id+'/'))
  assert.equal(jobs.get(requestId).status,'completed')
  assert.equal((await generated.runCreativeProduction(owner,request)).body.replayed,true)
  assert.equal((await generated.runCreativeProduction(owner,{...request,size:size==='1024x1536'?'1536x1024':'1024x1536'})).status,409)
 }
 assert.equal(sent.length,3);assert.equal(billed.length,3)

 assert(engine.includes("pg_advisory_xact_lock(hashtext('weave-creative-budget'))"))
 assert(engine.includes("old.status==='completed'"))
 assert(engine.includes("weave-private/images/"))
 assert(engine.includes("withFlameUsage(user.id,user.role"))
 assert(engine.includes("redirect:'error'")&&engine.includes("store:false"))
 for(const p of ['app/api/personal-flame/route.ts','app/api/client/bridge-ai/route.ts','app/api/image-workshop/production/route.ts'])assert(read(p).includes('runCreativeProduction('))
 for(const p of ['lib/weave-creative-production.ts','app/(app)/image-workshop/production/page.tsx','app/api/image-workshop/production/route.ts','app/api/ai-registry/status/route.ts','app/(app)/admin/origin-systems/page.tsx','components/personal-flame.tsx','app/api/personal-flame/route.ts']){
  const file=ts.createSourceFile(p,read(p),ts.ScriptTarget.Latest,true,p.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS)
  assert.deepEqual(file.parseDiagnostics,[],p+' parses')
 }
 const imageChat={}
 vm.runInNewContext(compile('lib/echo-image-chat.ts'),{exports:imageChat})
 assert.equal(imageChat.echoImageBrief('Echo, could you make an image of a market stall?'),'a market stall?')
 assert.equal(imageChat.echoImageBrief('Create an image'),'')
 assert.equal(imageChat.echoImageBrief('Do not generate an image of a market stall'),null)
 assert.equal(imageChat.echoImageBrief('What do you think about generating an image?'),null)
 const turns=new Map()
 const personalRoute={}
 let ready=true,activeUser=true,productionCalls=0
 const account='12345678-1234-4234-8234-123456789efe'
 const prompt='A green woven tote on a plain background'
 const asset='12345678-1234-4234-8234-123456789cde'
 const routeMods={...modules,
  '@/lib/echo-image-chat':imageChat,
  '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
  '@/lib/auth-api':{getAuthUser:async()=>activeUser?{id:account,role:'client'}:null},
  '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
  '@/lib/weave-creative-production':{creativeAvailability:()=>({image:ready,costs:{image:50}}),runCreativeProduction:async(user,input)=>{
    productionCalls++;assert.equal(user.id,account)
    assert.equal(JSON.stringify(input),JSON.stringify({kind:'image',prompt,requestId:id,allowProvider:true}))
    return new Response(JSON.stringify({assetId:asset}))
  }},
  '@/lib/db':{sql:async(parts,...values)=>{
    const query=parts.join('?')
    if(query.includes('INSERT INTO weave_personal_flame_turns')){
      assert(query.includes('ON CONFLICT(creative_request_id) DO NOTHING'))
      const [owner,instruction,response,movement,personal,requestId]=values
      if(!turns.has(requestId))turns.set(requestId,{owner,instruction,response,movement:JSON.parse(movement),personal,mode:'native'})
    }
    if(query.includes('SELECT instruction,response'))return [...turns.values()].filter(t=>t.owner===values[0]&&t.personal===values[1])
    return []
  }},
 }
 vm.runInNewContext(compile('app/api/personal-flame/route.ts'),{exports:personalRoute,require:p=>routeMods[p],process:{env}})
 const req=(echoImage,previewOnly=false)=>({json:async()=>({echoImage,conversationOnly:true,previewOnly,transcript:'Never send this'})})
 activeUser=false
 assert.equal((await personalRoute.POST(req({prompt},true))).status,401)
 activeUser=true;ready=false
 assert.equal((await personalRoute.POST(req({prompt},true))).status,503)
 ready=true
 assert.equal((await personalRoute.POST(req({prompt},true))).body.imageReview.units,50)
 assert.equal((await personalRoute.POST(req({prompt:'password: very-secret'},true))).status,400)
 assert.equal((await personalRoute.POST(req({prompt,requestId:id,units:50}))).status,409)
 assert.equal((await personalRoute.POST(req({prompt,requestId:id,units:10,approveProvider:true}))).status,409)
 assert.equal(productionCalls,0)
 const approved={prompt,requestId:id,units:50,approveProvider:true}
 const first=await personalRoute.POST(req(approved))
 assert.equal(first.status,200)
 assert.equal(first.body.messages.length,2)
 assert.equal(first.body.messages[1].movement.creativeImage.assetId,asset)
 assert.equal((await personalRoute.POST(req(approved))).body.messages.length,2)
 const reopened=await personalRoute.GET({nextUrl:new URL('https://example.invalid/?view=conversation')})
 assert.equal(reopened.body.messages[1].movement.creativeImage.assetId,asset)
 console.log('Creative production consent, disabled state and private workshop contract passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
