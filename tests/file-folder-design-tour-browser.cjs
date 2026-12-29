// Loopback-only, public read-only conceptual previews. Block every external request.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 for(const width of (process.env.WEAVE_DESIGN_WIDTHS||'320,393,1280').split(',').map(Number)){
  const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']:[]}: {})
  try{
   const context=await browser.newContext({viewport:{width,height:width===1280?900:800},serviceWorkers:'block',reducedMotion:'reduce'})
   const writes=[];let rateOk=true
   await context.route('**/*',async route=>{
    const request=route.request(),u=new URL(request.url())
    if(u.origin!==origin)return route.abort()
    if(request.method()!=='GET') {writes.push(request.method()+u.pathname);return route.abort()}
    if(u.pathname==='/api/rate/trx-usd')return route.fulfill(rateOk?{json:{usdPerTrx:0.25}}:{status:503,json:{usdPerTrx:null}})
    if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false}})
    return route.continue()
   })
   const page=await context.newPage();await page.goto(origin+'/file-folder-preview',{waitUntil:'domcontentloaded',timeout:60000})
   await page.locator('[data-additional-file-folder-concepts] summary').click()
   const tour=page.locator('[data-file-folder-design-tour="twelve-views"]')
   await tour.waitFor()
   await tour.getByRole('button',{name:'Private workshop'}).click()
   assert.equal(await tour.getByRole('button',{name:/^0[1-8] ·/}).count(),8)
   for(let i=1;i<=12;i++){
     await tour.locator('figure img').evaluate(img=>img.decode())
     assert.ok(await tour.locator('figure img').evaluate(img=>img.naturalWidth>0))
     assert.match(await tour.locator('figure img').getAttribute('src'),new RegExp('Weave-'+String(i).padStart(2,'0')))
     if(i<12)await tour.getByRole('button',{name:'Next view'}).click()
   }
   assert.equal(await tour.getByRole('button',{name:/^(09|10|11|12) ·/}).count(),4)
   assert.equal(await tour.getByRole('link',{name:'Browse actual Customer Doors'}).getAttribute('href'),'/market')
   assert.equal(await tour.getByRole('link',{name:'Browse published systems'}).getAttribute('href'),'/system-store')
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   const chooser=page.getByRole('group',{name:'File Folder tiers'})
   const matrix=[
    ['Standard','180–3,000 TRX','$45.00–$750.00 USD','Buy Standard File Folder','/file-folder?tier=standard','standard'],
    ['Pro','Negotiated quote','$1,625.00 USD','Ask about a Pro offer','/support','pro'],
    ['Premium','35,800 TRX','$8,950.00 USD','Continue to Premium checkout','/file-folder?tier=premium','premium'],
    ['Plus','60,000 System Switch','$14,900.50 USD','View Plus quote requirements','/file-folder?tier=plus','plus'],
   ]
   for(const [name,price,estimate,action,href,tier] of matrix){
    await chooser.getByRole('button',{name,exact:true}).click()
    const selected=page.locator('#folder-inspection')
    assert.equal(await selected.getAttribute('data-file-folder-tier'),tier)
    assert.equal(await selected.locator('[data-preview-tier-price]').textContent(),price)
    await selected.locator('[data-preview-tier-estimate]').filter({hasText:estimate}).waitFor()
    assert.equal(await selected.getByRole('link',{name:action,exact:true}).getAttribute('href'),href)
    const preview=selected.locator('figure img').first()
    await preview.evaluate(img=>img.decode())
    assert.ok(await preview.evaluate(img=>img.naturalWidth>0))
    assert.equal(await preview.getAttribute('src'),'/weave/file-folder-preview/account/'+tier+'.webp')
    assert.equal(await selected.getByRole('heading',{name:'Costs to budget separately'}).count(),1)
    assert.equal(await selected.getByRole('heading',{name:'What your purchase provides'}).count(),1)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    if(tier==='plus')assert.match(await selected.innerText(),/Public checkout is disabled for Plus/)
   }
   rateOk=false
   await page.reload({waitUntil:'domcontentloaded'})
   await page.locator('[data-preview-tier-estimate]').filter({hasText:'USD estimate unavailable'}).waitFor()
   await page.goto(origin+'/file-folder-preview?bridgeCode=FixtureCode12',{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('a')).some(a=>a.textContent.includes('Buy Standard File Folder')&&a.href.includes('bridgeCode=FixtureCode12')))
   assert.equal(await page.getByRole('link',{name:'Buy Standard File Folder'}).getAttribute('href'),'/file-folder?bridgeCode=FixtureCode12&tier=standard')
   assert.deepEqual(writes,[])
   console.log(width+'px: all twelve concept views loaded; four exact tier price/estimate and account views, quote gates, referral and no writes passed.')
   await context.close()
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
