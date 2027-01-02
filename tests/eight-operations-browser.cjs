// Browser contract for Eight's actual A Time entry point, using a synthetic
// operating brief. Never send a real approval, payment, or provider call.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  for(const width of [360,1280]){
   const ctx=await browser.newContext({viewport:{width,height:840},reducedMotion:'reduce',serviceWorkers:'block'})
   let asks=0,otherWrites=0
   try{
    await ctx.addInitScript(()=>{localStorage.setItem('ssb_auth_token','eight-ops-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Eight fixture'}))})
    await ctx.route('**/*',r=>{
     const url=new URL(r.request().url())
     if(url.origin!==origin)return r.abort()
     if(!url.pathname.startsWith('/api/'))return r.continue()
     const method=r.request().method()
     if(url.pathname==='/api/eight/dev'){
      if(method==='GET')return r.fulfill({json:{operator:true,history:[]}})
      assert.equal(method,'POST');asks++
      assert.deepEqual(r.request().postDataJSON(),asks===1?{command:'check company operations'}:{command:'Check it again',priorReadIntent:'operations'})
      return r.fulfill({json:{mode:'native',readIntent:'operations',message:'A Time · Operating brief\nDirect purchase records: 2 waiting for proof review.\nNext work · prioritized review\nReview the original evidence in the owning workshop.\nNo record changed.',
       operationsLinks:['/admin/control-center#bridge','/admin/file-folder-health','/admin/control-center#bridge','https://example.invalid/','/admin/sweep']}})
     }
     if(method!=='GET'&&method!=='HEAD')otherWrites++
     if(url.pathname==='/api/eight/study')return r.fulfill({json:{brief:null,recent:[],runningSince:null}})
     return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
    })
    const page=await ctx.newPage()
    await page.goto(origin+'/admin/dashboard')
    const prepare=page.getByRole('button',{name:'Operating brief',exact:true})
    await prepare.waitFor({state:'visible'})
    await prepare.click()
    const composer=page.getByRole('textbox',{name:'Message Eight'})
    assert.equal(await composer.inputValue(),'check company operations')
    assert.equal(asks,0,'Preparation must not act')
    const writesBefore=otherWrites
    await page.getByRole('button',{name:'Send message to Eight'}).click()
    const links=page.getByRole('navigation',{name:'Review operating handoffs'})
    await links.waitFor({state:'visible'})
    assert.equal(asks,1)
    const handoffs=links.first().getByRole('link')
    assert.equal(await handoffs.count(),2,'Only fixed authorized workshop links appear')
    assert.equal(await handoffs.nth(0).getAttribute('href'),'/admin/control-center#bridge')
    assert.equal(await handoffs.nth(1).getAttribute('href'),'/admin/file-folder-health')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
    assert.equal(await page.getByRole('textbox',{name:'Message Eight'}).count(),1)
    await composer.fill('Check it again')
    await page.getByRole('button',{name:'Send message to Eight'}).click()
    await page.waitForFunction(()=>document.querySelectorAll('[aria-label="Review operating handoffs"]').length===2)
    assert.equal(asks,2)
    await handoffs.first().click()
    await page.waitForURL(url=>url.pathname==='/admin/control-center'&&url.hash==='#bridge')
    assert.equal(asks,2);assert.equal(otherWrites,writesBefore,'Opening the review does not approve anything')
    console.log('PASS',width+'px','native operating brief, safe handoff links and no approval action')
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
