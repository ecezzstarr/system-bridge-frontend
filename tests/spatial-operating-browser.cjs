// Presentation-only actual GPU/raycast and fallback test. Every API is mocked;
// this never acts on production accounts, jobs or money.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const {OrthographicCamera,Vector3}=require('three')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const output='presentation-results/spatial'
fs.mkdirSync(output,{recursive:true})
const account=role=>({id:'11111111-1111-4111-8111-111111111111',role,name:'Spatial fixture',username:role+'_fixture',email:'fixture@example.invalid',file_number:role==='client'?'FF-FIXTURE':undefined})
async function contextFixture(browser,role,width){
 const context=await browser.newContext({viewport:{width,height:width===1280?900:800},isMobile:width<768,hasTouch:width<768,reducedMotion:'reduce',serviceWorkers:'block'})
 const user=account(role)
 await context.addInitScript(user=>{localStorage.setItem('ssb_auth_token','spatial-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(user));localStorage.setItem('weave_live_sound_user_paused','1')},user)
 const writes=[]
 await context.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin)return r.abort()
  const p=url.pathname
  if(!p.startsWith('/api/'))return r.continue()
  if(r.request().method()!=='GET'&&r.request().method()!=='HEAD')writes.push(p)
  if(p==='/api/eight/dev')return r.fulfill({json:{operator:true,history:[{role:'eight',content:'The release workstation is available.'}]}})
  if(p==='/api/eight/study')return r.fulfill({json:{brief:null,runningSince:null,latestFinishedAt:null}})
  if(p==='/api/personal-flame')return r.fulfill({json:{messages:[{role:'assistant',content:'Your working tools are ready to open.'}],capabilities:null}})
  if(p==='/api/flame/river-board')return r.fulfill({json:{ready:true,units:0,nativeUnits:0,messages:[{role:'assistant',content:'Your department guide.'}]}})
  if(p==='/api/rate/trx-usd')return r.fulfill({json:{usdPerTrx:.25}})
  return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
 })
 return {context,writes}
}
async function assertNoOverflow(page){assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page must not overflow horizontally')}
async function clickInstrument(page,scene,count,index){
 const canvas=scene.locator('canvas')
 const bounds=await canvas.boundingBox()
 assert(bounds&&bounds.width>100&&bounds.height>120)
 const cols=bounds.width>=620?count:Math.min(2,count),rows=Math.ceil(count/cols)
 const w=cols*2.18+.78,d=rows*2.07+.78
 const camera=new OrthographicCamera(-bounds.width/2,bounds.width/2,bounds.height/2,-bounds.height/2,.1,100)
 camera.position.set(4.5,6.5,12);camera.lookAt(0,.95,0)
 camera.zoom=1;camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
 let mx=0,my=0
 for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])for(const y of [-.23,2.5]){
  const v=new Vector3(x,y,z).project(camera);mx=Math.max(mx,Math.abs(v.x));my=Math.max(my,Math.abs(v.y))
 }
 camera.zoom=Math.max(10,Math.min(.93/mx,.88/my));camera.updateProjectionMatrix()
 const point=new Vector3((index%cols-(cols-1)/2)*2.18,1.1,(Math.floor(index/cols)-(rows-1)/2)*2.07).project(camera)
 const x=bounds.x+(point.x+1)*bounds.width/2,y=bounds.y+(1-point.y)*bounds.height/2
 await page.mouse.click(x,y)
}
async function check(browser,role,width,expectGpu=true){
 const {context,writes}=await contextFixture(browser,role,width)
 try{
  const page=await context.newPage()
  page.on('pageerror',e=>console.log('page error',e.message.slice(0,220)))
  await page.goto(origin+'/'+role+'/dashboard',{waitUntil:'domcontentloaded',timeout:60000})
  const workspace=page.locator('[data-flame-primary-workspace="'+role+'"]')
  await workspace.waitFor({timeout:45000})
  const rack=workspace.locator('[data-flame-spatial-rack]')
  assert.equal(await rack.count(),0,'conversation starts without a mounted 3D scene')
  await workspace.getByRole('button',{name:'Flame instruments',exact:true}).click()
  await rack.waitFor()
  const other=rack.locator('[data-flame-core-select]').last()
  const selected=await other.getAttribute('data-flame-core-select')
  await other.click()
  await workspace.locator('[data-flame-databoard="'+selected+'"]').waitFor({state:'attached'})
  assert.equal(await rack.getAttribute('data-rack-selected'),selected)
  const flameScene=rack.locator('[data-operating-scene]')
  await flameScene.scrollIntoViewIfNeeded()
  await flameScene.locator('canvas').count()
  if(expectGpu)await flameScene.and(page.locator('[data-operating-scene="ready"]')).waitFor({timeout:40000})
  else await flameScene.and(page.locator('[data-operating-scene="fallback"]')).waitFor({timeout:40000})
  await page.screenshot({path:output+'/flame-'+role+'-'+width+(expectGpu?'':'-fallback')+'.png'})
  await workspace.getByRole('button',{name:'Back to chat',exact:true}).click()
  const composer=workspace.locator('[data-flame-composer-input]')
  await composer.waitFor()
  assert(await composer.isVisible())
  await page.evaluate(()=>scrollTo(0,0))
  if(width===360){const b=await composer.boundingBox();assert(b.y+b.height<=800,'real composer stays within the first phone screen')}
  await assertNoOverflow(page)
  assert.equal(await rack.count(),0,'instrument view unmounts on return to chat')
  await workspace.getByRole('button',{name:role==='admin'?'Open workshop directory':'Other workshop tools',exact:true}).click()
  const bay=workspace.locator('[data-operating-bay="department"]')
  await bay.waitFor({timeout:45000})
  assert.equal(await rack.count(),0,'only one WebGL environment mounted')
  const scene=bay.locator('[data-operating-scene]')
  await scene.scrollIntoViewIfNeeded()
  if(expectGpu)await scene.and(page.locator('[data-operating-scene="ready"]')).waitFor({timeout:40000})
  else await scene.and(page.locator('[data-operating-scene="fallback"]')).waitFor({timeout:40000})
  const choices=bay.locator('[data-operating-select]')
  const count=await choices.count()
  assert(count>=2&&count<=4,'bounded equipment bay')
  const target=await choices.nth(1).getAttribute('data-operating-select')
  const start=page.url(),before=writes.length
  if(expectGpu){await clickInstrument(page,scene,count,1);await page.waitForFunction(id=>document.querySelector('[data-operating-bay="department"]')?.getAttribute('data-selected-machine')===id,target,{timeout:5000})}
  else {await choices.nth(1).focus();await page.keyboard.press('Enter')}
  assert.equal(await bay.getAttribute('data-selected-machine'),target)
  assert.equal(page.url(),start,'selecting the machine is not a navigation or transaction')
  assert.equal(writes.length,before)
  const enter=bay.locator('[data-operating-enter]')
  assert.equal(await enter.getAttribute('href'),target)
  await assertNoOverflow(page)
  await bay.screenshot({path:output+'/room-'+role+'-'+width+(expectGpu?'':'-fallback')+'.png'})
  await bay.getByRole('button',{name:'Inspect selected instrument'}).click()
  assert.equal(await bay.getByRole('button',{name:'Return to room overview'}).getAttribute('aria-pressed'),'true')
  await bay.getByRole('button',{name:'Return to room overview'}).click()
  await bay.getByRole('button',{name:'Rotate operating room view'}).click()
  assert.equal(await bay.getAttribute('data-selected-machine'),target)
  assert.equal(await enter.getAttribute('href'),target)
  await enter.click();await page.waitForURL(new URL(target,origin).href,{timeout:30000})
  console.log('PASS',role,width,expectGpu?'real WebGL raycast + model selection + real route':'no-WebGL controls + real route')
 }finally{await context.close()}
}
async function checkPublicPreview(browser,expectGpu){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
 try{
  if(!expectGpu)await context.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return /^webgl|^experimental-webgl/.test(kind)?null:original.call(this,kind,...args)
   }
  })
  await context.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin!==origin)return r.abort()
   if(!url.pathname.startsWith('/api/'))return r.continue()
   return r.fulfill({json:{success:true,active:false,sessionValid:true,items:[],runtime:{config:{loading:{bootMinMs:2000,transitMinMs:2000,autoAdvanceMs:1500}}}}})
  })
  const page=await context.newPage()
  await page.goto(origin+'/file-folder-preview',{waitUntil:'networkidle'})
  await page.locator('[data-environment-content-state="ready"]').waitFor({state:'visible',timeout:10000})
  await page.getByRole('button',{name:'Explore mechanized 3D'}).click()
  if(expectGpu){
   await page.locator('[data-file-folder-model-controls]').waitFor({state:'visible',timeout:60000})
   assert.equal(await page.locator('[data-public-mechanized-file-folder] canvas').count(),1)
   await page.getByRole('button',{name:'Inspect owner workshop'}).click()
   await page.getByRole('button',{name:'Return to estate model'}).waitFor({timeout:60000})
  }else{
   const fallback=page.locator('[data-file-folder-preview-fallback]')
   await fallback.getByRole('status').filter({hasText:'cannot render the 3D model'}).waitFor({state:'visible',timeout:15000})
   await page.waitForFunction(()=>document.querySelector('[data-file-folder-preview-fallback] img')?.naturalWidth>0)
   assert.match(await fallback.locator('img').getAttribute('src'),/standard\.webp/)
   assert.equal(await page.locator('[data-file-folder-model-controls]').count(),0)
  }
  await page.screenshot({path:output+'/public-folder-'+(expectGpu?'workshop':'fallback')+'.png'})
  console.log('PASS public File Folder',expectGpu?'real estate and workshop controls':'decoded tier artwork, no deceptive controls')
 }finally{await context.close()}
}
;(async()=>{
 const path=process.env.WEAVE_BROWSER_EXECUTABLE
 const common=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']
 if(process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless')common.push('--single-process')
 for(const [role,width] of [['admin',1280],['bridger',360],['agent',360],['client',1280]]){
  const browser=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args:common})
  try{await check(browser,role,width)}finally{await browser.close()}
 }
 const publicBrowser=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args:common})
 try{await checkPublicPreview(publicBrowser,true)}finally{await publicBrowser.close()}
 const fallback=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl',...(process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--single-process']:[])]})
 try{await check(fallback,'bridger',360,false)}finally{await fallback.close()}
 const publicFallback=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']})
 try{await checkPublicPreview(publicFallback,false)}finally{await publicFallback.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
