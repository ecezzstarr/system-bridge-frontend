const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')

// Isolated presentation fixtures: no production account, provider, payment or job publication.
const fixtureUser={id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Presentation fixture',email:'fixture@example.invalid'}
function silentWav(){
 const pcm=Buffer.alloc(8000*2*8) // 8 seconds, 8 kHz, mono, 16 bit
 const h=Buffer.alloc(44)
 h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(8000,24);h.writeUInt32LE(16000,28)
 h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
 return Buffer.concat([h,pcm])
}
async function fixture(context,admin){
 if(admin)await context.addInitScript(user=>{
  localStorage.setItem('ssb_auth_token','material-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify(user))
  localStorage.setItem('weave_live_sound_user_paused','1')
 },fixtureUser)
 await context.route('**/__weave_material_fixture.wav',r=>r.fulfill({contentType:'audio/wav',body:silentWav()}))
 await context.route('**/api/**',route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname
  if(p==='/api/dj/broadcast')return route.fulfill({json:{success:true,live:true,flameEventLive:true,elapsedSeconds:0,track:{fileUrl:'/__weave_material_fixture.wav',title:'Long underscore_separated fixture broadcast filename for responsive truncation',artist:'Fixture artist',type:'music'}}})
  if(p==='/api/eight/dev')return route.fulfill({json:{operator:true,history:[{role:'eight',content:'Release evidence is available in the workshop.'}]}})
  if(p==='/api/eight/study')return route.fulfill({json:{brief:null,runningSince:null,latestFinishedAt:null}})
  if(p==='/api/personal-flame')return route.fulfill({json:{messages:[{role:'assistant',content:'Your work is available in the department.'}],capabilities:null}})
  if(p==='/api/flame/river-board')return route.fulfill({json:{ready:true,units:0,nativeUnits:0,messages:[{role:'assistant',content:'A File Folder is your enterprise environment.'}]}})
  if(p==='/api/reach-delivery/requests')return route.fulfill({json:{success:true,jobs:[],managers:[]}})
  if(p==='/api/rate/trx-usd')return route.fulfill({json:{usdPerTrx:.25}})
  return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
 })
}
const noPageOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
const imageHas=(locator,material)=>locator.evaluate((e,m)=>getComputedStyle(e).backgroundImage.includes(m),material)
const rect=locator=>locator.boundingBox()
const output=path.resolve('presentation-results')
module.exports=async function checkMaterialContinuity(browser,origin){
 fs.mkdirSync(output,{recursive:true})
 for(const width of [360,393,1280]){
  const viewport={width,height:width===1280?820:800}
  const publicContext=await browser.newContext({viewport,reducedMotion:'reduce'})
  try{
   await fixture(publicContext,false)
   const page=await publicContext.newPage()
   await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:100000})
   const grounds=page.locator('[data-weave-native-grounds]')
   await grounds.waitFor({timeout:50000})
   assert(await imageHas(grounds.locator('aside').first(),'machined-aluminum.webp'))
   assert(await imageHas(grounds,'limestone.webp'))
   assert(await noPageOverflow(page))
   const text=await grounds.locator('h1').evaluate(el=>getComputedStyle(el).fontFamily)
   assert.match(text,/Manrope|system-ui/,'machine title uses legible operating typography')
   await page.screenshot({path:path.join(output,`material-grounds-${width}.png`)})
   await page.goto(origin+'/file-folder-preview',{waitUntil:'domcontentloaded',timeout:100000})
   const inspection=page.locator('[data-file-folder-inspection-copy]')
   await inspection.waitFor({timeout:50000})
   assert(await imageHas(inspection,'porcelain.webp'))
   const tierSelector=page.getByRole('group',{name:/File Folder tier/i})
   await tierSelector.waitFor()
   for(const tier of ['Standard','Pro','Premium','Plus']){
    const choice=tierSelector.getByRole('button',{name:new RegExp('^'+tier)})
    await choice.click()
    assert.equal(await choice.getAttribute('aria-pressed'),'true')
    const artwork=page.locator('#folder-inspection img').first()
    assert(await artwork.getAttribute('src').then(src=>src.includes(tier.toLowerCase()+'.webp')))
    await artwork.evaluate(img=>img.decode())
    assert(await artwork.evaluate(img=>img.naturalWidth>0),'tier artwork actually decoded')
   }
   assert(await noPageOverflow(page))
   await page.screenshot({path:path.join(output,`material-folder-${width}.png`)})
  }finally{await publicContext.close()}
  const context=await browser.newContext({viewport,reducedMotion:'reduce'})
  try{
   await fixture(context,true)
   const page=await context.newPage()
   await page.goto(origin+'/admin/dashboard',{waitUntil:'domcontentloaded',timeout:100000})
   const board=page.locator('[data-flame-primary-workspace="admin"]')
   await board.waitFor({timeout:50000})
   const model=board.getByRole('combobox',{name:'Flame model'})
   assert(await imageHas(board,'machined-aluminum.webp'))
   for(const name of ['eight','echo','river']){
    await model.selectOption(name)
    const identity=board.locator('[data-flame-identity="'+name+'"]')
    await identity.waitFor({state:'visible',timeout:50000})
    assert(await imageHas(identity,'machined-aluminum.webp'),name+' shares actual chassis rail')
    const input=board.locator('[data-flame-composer-input]')
    await input.waitFor()
    assert.equal(await input.count(),1)
    assert((await rect(input)).width>100,name+' composer remains usable')
    if(width<480){
     await page.evaluate(()=>window.scrollTo(0,0))
     const inputBounds=await rect(input)
     assert(inputBounds.y+inputBounds.height<=viewport.height,name+' composer fits the first phone viewport')
    }
    assert((await rect(identity)).height>28,name+' has visible phone identity')
    assert(await noPageOverflow(page))
    await input.focus()
    await page.keyboard.press('Tab')
    const focus=await page.evaluate(()=>{const el=document.activeElement;return {outline:getComputedStyle(el).outlineStyle,box:getComputedStyle(el).boxShadow,tag:el.tagName}})
    assert(focus.tag!=='BODY'&&(focus.outline!=='none'||focus.box!=='none'),'keyboard focus is visibly indicated')
    await page.evaluate(()=>window.scrollTo(0,0))
    await page.screenshot({path:path.join(output,`material-${name}-${width}.png`)})
   }
   const sound=page.locator('.weave-header [data-weave-inline-live-sound]')
   await sound.waitFor({state:'visible',timeout:30000})
   assert.equal(await sound.count(),1,'one in-flow playback control')
   assert.equal(await page.locator('[data-weave-dj-mirror=true]').isVisible(),false,'no competing floating DJ mirror')
   assert((await rect(sound)).width>=40,'accessible sound control')
   if(width<480){
    const presence=page.locator('[data-phone-chrome=presence] button>span:nth-child(2)>span').first()
    assert(await presence.evaluate(el=>el.scrollWidth<=el.clientWidth),'phone position name remains readable beside in-flow sound')
   }
   if(width===1280){
    await sound.click()
    await page.waitForFunction(()=>document.querySelector('[data-weave-inline-live-sound]')?.getAttribute('aria-pressed')==='true')
    await sound.click()
    await page.waitForFunction(()=>document.querySelector('[data-weave-inline-live-sound]')?.getAttribute('aria-pressed')==='false')
   }
   const flameEntry=page.locator('.weave-header [data-weave-flame-entry]:visible')
   assert.equal(await flameEntry.evaluate(el=>getComputedStyle(el).color),'rgb(27, 51, 70)','header Flame control uses readable deep ink')
   await page.goto(origin+'/admin/job-publishing',{waitUntil:'domcontentloaded',timeout:100000})
   const jobs=page.locator('[data-job-publishing]')
   await jobs.waitFor({timeout:50000})
   await jobs.getByRole('heading',{name:'Job Publishing',exact:true}).waitFor()
   assert(await imageHas(jobs.locator('header').first(),'machined-aluminum.webp'))
   assert(await noPageOverflow(page))
   await page.screenshot({path:path.join(output,`material-job-publishing-${width}.png`)})
   if(width===360){
    await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
    assert.equal(await jobs.locator('header').first().evaluate(el=>getComputedStyle(el).backgroundImage),'none')
    await page.goto(origin+'/admin/dashboard',{waitUntil:'domcontentloaded',timeout:100000})
    await board.waitFor({timeout:50000})
    assert.equal(await board.evaluate(el=>getComputedStyle(el).backgroundImage),'none')
   }
  }finally{await context.close()}
 }
 console.log('PASS: actual Grounds, all File Folder tiers, three Flame boards and A Time job publishing at 360/393/1280; one in-flow DJ and forced-colors surfaces')
}
if(require.main===module){
 const {chromium}=require(process.env.WEAVE_PLAYWRIGHT_MODULE||'playwright')
 ;(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.WEAVE_CHROMIUM?{executablePath:process.env.WEAVE_CHROMIUM,args:['--no-sandbox']}: {})})
  try{await module.exports(browser,process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100')}finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1})
}
