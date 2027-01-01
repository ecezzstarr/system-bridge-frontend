const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')

// Isolated presentation fixtures: no production account, provider, payment or job publication.
const fixtureUser={id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Presentation fixture',username:'admin_fixture',email:'fixture@example.invalid'}
function silentWav(){
 const pcm=Buffer.alloc(8000*2*8) // 8 seconds, 8 kHz, mono, 16 bit
 const h=Buffer.alloc(44)
 h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(8000,24);h.writeUInt32LE(16000,28)
 h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
 return Buffer.concat([h,pcm])
}
async function fixture(context,account){
 if(account)await context.addInitScript(user=>{
  localStorage.setItem('ssb_auth_token','material-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify(user))
  localStorage.setItem('weave_live_sound_user_paused','1')
 },account===true?fixtureUser:account)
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
const departmentLabels=['Hope · Bridger Department','Stability · Agentic Department','Dream Lovely · Client Department','A Time · Administrations Department']
async function assertOwnHeader(page,account,expectedName,department){
 const header=page.locator('[data-weave-account-header]')
 const owner=header.locator('[data-weave-account-owner]:visible')
 const label=header.locator('[data-weave-account-department]:visible')
 await owner.waitFor({state:'visible',timeout:50000})
 assert.equal(await owner.innerText(),expectedName)
 assert.equal(await owner.getAttribute('title'),expectedName)
 assert.equal(await label.innerText(),department)
 assert(await label.evaluate(el=>el.scrollWidth<=el.clientWidth),'department title does not clip')
 const menu=header.getByRole('button',{name:`Open ${expectedName} account controls, ${department}`})
 await menu.waitFor({state:'visible'})
 assert((await rect(menu)).height>=40,'account menu target remains comfortably tappable')
 assert(!(await header.innerText()).includes(account.email),'private email is not a display label')
 assert(await noPageOverflow(page))
 await menu.click()
 const panel=header.locator('[data-weave-account-menu]:visible')
 await panel.waitFor()
 assert((await panel.innerText()).includes(expectedName))
 await panel.getByRole('link',{name:'Department workspace'}).waitFor()
 assert.equal(await panel.getByRole('link',{name:'Department workspace'}).getAttribute('href'),'/'+account.role+'/dashboard')
 await menu.click()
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
   const grounds=page.locator('[data-weave-professional-home]')
   await grounds.waitFor({timeout:50000})
   assert(await imageHas(grounds,'ivory-fibre.webp'))
   assert(await imageHas(grounds.locator('header'),'navy-laurel.webp'))
   const stitches=grounds.locator('[data-loop-art]')
   assert.deepEqual(await stitches.evaluateAll(links=>links.map(el=>el.dataset.loopArt)),['river','furnace','parade'])
   assert(await stitches.evaluateAll(links=>links.every(el=>getComputedStyle(el,'::before').backgroundImage.includes('loop-stitches.webp'))))
   await page.evaluate(async()=>{
    await Promise.all(['ivory-fibre','navy-laurel','loop-stitches'].map(async name=>{
     const image=new Image()
     image.src='/weave/materials/'+name+'.webp'
     await image.decode()
    }))
   })
   assert.equal(await grounds.locator('canvas, a[href="/company-grounds/3d"]').count(),0,'Homepage uses a professional, non-3D entrance')
   if(width===1280)assert(await imageHas(grounds.locator('[data-home-signature]'),'machined-aluminum.webp'))
   assert(await noPageOverflow(page))
   const text=await grounds.locator('h1').evaluate(el=>getComputedStyle(el).fontFamily)
   assert.match(text,/Cormorant/,'company entrance uses its bundled display typography')
   const guide=grounds.locator('[data-weave-participation-guide]')
   await guide.waitFor({state:'visible',timeout:50000})
   assert.deepEqual(await guide.locator('ul').getByRole('link').evaluateAll(els=>els.map(e=>e.getAttribute('href'))),['/register?role=bridger','/register?role=agent','/file-folder-preview','/login?portal=admin'])
   for(const label of departmentLabels)assert((await guide.innerText()).includes(label))
   assert.equal(await page.locator('[data-weave-account-owner]').count(),0,'anonymous grounds does not publish account identity')
   assert.match(await guide.innerText(),/Products, services and physical jobs/)
   assert.match(await guide.innerText(),/does not guarantee jobs or earnings/)
   await page.screenshot({path:path.join(output,`material-grounds-${width}.png`),fullPage:true})
   await page.goto(origin+'/lifestyle',{waitUntil:'domcontentloaded',timeout:100000})
   const lifestyle=page.locator('[data-weave-machine-surface="lifestyle"]')
   await lifestyle.waitFor()
   assert(await imageHas(lifestyle,'machined-aluminum.webp'),'public Lifestyle uses the File Folder alloy')
   const module=lifestyle.locator('[data-weave-machine-module]').first()
   assert(await imageHas(module,'porcelain.webp'),'Lifestyle module is an enamel reading plate')
   assert(await noPageOverflow(page))
   await page.screenshot({path:path.join(output,`material-lifestyle-${width}.png`)})
   await page.goto(origin+'/company-overview',{waitUntil:'domcontentloaded',timeout:100000})
   const overview=page.locator('[data-weave-participation-guide]')
   await overview.waitFor({state:'visible',timeout:50000})
   assert.deepEqual(await overview.getByRole('link').evaluateAll(els=>els.map(e=>e.getAttribute('href'))),['/register?role=bridger','/register?role=agent','/file-folder-preview','/login?portal=admin'])
   assert.match(await overview.innerText(),/trained operational intelligence/)
   for(const label of departmentLabels)assert((await overview.innerText()).includes(label))
   const overviewGrid=overview.locator('[data-company-time-departments]')
   assert.equal(await overviewGrid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),width<640?1:2,'role descriptions use one readable phone column')
   assert.match(await overviewGrid.locator('h3').first().evaluate(el=>getComputedStyle(el).fontFamily),/Weave Manrope/,'role headings match the operating typography')
   if(width<640) {
    const nav=page.locator('[data-weave-company-overview] .weave-home-nav')
    assert((await rect(nav)).height<=128,'public navigation leaves phone space for role details')
    for(const link of await nav.getByRole('link').all()) assert((await rect(link)).height>=40,'public navigation retains comfortable touch targets')
   }
   assert(await noPageOverflow(page))
   await overview.scrollIntoViewIfNeeded()
   await page.screenshot({path:path.join(output,`material-overview-${width}.png`)})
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
   await assertOwnHeader(page,fixtureUser,fixtureUser.name,departmentLabels[3])
   await board.getByRole('button',{name:'Open workshop directory'}).click()
   const adminMachine=page.locator('[data-department-instrument="administrations"]')
   await adminMachine.waitFor({timeout:50000})
   assert(await imageHas(adminMachine.locator('[data-equipment-photo]'),'equipment-photo-atlas.webp'))
   assert(await imageHas(page.locator('[data-unified-workplace]'),'machined-aluminum.webp'))
   const title=page.locator('[data-unified-workplace] h1')
   assert(await title.evaluate(el=>el.scrollWidth<=el.clientWidth),'department title fits')
   if(width<480)assert(await title.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)<=22),'long department title uses a compact phone instrument label')
   assert(await noPageOverflow(page))
   await page.screenshot({path:path.join(output,`material-admin-department-${width}.png`),fullPage:true})
   await board.getByRole('button',{name:'Hide workshop tools'}).click()
   await page.evaluate(()=>window.scrollTo(0,0))
   if(width===360){
    await page.setViewportSize({width:320,height:viewport.height})
    const field=board.locator('[data-flame-composer-input]')
    await field.waitFor()
    await page.waitForFunction(()=>{
     const root=document.querySelector('[data-flame-primary-workspace]')
     const field=root?.querySelector('[data-flame-composer-input]')
     return root?.style.getPropertyValue('--flame-workbench-height')&&
       root.getBoundingClientRect().bottom<=innerHeight+1&&field?.getBoundingClientRect().bottom<=innerHeight+1
    },null,{timeout:10000})
    assert(await noPageOverflow(page))
    await page.setViewportSize(viewport)
   }
   const model=board.getByRole('combobox',{name:'Flame model'})
   assert(await imageHas(board,'machined-aluminum.webp'))
   assert(await imageHas(board,'champagne-brass.webp'),'a real brass joint edges the brushed dashboard')
   assert(!(await imageHas(board,'ivory-fibre.webp')),'the printed card stock stays outside the operating enclosure')
   for(const name of ['eight','echo','river']){
    await model.selectOption(name)
    const identity=board.locator('[data-flame-identity="'+name+'"]')
    await identity.waitFor({state:'visible',timeout:50000})
    assert(await imageHas(identity,'machined-aluminum.webp'),name+' shares actual chassis rail')
    const shell=board.locator('[data-flame-chat-surface="'+name+'"]')
    const reading=shell.locator('[data-flame-reading-channel]:visible').first()
    const record=shell.locator('[data-flame-record]').first()
    await record.waitFor({state:'visible',timeout:50000})
    assert(await imageHas(shell,'machined-aluminum.webp'),name+' conversation has a machine enclosure')
    assert(await imageHas(reading,'machined-aluminum.webp'),name+' glass display has real underlying alloy, including empty space')
    assert(await reading.evaluate(el=>getComputedStyle(el).boxShadow.includes('inset')),name+' reading well is recessed')
    assert(await imageHas(record,'machined-aluminum.webp'),name+' real turn is a glass instrument record')
    assert((await record.evaluate(el=>parseFloat(getComputedStyle(el).borderRadius)))<=5,name+' record is not a rounded paper bubble')
    const recordInk=await record.evaluate(el=>getComputedStyle(el).color)
    const channels=recordInk.match(/\d+/g).slice(0,3).map(Number)
    const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)
    assert((lum([216,228,231])+.05)/(lum(channels)+.05)>=4.5,name+' dark record ink remains accessible against a conservative cool reading plate')
    if(name==='echo'){
     await shell.getByRole('button',{name:'Activity',exact:true}).click()
     await shell.getByRole('heading',{name:'Movement and operations'}).waitFor()
     assert(await imageHas(shell.locator('[data-flame-reading-channel]:visible'),'machined-aluminum.webp'))
     await shell.getByRole('button',{name:'Chat',exact:true}).click()
     await record.waitFor()
    }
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
    assert(focus.tag!=='BODY'&&(focus.outline!=='none'||focus.box!=='none'),name+' keyboard focus is visibly indicated at '+width+'px: '+JSON.stringify(focus))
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
   assert.equal(await flameEntry.evaluate(el=>getComputedStyle(el).color),'rgb(18, 62, 70)','header Flame control uses readable deep ink')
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
    const fallback=board.locator('[data-flame-reading-channel]:visible').first()
    await fallback.waitFor()
    assert.equal(await fallback.evaluate(el=>getComputedStyle(el).backgroundImage),'none')
   }
  }finally{await context.close()}
  for(const [role,name,username,department] of [
   ['bridger','Ada Hope', 'ada_bridger',departmentLabels[0]],
   ['agent','', 'Tobi_Agentic',departmentLabels[1]],
   ['client','Client with a deliberately extraordinarily long personal display name for truncation', 'client_fixture',departmentLabels[2]],
  ]){
   const account={...fixtureUser,role,name,username,email:role+'-not-for-display@example.invalid'}
   const ownContext=await browser.newContext({viewport,reducedMotion:'reduce'})
   try{
    await fixture(ownContext,account)
    const page=await ownContext.newPage()
    await page.goto(origin+'/'+role+'/dashboard',{waitUntil:'domcontentloaded',timeout:100000})
    await assertOwnHeader(page,account,name||username,department)
    await page.getByRole('button',{name:'Other workshop tools'}).click()
    const departmentInstrument=page.locator('[data-department-instrument]')
    await departmentInstrument.waitFor({timeout:50000})
    assert(await imageHas(departmentInstrument.locator('[data-equipment-photo]'),'equipment-photo-atlas.webp'))
    const system=page.locator('[data-unified-workplace]')
    assert(await imageHas(system,'machined-aluminum.webp'))
    assert(await system.locator('[data-department-building-door]').count()>0,'existing workshop routes remain visible')
    assert(await noPageOverflow(page))
    await page.screenshot({path:path.join(output,`material-account-${role}-${width}.png`)})
   }finally{await ownContext.close()}
  }
 }
 console.log('PASS: actual Grounds and Overview role entry guide, four decoded File Folder tiers, three recessed Flame reading boards, A Time job publishing at 360/393/1280; one in-flow DJ and forced-colors surfaces')
}
if(require.main===module){
 const {chromium}=require(process.env.WEAVE_PLAYWRIGHT_MODULE||'playwright')
 ;(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.WEAVE_CHROMIUM?{executablePath:process.env.WEAVE_CHROMIUM,args:['--no-sandbox']}: {})})
  try{await module.exports(browser,process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100')}finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1})
}
