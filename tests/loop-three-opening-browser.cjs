// Fixed-clock, local synthetic presentation checks. No real accounts or operations.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const host='Millions Can Be Made in a Day (Parade in Motion)'
const start=new Date('2027-03-01T00:00:00+01:00')
const routes={admin:'/admin/dashboard',agent:'/agent/dashboard',bridger:'/bridger/dashboard',client:'/client/dashboard'}
const guests={admin:'/login?portal=admin',agent:'/login',bridger:'/login',client:'/client/login'}
async function fixture(browser,role,webgl=true){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 if(role!=='visitor')await ctx.addInitScript(role=>{
  localStorage.setItem('ssb_auth_token','loop-three-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role,name:'Loop 3 fixture'}))
 },role)
 if(!webgl)await ctx.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return /^webgl|^experimental-webgl/.test(kind)?null:original.call(this,kind,...args)}
 })
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin)return r.abort()
  if(!url.pathname.startsWith('/api/'))return r.continue()
  return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false},domains:[]}})
 })
 return ctx
}
async function checkUpcoming(browser){
 const ctx=await fixture(browser,'visitor')
 try{
  const page=await ctx.newPage()
  await page.clock.setFixedTime(new Date(start.getTime()-1))
  await page.goto(origin+'/')
  const notice=page.locator('[data-loop-three-entry]')
  await notice.getByText(new RegExp(host.replace(/[()]/g,'\\$&'))).waitFor({state:'visible'})
  assert.match(await notice.innerText(),/Opening March 1, 2027/)
  assert.equal(await notice.getAttribute('href'),'/company-overview#loop-3')
  await notice.click()
  await page.waitForURL(origin+'/company-overview#loop-3')
  await page.locator('[data-loop-three-opening]').getByText('Hosted by '+host,{exact:true}).waitFor({state:'visible'})
  await page.goto(origin+'/flame-event')
  await page.locator('[data-loop-two-event-design]').waitFor()
  assert.equal(await page.locator('[data-loop-three-parade]').count(),0)
  assert.match(await page.locator('[aria-current="step"]').innerText(),/Country Formation/)
  await page.locator('[data-loop-three-announcement]').waitFor({state:'visible'})
 }finally{await ctx.close()}
}
async function checkOpening(browser,role,webgl){
 const ctx=await fixture(browser,role,webgl)
 try{
  const page=await ctx.newPage()
  await page.clock.setFixedTime(start)
  await page.goto(origin+(role==='visitor'?'/flame-event':role==='client'?'/client/event':'/event'))
  const ground=page.locator('[data-live-company-event-ground="self-upliftment"]')
  await ground.getByRole('heading',{name:'Self Upliftment',exact:true}).waitFor()
  assert.equal(await ground.locator('[data-loop-three-host]').innerText(),'Hosted by '+host)
  const bay=ground.locator('[data-operating-bay="company-loop"]')
  assert.equal(await bay.locator('[data-operating-select]').count(),4)
  const scene=bay.locator('[data-operating-scene]')
  await scene.scrollIntoViewIfNeeded()
  await scene.and(page.locator('[data-operating-scene="'+(webgl?'ready':'fallback')+'"]')).waitFor({timeout:40000})
  assert.equal(await ground.locator('[data-loop-three-announcement]').count(),0)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.match(await ground.locator('[aria-current="step"]').innerText(),/Self Upliftment/)
  for(const department of Object.keys(routes)){
   await bay.locator('[data-operating-select="'+department+'"]').click()
   const enter=bay.locator('[data-operating-enter]')
   if(role==='visitor')assert.equal(await enter.getAttribute('href'),guests[department])
   else if(role===department)assert.equal(await enter.getAttribute('href'),routes[department])
   else {assert.equal(await enter.getAttribute('href'),null);assert.equal(await enter.isDisabled(),true)}
  }
  if(role!=='visitor'){
   await bay.locator('[data-operating-select="'+role+'"]').click()
   await bay.locator('[data-operating-enter]').click()
   await page.waitForURL(new URL(routes[role],origin).href)
  }else{
   fs.mkdirSync('presentation-results',{recursive:true})
   await ground.screenshot({path:'presentation-results/loop-three-parade-'+(webgl?'3d':'fallback')+'.png'})
  }
  console.log('PASS Loop 3',role,webgl?'mechanized scene':'accessible controls', 'and exact department access')
 }finally{await ctx.close()}
}
;(async()=>{
 const path=process.env.WEAVE_BROWSER_EXECUTABLE
 const args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']
 const browser=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args})
 try{
  await checkUpcoming(browser)
  await checkOpening(browser,'visitor',true)
  await checkOpening(browser,'visitor',false)
  for(const role of Object.keys(routes))await checkOpening(browser,role,false)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
