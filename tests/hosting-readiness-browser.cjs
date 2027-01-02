// Real Hosting Continuity UI; actual evidence function consumes synthetic HTTP.
// No host, account or payment mutation. All requests are isolated to loopback.
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100';assert.equal(new URL(origin).hostname,'127.0.0.1')
const exportsOfEvidence={}
vm.runInNewContext(ts.transpileModule(readFileSync(require.resolve('../lib/weave-hosting-continuity.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exportsOfEvidence,AbortSignal,TextDecoder,Date})
const {hostingContinuityEvidence,MAIN_ORIGIN,PUBLIC_FALLBACK,LIVE_FILE_FOLDER_PREVIEW}=exportsOfEvidence
const user={id:'55555555-5555-4555-8555-555555555555',role:'admin',name:'Readiness fixture'}
const all={database:true,accounts:true,media:true,fileFolders:true},releaseSha='b'.repeat(40)
const cases=[
 {body:{status:'ready',releaseSha,checks:all},status:200,overall:'Full app ready',fourth:'Passed',app:'Ready',ready:true},
 {body:{status:'blocked',releaseSha,checks:{...all,fileFolders:false}},status:503,overall:'Partial availability',fourth:'Blocked',app:'App reports a readiness problem'},
 {body:{status:'ready',releaseSha,checks:{database:true,accounts:true,media:true}},status:200,overall:'Partial availability',fourth:'Not reported',app:'Unexpected readiness response'},
 {body:{status:'ready',releaseSha,checks:{...all,fileFolders:false}},status:200,overall:'Partial availability',fourth:'Not reported',app:'Unexpected readiness response'},
]
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']})
 try{
  for(const width of [320,390,1280]){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
   let selected=0,reads=0,writes=0
   await ctx.addInitScript(u=>{localStorage.setItem('ssb_auth_token','hosting-readiness-synthetic');localStorage.setItem('ssb_auth_user',JSON.stringify(u));localStorage.setItem('weave_live_sound_user_paused','1')},user)
   await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin)return route.abort()
    if(!url.pathname.startsWith('/api/'))return route.continue()
    if(url.pathname==='/api/deposit/paystack/reconcile')return route.fulfill({json:{success:true,checked:0,credited:0}})
    if(!['GET','HEAD'].includes(route.request().method())){writes++;return route.fulfill({status:403,json:{success:false,error:'Synthetic fixture refuses writes'}})}
    if(url.pathname==='/api/admin/hosting-continuity'){
     reads++;assert.equal(route.request().headers().authorization,'Bearer hosting-readiness-synthetic')
     const sample=cases[selected],result=await hostingContinuityEvidence(async(target,options)=>{
      assert.equal(options.credentials,'omit');assert.equal(options.headers,undefined)
      if(target===MAIN_ORIGIN+'/api/health/ready')return Response.json(sample.body,{status:sample.status})
      assert([MAIN_ORIGIN+'/',LIVE_FILE_FOLDER_PREVIEW,PUBLIC_FALLBACK].includes(target))
      return new Response('<p>Synthetic public response</p>',{headers:{'content-type':'text/html'}})
     })
     assert.equal(result.mode,sample.ready?'live':'partial');return route.fulfill({json:result})
    }
    return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
   })
   try{
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.goto(origin+'/admin/hosting-continuity',{waitUntil:'domcontentloaded'})
    await page.getByRole('heading',{name:'Hosting Continuity Workshop'}).waitFor()
    for(let i=0;i<cases.length;i++){
     selected=i;const sample=cases[i]
     await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/hosting-continuity'),page.getByRole('button',{name:'Run live checks'}).click()])
     await page.getByText(sample.overall,{exact:true}).waitFor()
     const fourth=page.getByText('File Folder entrances',{exact:true}).locator('..')
     await fourth.getByText(sample.fourth,{exact:true}).waitFor()
     await page.getByText('Company app readiness',{exact:true}).locator('..').getByText(sample.app,{exact:true}).waitFor()
     assert.equal(await page.getByText('Full app ready',{exact:true}).count(),sample.ready?1:0)
     assert.equal(await page.getByText('Verified release:',{exact:false}).count(),sample.ready?1:0)
     await fourth.scrollIntoViewIfNeeded();const box=await fourth.boundingBox();assert(box&&box.x>=0&&box.x+box.width<=width+1)
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
    }
    await page.getByRole('button',{name:'Rehearse a laptop outage'}).click()
    await page.getByText('Simulation only. No laptop or traffic changes.',{exact:true}).waitFor()
    assert.equal(reads,4);assert.equal(writes,0);assert.deepEqual(errors,[])
    console.log('PASS Hosting readiness',width+'px','all four true, false, missing, inconsistent; read-only outage rehearsal, no host mutation')
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
