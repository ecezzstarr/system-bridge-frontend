// Run against a loopback compiled app. Synthetic accounts; no live services.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const path=require('node:path')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const user={id:'11111111-1111-4111-8111-111111111111',name:'Long fixture account owner name',file_number:'FF-FIXTURE'}
async function run(browser,w,role,tier){
 const ctx=await browser.newContext({viewport:{width:w,height:800},serviceWorkers:'block',bypassCSP:!!process.env.WEAVE_SHELL_POLISH_STYLESHEET,reducedMotion:'reduce',hasTouch:w<768,isMobile:w<768})
 await ctx.addInitScript(u=>{if(!location.origin.startsWith('http://127.0.0.1:'))return;localStorage.setItem('ssb_auth_token','shell-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(u));localStorage.setItem('weave_live_sound_user_paused','1')},{...user,role,file_folder_tier:tier})
 await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!==origin)return r.abort()
   if(u.pathname==='/api/client/file-folder-entry')return r.fulfill({json:{success:true,active:true}})
   if(u.pathname==='/api/weave/kingdom-identity')return r.fulfill({json:{active:true,identity:{tier,theme:'radiant-blue',clientName:user.name,businessName:'Fixture',palette:{ground:'#162e42',structure:'#476781',accent:'#c7e5ef',glow:'#96cfff',glass:'#a0c3cb',sky:'#0b2435'}}}})
   if(u.pathname==='/api/client/system-switch')return r.fulfill({json:{verified:true,file_folder_tier:tier,client:{...user,role,file_folder_tier:tier},workshop:{title:'Fixture platform',purpose:'Build a service platform',type:'custom'},file_folder_world:{items:[],blueprints:[],inventory:[],builds:[],systems:[],library:[],platformProjects:[],buildFunding:{publicDoorUnlocked:true,buildSpeedMultiplier:1},customerDoor:{formation_status:'building'}}}})
   if(u.pathname==='/api/notifications')return r.fulfill({json:{success:true,notifications:[{id:'22222222-2222-4222-8222-222222222222',type:'private_message',title:'Fixture notification',content:'This is synthetic company information',is_read:false,created_at:'2026-12-22T10:05:00Z'}],total:1,unread:1,hasMore:false,page:0}})
   if(u.pathname==='/api/rate/trx-usd')return r.fulfill({json:{usdPerTrx:.25}})
   if(u.pathname.startsWith('/api/'))return r.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
   return r.request().method()==='GET'?r.continue():r.abort()
 })
 try{
 const p=await ctx.newPage();await p.goto(origin+(role==='client'?'/client/system-switch':'/notifications'),{waitUntil:'domcontentloaded'})
 const header=p.locator('.weave-header[data-weave-account-header="true"]');await header.waitFor({timeout:60000})
 if(role==='client')await p.locator('[data-kingdom-active="true"]').waitFor({timeout:60000})
 // Only for comparison against a previously compiled baseline; normally CI
 // runs without this variable against the actual integrated candidate build.
 if(process.env.WEAVE_SHELL_POLISH_STYLESHEET)await p.addStyleTag({path:path.resolve(process.env.WEAVE_SHELL_POLISH_STYLESHEET)})
 const owner=header.locator('[data-weave-account-owner]:visible'),department=header.locator('[data-weave-account-department]:visible')
 await owner.waitFor();assert.equal(await owner.textContent(),user.name)
 const fonts=await Promise.all([owner,department].map(n=>n.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))))
 assert.ok(fonts[0]>=16&&fonts[1]>=14,JSON.stringify({w,role,fonts}))
 if(w<768){
  const commands=header.locator('[data-weave-phone-order] > :is([data-phone-chrome="interaction"],[data-phone-chrome="value"],[data-weave-flame-entry]),[data-weave-phone-order] [data-phone-chrome="signal"] button,[data-weave-inline-live-sound]')
  const boxes=await commands.evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0).map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})))
  const identity=await header.locator('[data-phone-chrome="presence"]').boundingBox()
  assert.ok(boxes.length>=4)
  for(const b of boxes)assert.ok(b.w>=44&&b.h>=44&&b.y>=identity.y+identity.height-1&&b.x>=0&&b.x+b.w<=w+1,JSON.stringify({w,role,b,identity}))
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(boxes[i].x+boxes[i].w<=boxes[j].x+1||boxes[j].x+boxes[j].w<=boxes[i].x+1,'overlapping command targets')
 }
 if(w>=768){const buttons=await header.locator('button[aria-label]:visible').evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));for(const b of buttons)assert.ok(b.w>=44&&b.h>=44,JSON.stringify({w,role,b}))}
 const identityButton=owner.locator('xpath=ancestor::button');await identityButton.click()
 const menu=header.locator('[data-weave-account-menu]:visible');await menu.waitFor()
 const mb=await menu.boundingBox();assert.ok(mb.x>=0&&mb.x+mb.width<=w+1,JSON.stringify({w,role,mb}))
 for(const b of await menu.locator('a,button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height)))assert.ok(b>=44,'account control target')
 await identityButton.click()
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
 if(process.env.WEAVE_SHELL_SCREENSHOTS&&[393,1280].includes(w))await p.screenshot({path:path.join(process.env.WEAVE_SHELL_SCREENSHOTS,role+'-'+w+'.png')})
 const bell=header.getByRole('button',{name:'Notifications, 1 unread',exact:true})
 if(await bell.isVisible()){await bell.click();const dialog=p.getByRole('dialog',{name:'Notifications',exact:true});await dialog.waitFor();await p.waitForFunction(()=>{const r=document.querySelector('[data-weave-notification-panel]')?.getBoundingClientRect();return r&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1},{},{timeout:8000}).catch(async e=>{console.error('Dialog bounds',role,w,await dialog.evaluate(n=>({box:n.getBoundingClientRect().toJSON(),iw:innerWidth,ih:innerHeight,position:getComputedStyle(n).position,maxHeight:getComputedStyle(n).maxHeight})));throw e});await p.keyboard.press('Escape')}
 console.log('PASS',w,role,tier||'',fonts.join('/'))
 }finally{await ctx.close()}
}
;(async()=>{
 const launch=()=>chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}:{})
 for(const [w,role,tier] of [[320,'admin'],[393,'bridger'],[667,'agent'],[768,'agent'],[1280,'admin'],[393,'client','standard'],[1280,'client','plus']]){const browser=await launch();try{await run(browser,w,role,tier)}finally{await browser.close()}}
 const browser=await launch();try{
 const ctx=await browser.newContext({viewport:{width:393,height:800},serviceWorkers:'block'})
 await ctx.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():new URL(r.request().url()).pathname.startsWith('/api/')?r.fulfill({json:{success:true,active:false}}):r.continue())
 const p=await ctx.newPage();await p.goto(origin,{waitUntil:'domcontentloaded'});assert.equal(await p.locator('[data-weave-account-header="true"]').count(),0);await ctx.close();console.log('PASS public homepage: no account shell')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
