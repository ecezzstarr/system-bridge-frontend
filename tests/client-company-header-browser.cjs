// Actual Client File Folder entry with synthetic owner/kingdom evidence.
// No external traffic or live writes.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 for(const width of (process.env.WEAVE_HEADER_WIDTHS||'320,360,393,1280').split(',').map(Number)){
   for(const tier of (process.env.WEAVE_HEADER_TIERS||'standard,pro,premium,plus').split(',')){
    const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']}: {})
    try{
    const user={id:'11111111-1111-4111-8111-111111111111',name:'Platform fixture long owner name',role:'client',file_number:'FF-FIXTURE',file_folder_tier:tier}
    const ctx=await browser.newContext({viewport:{width,height:width===1280?900:800},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:width<768,isMobile:width<768})
    await ctx.addInitScript(u=>{localStorage.setItem('ssb_auth_token','header-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(u));localStorage.setItem('weave_live_sound_user_paused','1')},user)
    await ctx.route('**/*',async route=>{
     const u=new URL(route.request().url())
     if(u.origin!==origin)return route.abort()
     if(u.pathname==='/api/client/file-folder-entry')return route.fulfill({json:{success:true,active:true}})
     if(u.pathname==='/api/weave/kingdom-identity')return route.fulfill({json:{active:true,identity:{tier,theme:'radiant-blue',clientName:user.name,businessName:'Fixture',palette:{ground:'#162e42',structure:'#476781',accent:'#c7e5ef',glow:'#96cfff',glass:'#a0c3cb',sky:'#0b2435'}}}})
     if(u.pathname==='/api/client/system-switch')return route.fulfill({json:{verified:true,file_folder_tier:tier,client:user,workshop:{title:'My independent platform',purpose:'Build a service platform',type:'custom'},file_folder_world:{items:[],blueprints:[],inventory:[],builds:[],systems:[],library:[],platformProjects:[],buildFunding:{publicDoorUnlocked:true,buildSpeedMultiplier:1},customerDoor:{formation_status:'building'}}}})
     if(u.pathname==='/api/rate/trx-usd')return route.fulfill({json:{usdPerTrx:.25}})
     if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
     if(route.request().method()!=='GET')return route.abort()
     return route.continue()
    })
    const page=await ctx.newPage()
    await page.goto(origin+'/client/system-switch',{waitUntil:'domcontentloaded',timeout:120000})
    await page.locator('[data-mechanized-owner-console]').waitFor({timeout:60000})
    await page.locator('[data-kingdom-active="true"]').waitFor()
    const header=page.locator('.weave-header[data-weave-account-header="true"]')
    assert.equal(await header.count(),1)
    assert.match(await header.evaluate(n=>getComputedStyle(n).backgroundImage),/machined-aluminum/)
    const nav=page.locator('.ff-page-chrome')
    const hb=await header.boundingBox(),nb=await nav.boundingBox()
    assert.ok(hb&&nb&&hb.y+hb.height<=nb.y+1,'Company header and navigation must not overlap')
    const back=await page.locator('[data-client-return-weave-open-world]').boundingBox()
    const menu=await page.locator('.ff-page-chrome summary').boundingBox()
    assert.ok(back&&menu&&back.x+back.width<=menu.x+2&&back.height>=44&&menu.height>=44)
    const department=header.locator('[data-weave-account-department]:visible')
    assert.equal(await department.count(),1)
    assert.match(await department.textContent(),/Dream Lovely/)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    if(width<480){
      const phone=header.locator('[data-weave-phone-order]')
      const idbox=await phone.locator('[data-phone-chrome="presence"]').boundingBox()
      const search=await phone.locator('[data-phone-chrome="interaction"]').boundingBox()
      assert.ok(idbox&&search&&idbox.y+idbox.height<=search.y+1,'Use same two-row identity and controls as staff')
    }
    await page.locator('.ff-page-chrome summary').click()
    assert.equal(await page.getByRole('button',{name:'Visit shared System Switch world'}).isVisible(),true)
    assert.equal(await page.getByRole('link',{name:'Publish System'}).getAttribute('href'),'/client/system-store')
    await page.locator('.ff-page-chrome summary').click()
    console.log(width+'px '+tier+': shared company chassis, identity, non-overlapping actions and visible menu passed')
    await ctx.close()
    }finally{await browser.close()}
   }
  }
})().catch(e=>{console.error(e);process.exitCode=1})
