// Actual compiled UI, all API responses synthetic. No host, accounts, payments
// or outside networking. The known background reconciliation is a zero fixture.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']})
 try{
  for(const width of [320,390,1280]){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
   let reads=0,writes=0
   const now=new Date().toISOString(),expiry=new Date(Date.now()+86400000).toISOString()
   const telemetry={residentWorker:true,windows:true,setupAllowed:false,administrator:false,originProbeAllowed:true,networkRoutesChecked:true,ipv4DefaultRoutePresent:true,ipv6DefaultRoutePresent:false,defaultRouteTableChanged:true,powerRecoverySafe:false}
   const device=(id,label,owned,online,snapshot=telemetry)=>({id,label,owned,online,expires_at:expiry,revoked_at:null,last_seen_at:now,snapshot})
   const a=device('11111111-1111-4111-8111-111111111111','Owner current',true,true)
   const b=device('22222222-2222-4222-8222-222222222222','Other owner',false,true)
   const c=device('33333333-3333-4333-8333-333333333333','Owner stale',true,false)
   const d=device('44444444-4444-4444-8444-444444444444','Owner unknown',true,true,{residentWorker:true,windows:true,setupAllowed:false,administrator:false,originProbeAllowed:true,networkRoutesChecked:false})
   await ctx.addInitScript(()=>{localStorage.setItem('ssb_auth_token','network-browser-synthetic');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'55555555-5555-4555-8555-555555555555',role:'admin',name:'Network fixture'}))})
   await ctx.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin)return route.abort()
    if(!url.pathname.startsWith('/api/'))return route.continue()
    if(url.pathname==='/api/deposit/paystack/reconcile')return route.fulfill({json:{success:true,checked:0,credited:0}})
    if(route.request().method()!=='GET'&&route.request().method()!=='HEAD'){writes++;return route.fulfill({status:403,json:{success:false,error:'Synthetic fixture refuses writes'}})}
    if(url.pathname==='/api/admin/laptop-worker'){reads++;return route.fulfill({json:{success:true,devices:[a,b,c,d],jobs:[],installerSha256:'a'.repeat(64),originInspectionAvailable:true,originDeviceId:a.id,activeWindowsRelease:'b'.repeat(40)}})}
    if(url.pathname==='/api/infrastructure/sovereign-probe')return route.fulfill({json:{success:true,nodes:[],setup:null}})
    return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   })
   try{
    const page=await ctx.newPage()
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.goto(origin+'/admin/sovereign-server',{waitUntil:'domcontentloaded'})
    const surface=page.locator('[data-weave-laptop-worker]')
    const select=surface.getByRole('combobox',{name:'Laptop connection'})
    await select.locator('option',{hasText:'Owner current'}).waitFor({state:'attached'})
    await select.selectOption(a.id)
    const panel=surface.getByText('Local continuity observation',{exact:true})
    await panel.waitFor()
    assert.match(await surface.innerText(),/Default routes: IPv4 present · IPv6 absent/)
    assert.match(await surface.innerText(),/Recent route-table change observed/)
    assert.match(await surface.innerText(),/AC\/battery guard blocks locally approved recovery/)
    assert.match(await surface.innerText(),/observation only, not a repair or release/)
    assert.equal(await surface.getByRole('combobox',{name:'Operation'}).locator('option').filter({hasText:/restart|launch startup|repair|start task/i}).count(),0)
    await panel.scrollIntoViewIfNeeded()
    const box=await panel.boundingBox();assert(box&&box.x>=0&&box.x+box.width<=width+1,'Continuity heading fits viewport')
    await select.selectOption(b.id)
    await panel.waitFor({state:'hidden'});assert.equal(await panel.count(),0)
    await select.selectOption(c.id)
    await panel.waitFor({state:'hidden'})
    await surface.getByText(/Last reported resident connection/).waitFor()
    await select.selectOption(d.id)
    await panel.waitFor()
    await surface.getByText('Route table not verified.').waitFor()
    await surface.getByText(/Power guard not verified/).waitFor()
    await select.selectOption(a.id)
    const before=reads
    await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/laptop-worker'&&r.request().method()==='GET'),surface.getByRole('button',{name:'Refresh laptops'}).click()])
    assert(reads>before,'Refresh is a read-only query')
    assert.equal(writes,0,'No host or payment mutation dispatched')
    assert.deepEqual(errors,[])
    console.log('PASS',width+'px','fresh owner telemetry, privacy/offline boundaries, unverified evidence, no host actions')
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
