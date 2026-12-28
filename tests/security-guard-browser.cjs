const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{})
 try{
  for(const width of [360,393]){
   const context=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
   await context.addInitScript(()=>{
    localStorage.setItem('ssb_auth_token','presentation-fixture')
    localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',name:'Administrator fixture',role:'admin'}))
   })
   let mode='partial',calls=0
   await context.route('**/api/**',route=>{
    const p=new URL(route.request().url()).pathname
    if(p==='/api/admin/security-guard'){
     calls++
     assert.equal(route.request().method(),'GET')
     assert.equal(route.request().headers().authorization,'Bearer presentation-fixture')
     if(mode==='error')return route.fulfill({status:503,json:{error:'Unavailable'}})
     const base=[{id:'database-role',status:'clear',detail:'Limited runtime role verified.'},{id:'session-residue',status:'attention',detail:'One observed signal.'}]
     const checks=mode==='partial'?[...base,base[1]]:[...base,{id:'auth-pressure',status:'clear',detail:'No bucket above threshold.'}]
     return route.fulfill({json:{observedAt:'2026-12-27T10:00:00.000Z',checks,watch:mode==='partial'?{state:'partial',observedAt:'2026-12-27T09:59:00.000Z'}:{state:'recent',observedAt:'2026-12-27T10:00:00.000Z'}}})
    }
    return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],users:[]}})
   })
   try{
    const page=await context.newPage()
    await page.goto(origin+'/admin/security-guard',{waitUntil:'domcontentloaded'})
    await page.getByRole('heading',{name:'Security Guard',exact:true}).waitFor()
    await page.getByText('Some observations could not be verified.',{exact:true}).waitFor()
    assert.equal(await page.getByText('Not verified',{exact:true}).count(),2)
    await page.getByText(/latest scheduled observation is incomplete/).waitFor()
    assert.equal(await page.getByText('No signal in this check',{exact:true}).count(),1)
    mode='signal'
    await page.getByRole('button',{name:'Refresh guard'}).tap()
    await page.getByText('One or more signals require review.',{exact:true}).waitFor()
    assert.equal(await page.getByText('Review needed',{exact:true}).count(),1)
    await page.getByText(/A recent scheduled observation was recorded/).waitFor()
    const dimensions=await page.locator('[data-security-guard]').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth}))
    assert(dimensions.scroll<=dimensions.client+1,JSON.stringify(dimensions))
    mode='error'
    await page.getByRole('button',{name:'Refresh guard'}).tap()
    await page.getByText('No current observations verified. Do not treat this as clearance.',{exact:true}).waitFor()
    assert.equal(calls,3)
   }finally{await context.close()}
  }
 }finally{await browser.close()}
 console.log('PASS: mobile Security Guard renders attention, unavailable and unverified evidence; refresh is read-only.')
})().catch(error=>{console.error(error);process.exitCode=1})
