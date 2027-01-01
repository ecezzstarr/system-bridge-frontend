// Fixed-clock, local synthetic presentation checks. No real accounts or operations.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const host='Millions Can Be Made in a Day (Parade in Motion)'
const cardHost='Parade in Motion (Millions Can Be Made in a Day)'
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
  await notice.getByText('Hosted by Parade in Motion',{exact:true}).waitFor({state:'visible'})
  assert.match(await notice.innerText(),/Through Carrier/)
  assert.match(await notice.innerText(),/Opening March 1, 2027/)
  assert.equal(await notice.getAttribute('href'),'/company-overview#loop-3')
  for (const n of [1,2]) {
    const link=page.locator('[data-loop-art]').nth(n-1)
    assert.equal(await link.getAttribute('href'),'/company-overview#loop-'+n)
    await link.click()
    await page.locator('#loop-'+n).waitFor({state:'visible'})
    await page.goto(origin+'/')
  }
  await notice.click()
  await page.waitForURL(origin+'/company-overview#loop-3')
  await page.locator('[data-loop-three-opening]').getByText('Hosted by '+cardHost,{exact:true}).waitFor({state:'visible'})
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
// Preserve the real Client work panel, not only the event's entrance.
async function checkClientWork(browser){
 const ctx=await fixture(browser,'client',false)
 const owner='fixture-owner',partner='fixture-partner'
 const record={id:'existing-invitation',status:'pending',direction:'incoming',otherDomainId:partner,requestNote:'Fixture invitation'}
 const project={id:'existing-project',connectionId:'accepted-connection',kind:'system_integration',title:'Existing joint work',status:'active',createdBySelf:true,otherDomainId:partner,ownContribution:false,partnerContribution:true}
 const accepted={id:'accepted-connection',status:'accepted',direction:'outgoing',otherDomainId:partner,requestNote:''}
 const system={id:'system-a',name:'My operating system',systemType:'customer_door'}
 const writes=[]
 try{
  await ctx.route('**/api/client/company-loop-connections',async r=>{
   if(r.request().method()==='POST'){
    const body=r.request().postDataJSON();writes.push(body)
    if(body.action==='respond_connection')record.status='accepted'
    else if(body.action==='contribute_system')project.ownContribution=true
    else throw Error('Unexpected write '+body.action)
    return r.fulfill({json:{success:true}})
   }
   return r.fulfill({json:{success:true,domainId:owner,worldSlot:1,ownerName:'Fixture owner',ownerTier:'standard',collaborationOpen:true,newFormationOpen:false,connections:[record,accepted],projects:[project],ownSystems:[system]}})
  })
  const page=await ctx.newPage()
  await page.clock.setFixedTime(start)
  await page.goto(origin+'/system-switch/world#connections')
  const panel=page.getByRole('dialog',{name:'Community'})
  await panel.getByRole('heading',{name:'My Company Loop Connections'}).waitFor()
  await panel.getByText('Existing invitations and projects can continue.',{exact:false}).waitFor()
  assert.equal(await panel.locator('[data-joint-system-proposal]').count(),0)
  assert.equal(writes.length,0,'Opening the notification destination is read-only')
  await panel.getByRole('button',{name:'Accept',exact:true}).tap()
  await panel.getByText('Client response recorded.',{exact:true}).waitFor()
  assert.deepEqual(writes[0],{action:'respond_connection',connectionId:record.id,response:'accept'})
  await panel.getByLabel('My system for Existing joint work').selectOption(system.id)
  await panel.getByRole('button',{name:'Connect this real active system'}).tap()
  await panel.getByText('My system: contributed',{exact:false}).waitFor()
  assert.deepEqual(writes[1],{action:'contribute_system',projectId:project.id,systemId:system.id})
  assert.equal(writes.length,2)
  await panel.getByRole('button',{name:/Close/}).tap()
  const ground=page.locator('[data-live-company-event-ground="self-upliftment"]')
  await ground.getByRole('button',{name:'My Client connections'}).tap()
  await panel.getByText('My system: contributed',{exact:false}).waitFor()
  assert.equal(writes.length,2)
  console.log('PASS Loop 3 Client notification and owner instrument retain authorized pending and active work; no new formation control')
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
  await checkClientWork(browser)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
