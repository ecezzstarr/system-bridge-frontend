const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const sha='a'.repeat(40),prior='b'.repeat(40)
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  for(const width of [360,1280]){
   const context=await browser.newContext({viewport:{width,height:840},reducedMotion:'reduce',serviceWorkers:'block'})
   let asks=0,otherWrites=0,packageInspections=0
   try{
    await context.addInitScript(()=>{localStorage.setItem('ssb_auth_token','eight-handoff-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Eight fixture'}))})
    await context.route('**/*',r=>{
     const url=new URL(r.request().url());if(url.origin!==origin)return r.abort()
     if(!url.pathname.startsWith('/api/'))return r.continue()
     const method=r.request().method()
     if(url.pathname==='/api/eight/dev'){
      if(method==='GET')return r.fulfill({json:{operator:true,history:[]}})
      assert.equal(method,'POST');asks++
      assert.deepEqual(r.request().postDataJSON(),{command:'prepare release handoff '+sha})
      return r.fulfill({json:{mode:'native',message:'Exact GitHub package evidence prepared for review. Nothing authorized or deployed.',releaseHandoff:{requestedSha:sha,publicSha:prior,publicState:'ready',runId:10,artifactId:20,artifactDigest:'sha256:'+'c'.repeat(64),observedAt:'2027-01-02T06:00:00.000Z'}}})
     }
     if(url.pathname==='/api/admin/release-workshop'){
      if(method==='GET')return r.fulfill({json:{success:true,executionMode:'windows_manual',windowsLedger:true,windowsPackageBuildConfigured:false,serverKey:'weave-windows-origin',hostProvider:'windows',activeRelease:prior,workerOnline:false,workerLastSeen:null,healthyReleases:[prior],healthyReleaseCount:1,jobs:[]}})
      if(method==='POST'&&r.request().postDataJSON()?.action==='inspect_windows_package'){
       packageInspections++;assert.deepEqual(r.request().postDataJSON(),{action:'inspect_windows_package',targetSha:sha})
       return r.fulfill({json:{candidate:{sha,status:'ready',artifactName:'weave-windows-candidate-'+sha,runId:10,artifactId:20,artifactDigest:'sha256:'+'c'.repeat(64),workflowUrl:'https://github.com/fixture/workflow',runUrl:'https://github.com/fixture/run'}}})
      }
     }
     if(url.pathname==='/api/admin/work-github-release'&&method==='GET'){
      const check={state:'passed',sha,runUrl:null}
      return r.fulfill({json:{success:true,repository:'fixture',repositoryUrl:'https://github.com/fixture/repo',main:{sha,check,securityCheck:check},pulls:[],issues:[],pullsAvailable:true,promotionConfigured:false,sourceWritingConfigured:false,sourceAuditReady:false,fetchedAt:'2027-01-02T06:00:00.000Z',mainCheckedAt:'2027-01-02T06:00:00.000Z',promotions:[]}})
     }
     if(method!=='GET'&&method!=='HEAD')otherWrites++
     if(url.pathname==='/api/eight/study')return r.fulfill({json:{brief:null,recent:[],runningSince:null}})
     return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
    })
    const page=await context.newPage();await page.goto(origin+'/admin/dashboard')
    const composer=page.getByRole('textbox',{name:'Message Eight'})
    await composer.fill('prepare release handoff '+sha)
    const before=otherWrites
    await page.getByRole('button',{name:'Send message to Eight'}).click()
    const card=page.getByRole('region',{name:'Read-only release handoff'})
    await card.waitFor({state:'visible'});assert.equal(asks,1)
    const body=await card.textContent()
    for(const text of [sha,prior,'Production and Security passed','Local release gates: not verified','Encrypted database and media backup','Migration review and isolated rehearsal','Exact running-ledger handoff','Safe AC power','Nothing authorized or deployed'])assert(body.includes(text),text)
    assert.equal(await card.getByRole('button').count(),0)
    const link=card.getByRole('link',{name:'Review in Release Workshop'})
    assert.equal(await link.getAttribute('href'),'/admin/release-workshop')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
    await link.click();await page.waitForURL(url=>url.pathname==='/admin/release-workshop')
    await page.getByRole('heading',{name:'WEAVE Release Workshop'}).waitFor({state:'visible'})
    await page.waitForFunction(()=>document.querySelector('[data-sovereign-release-workshop]')!==null)
    await page.waitForTimeout(1000)
    assert(packageInspections<=1,'Only existing read-only package inspection may follow navigation')
    assert.equal(asks,1);assert.equal(otherWrites,before,'Review navigation cannot authorize a release')
    console.log('PASS',width+'px','exact read-only handoff card, local gate separation, fixed review navigation and no additional writes')
   }finally{await context.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
