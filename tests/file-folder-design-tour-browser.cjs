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
   const writes=[]
   await context.route('**/*',async route=>{
    const request=route.request(),u=new URL(request.url())
    if(u.origin!==origin)return route.abort()
    if(request.method()!=='GET') {writes.push(request.method()+u.pathname);return route.abort()}
    if(u.pathname==='/api/rate/trx-usd')return route.fulfill({json:{usdPerTrx:0.25}})
    if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false}})
    return route.continue()
   })
   const page=await context.newPage();await page.goto(origin+'/file-folder-preview',{waitUntil:'domcontentloaded',timeout:60000})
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
   assert.deepEqual(writes,[])
   console.log(width+'px: all twelve concept views loaded, private/public navigation and no writes passed.')
   await context.close()
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
