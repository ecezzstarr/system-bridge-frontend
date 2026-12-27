// Exercise the actual public homepage at phone and desktop sizes. Fixtures are
// synthetic; the test never contacts external servers or submits payment.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')

async function fixture(browser,viewport,role){
 const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'})
 if(role)await context.addInitScript(role=>{
  localStorage.setItem('ssb_auth_token','homepage-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role,name:'Homepage fixture'}))
 },role)
 await context.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==origin)return r.abort()
  if(!u.pathname.startsWith('/api/'))return r.continue()
  return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false},domains:[]}})
 })
 return context
}
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  fs.mkdirSync('presentation-results',{recursive:true})
  for(const [width,height] of [[320,640],[360,640],[390,844],[768,1024],[1280,820]]){
   const ctx=await fixture(browser,{width,height})
   try{
    const page=await ctx.newPage()
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'})
    const home=page.locator('[data-weave-professional-home]')
    await home.waitFor()
    const buy=home.getByRole('link',{name:'Buy a File Folder'})
    await buy.waitFor()
    assert.equal(await buy.getAttribute('href'),'/file-folder')
    const box=await buy.boundingBox();assert(box && box.y+box.height<=height,'Purchase is immediately accessible')
    assert(box.height>=44)
    assert.equal(await home.getByRole('link',{name:'Explore File Folders'}).getAttribute('href'),'/file-folder-preview')
    assert.equal(await home.getByRole('link',{name:'Staff access'}).getAttribute('href'),'/login')
    assert.equal(await home.getByRole('link',{name:'Client access'}).getAttribute('href'),'/client/login')
    assert.equal(await home.getByRole('link',{name:'Register with a File Number'}).getAttribute('href'),'/client/register')
    assert.deepEqual(await home.locator('[data-weave-participation-guide] ul a').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),['/register?role=bridger','/register?role=agent','/file-folder-preview','/login?portal=admin'])
    assert.equal(await home.locator('canvas, a[href*="company-grounds/3d"], [data-weave-open-world-home]').count(),0)
    assert.equal(await page.locator('[data-weave-public-download-entry]').count(),0)
    assert(await home.innerText().then(s=>s.trim().split(/\s+/).length<155),'Homepage is concise')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    await page.screenshot({path:'presentation-results/professional-home-'+width+'.png',fullPage:true})
    await home.getByText('Menu',{exact:true}).click()
    for(const [label,href] of [['Carrier','/carrier'],['System Switch','/system-switch/app'],['Lifestyle','/lifestyle'],['Support','/support'],['Install Weave','/download']]){
     assert.equal(await home.getByRole('navigation',{name:'More company destinations'}).getByRole('link',{name:label,exact:true}).getAttribute('href'),href)
    }
    await home.getByText('Menu',{exact:true}).click()
    assert.deepEqual(errors,[])
    if(width===390){await buy.click();await page.waitForURL(origin+'/file-folder')}
    console.log('PASS professional homepage '+width+'×'+height+' with checkout, account entrances, compact navigation and no 3D launch')
   }finally{await ctx.close()}
  }
  for(const role of ['bridger','agent','client','admin']){
   const ctx=await fixture(browser,{width:390,height:844},role)
   try{
    const page=await ctx.newPage();await page.goto(origin)
    const home=page.locator('[data-weave-professional-home]')
    const access=home.getByRole('navigation',{name:'Account access'})
    const own=access.locator('a[href="/'+role+'/dashboard"]')
    await own.waitFor()
    assert.equal(await access.locator('a[href$="/dashboard"]').count(),1)
    assert.equal(await access.getByRole('link',{name:'Open Flame'}).getAttribute('href'),'/flame')
    assert.equal(await home.locator('[data-weave-participation-guide] ul a').count(),0)
   }finally{await ctx.close()}
  }
  console.log('PASS all four authenticated role entrances and private Flame routing')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
