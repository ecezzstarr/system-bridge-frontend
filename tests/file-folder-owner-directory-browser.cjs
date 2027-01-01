// Loopback only: actual private File Folder UI against synthetic catalog/build records.
// The fixture intercepts every API and all external traffic; no real payment or publication.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const user={id:'11111111-1111-4111-8111-111111111111',name:'Platform fixture',role:'client',file_number:'FF-FIXTURE',file_folder_tier:'standard'}
const buildId='22222222-2222-4222-8222-222222222222'
const parts=[
 {item_key:'basic_interface_part',name:'Basic Interface Part',category:'accessible_part',description:'A simple human-operated interface.',price_flame_coin:3,build_effect:'component',effect_value:1},
 {item_key:'manual_route_part',name:'Manual Route Part',category:'accessible_part',description:'A connection between compatible network functions.',price_flame_coin:5,build_effect:'route_capacity',effect_value:1},
 {item_key:'door_foundation_frame',name:'Customer Door Foundation Frame',category:'door_part',description:'Included public entrance frame.',price_flame_coin:0,build_effect:'component',effect_value:0},
 {item_key:'planning_kit',name:'Planning Kit',category:'formation',description:'Required material.',price_flame_coin:5,build_effect:'component'},
 {item_key:'build_speed_15',name:'15 percent boost',category:'acceleration',description:'Optional acceleration.',price_flame_coin:25,build_effect:'speed_boost',effect_value:1.15},
]
const kitFields={required_item_key:'planning_kit',required_item_name:'Planning Kit',required_item_quantity:1,required_item_price_flame_coin:5,required_item_published:true}
const plans=[{...kitFields,blueprint_key:'operations_board',name:'Operations Board',system_type:'operations_board',district:'formation_yard',build_hours:4,description:'An owner operating board.'},{...kitFields,blueprint_key:'route_station',name:'Route Station',system_type:'route_station',district:'network_district',build_hours:72,description:'A routing system.'}]
const out=process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR
const path=require('node:path')
if(out)fs.mkdirSync(out,{recursive:true})

async function readable(locator,minSize,minWeight=0){const s=await locator.first().evaluate(el=>{const c=getComputedStyle(el); return {size:parseFloat(c.fontSize),weight:parseFloat(c.fontWeight)}});assert(s.size>=minSize,JSON.stringify(s));assert(s.weight>=minWeight,JSON.stringify(s));}

async function checkOwner(browser,tier,width){
 const phone=width<741
 const context=await browser.newContext({viewport:{width,height:phone?844:1000},reducedMotion:'reduce',hasTouch:phone,isMobile:phone})
 const owner={...user,file_folder_tier:tier}
 const sound=['premium','plus'].includes(tier)
 const locked=tier==='standard'&&width===393
 const world={
   items:parts,blueprints:plans,inventory:[{...parts[1],quantity:1},{...parts[3],quantity:1}],
   builds:[{id:buildId,title:'My operations board',blueprint_key:'operations_board',system_type:'operations_board',status:'building',
     started_at:new Date(Date.now()-3600000).toISOString(),completes_at:new Date(Date.now()+10800000).toISOString(),speed_multiplier:1,applied_parts:[]}],
   systems:[
     {id:'board',title:'Service board',system_type:'operations_board',status:'active',configuration:{appliedParts:[parts[0]]},entries:[]},
     {id:'routes',title:'Dispatch desk',system_type:'route_station',status:'active',configuration:{appliedParts:[]},entries:[]}
   ],
   platformProjects:[],library:[],buildFunding:{publicDoorUnlocked:!locked,buildSpeedMultiplier:1},
   customerDoor:{formation_status:locked?'funding_gate':'building',enabled:true},
 }
 const actions=[],errors=[]
 let website=null,authorized=true,reads=0
 await context.addInitScript(owner=>{
   if(window!==window.top)return
   localStorage.setItem('ssb_auth_token','equipment-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify(owner))
   localStorage.setItem('weave_live_sound_user_paused','1')
 },owner)
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin!==origin||u.pathname==='/sw.js'||req.headers()['next-router-prefetch'])return route.abort()
   const json=body=>route.fulfill({json:body})
   if(['/api/client/file-folder-entry','/api/client/system-switch','/api/client/website-studio'].includes(u.pathname)){
     assert.equal(req.headers().authorization,'Bearer equipment-fixture')
     if(!authorized)return route.fulfill({status:401,json:{error:'Synthetic owner session unavailable'}})
   }
   switch(u.pathname){
    case '/api/client/file-folder-entry':return json({success:true,active:true})
    case '/api/client/system-switch':return json({verified:true,file_folder_tier:tier,premium_dj_enabled:sound,client:owner,
      workshop:{title:'My independent platform',purpose:'Build a service platform',type:'custom',modules:['Business Store','Orders']},
      bridge_ai:{name:'Echo',purpose:'Fixture'},vault:{balance:0,currency:'TRX'},file_folder:{status:'active'},file_folder_world:world})
    case '/api/client/file-folder-world':
      assert.equal(req.method(),'GET')
      return json({success:true,world})
    case '/api/client/website-studio':
      if(req.method()==='GET'){
        if(u.searchParams.get('view')==='operating')return json({success:true,operating:{state:'not_started'}})
        reads++
        return json({success:true,website,members:[]})
      }
      const body=req.postDataJSON()
      assert.equal(body.action,'save')
      actions.push(body.action)
      website={slug:'fixture-site',draft:body.draft,revision:1,published:false,membersEnabled:false,unpublishedChanges:true}
      return json({success:true,website,members:[]})
    case '/api/rate/trx-usd':return json({usdPerTrx:.25})
   }
   if(u.pathname.endsWith('/earnings'))return json({success:true,summary:{verifiedReceiptsFlameCoin:0,reportedCostFlameCoin:0,
     provisionalRemainderFlameCoin:0,awaitingPayment:0,verifiedSalesCount:0,fulfilledOrders:0},costTotals:[],revenue:[],costs:[]})
   if(u.pathname.startsWith('/api/'))return json({success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}})
   return route.continue()
 })
 const page=await context.newPage()
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(15000)
 const desk=page.locator('[data-mechanized-owner-console]')
 const search=desk.getByRole('searchbox')
 const back=page.locator('.ff-machine-operation-header button').first()
 async function assertOnlyOwnerWorkspace(){
   const privatePage=page.locator('[data-client-private-file-folder="owned-world"]')
   assert.equal(await privatePage.count(),1)
   assert.equal(await privatePage.locator('.ff-scene,[data-file-folder-territory],[data-plus-phone-map],[data-premium-file-folder-entrance],[data-plus-file-folder-entrance]').count(),0)
   assert.doesNotMatch(await privatePage.textContent(),/explore (the )?original (3D )?territory|walk through my territory|return to file folder territory/i)
 }
 async function open(key){
   await desk.locator('[data-directory-open="'+key+'"]').press('Enter')
   await back.waitFor()
   await assertOnlyOwnerWorkspace()
 }
 async function returnToDesk(){
   await back.press('Enter')
   await desk.waitFor()
   await assertOnlyOwnerWorkspace()
   await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-directory-open'))
 }
 async function capture(name){
   if(out)await page.screenshot({path:path.join(out,'owner-'+tier+'-'+width+'-'+name+'.png')})
 }
 await page.goto(origin+'/client/system-switch',{waitUntil:'domcontentloaded'})
 await desk.waitFor()
 await assertOnlyOwnerWorkspace()
 assert.equal(await desk.getAttribute('data-machine-tier'),tier)
 assert.match(await desk.innerText(),/FF-FIXTURE/)
 assert.match(await desk.innerText(),/Owner: Platform fixture/)
 await desk.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
 await readable(desk.locator('.ownerMast h1'),20,750)
 await readable(desk.locator('.ownerMast small'),14,650)
 await readable(desk.locator('.ownerStatus'),15,600)
 await readable(search,16)
 await readable(desk.locator('article h2'),20,750)
 await readable(desk.locator('article p'),16)
 await readable(desk.locator('article button'),16,700)
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await capture('directory')
 await search.fill('My operations board')
 await open('formation')
 await page.locator('[data-file-folder-active-build="'+buildId+'"] [data-equipment-mode="build"]').waitFor()
 await returnToDesk()
 assert(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))
 await search.fill('basic interface part')
 await search.blur()
 await desk.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
 await desk.locator('[data-connected=true]').getByText('Service board',{exact:true}).waitFor()
 const selected=desk.locator('nav button[aria-pressed=true]')
 assert.equal(await selected.count(),1)
 assert.equal(await selected.innerText(),'Build')
 assert.equal(await selected.getAttribute('aria-current'),'true')
 if(phone){
   const category=desk.getByRole('combobox',{name:'Category',exact:true})
   assert.equal(await category.inputValue(),'Build')
   assert.equal(await category.evaluate(el=>getComputedStyle(el.parentElement).position),'sticky')
   assert.match(await desk.locator('.mobileCategory').innerText(),/Parts \/ Attached/)
   assert.equal(await desk.locator('.ownerMast').evaluate(el=>getComputedStyle(el).position),'sticky')
 }else{
   assert.equal(await selected.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 72, 164)')
   assert(await desk.locator('nav button[aria-pressed=false]').evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)')))
   assert.equal(await desk.locator('.ownerPath').innerText(),'Build / Parts / Attached')
 }
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await capture('attachment')
 await desk.getByRole('button',{name:'Inspect Service board'}).click()
 await open('systems')
 await page.getByRole('heading',{name:'Service board',exact:true}).first().waitFor()
 await returnToDesk()
 await search.fill('zzzz')
 await desk.getByText(/No matches/).waitFor()
 await search.fill('')
 await search.press('Tab')
 assert(await page.evaluate(()=>document.activeElement.tagName==='SELECT'))
 if(phone)await desk.getByLabel('Category',{exact:true}).selectOption('Build')
 else await desk.getByRole('button',{name:'Build',exact:true}).click()
 await desk.getByLabel('Class',{exact:true}).selectOption('Parts')
 await desk.getByLabel('Level',{exact:true}).selectOption('Attached')
 await desk.getByRole('heading',{name:'Basic Interface Part'}).waitFor()
 for(const i of width===393?[1,0,1]:[1]){
   await search.fill(parts[i].name)
   if(i===1){
     await desk.locator('[data-connected=false]').waitFor()
     if(width===393&&tier==='standard'){
       await search.blur()
       await desk.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
       await capture('compatible')
     }
   }
   await open('parts')
   await page.locator('[data-ff-selected-equipment="'+parts[i].item_key+'"]').waitFor()
   await returnToDesk()
   assert.equal(await search.inputValue(),parts[i].name)
 }
 if(width===393){
   for(const i of [1,0]){
     await search.fill(plans[i].name)
     await open('blueprints')
     assert.equal(await page.getByLabel('Search blueprints',{exact:true}).inputValue(),plans[i].blueprint_key)
     if(locked)await page.locator('a[href="/client/deposit"]:visible').first().waitFor()
     await returnToDesk()
   }
   await search.fill('Dispatch desk')
   await open('systems')
   await page.getByRole('heading',{name:'Dispatch desk',exact:true}).first().waitFor()
   await returnToDesk()
   await search.fill('Customer Door Foundation Frame')
   await open('parts')
   await page.getByText('Included · 0 TRX',{exact:true}).waitFor()
   assert.equal(await page.locator('[data-ff-selected-equipment]').count(),0)
   await returnToDesk()
 }
 const stations={command:'Control room',blueprints:'Blueprint Foundry',materials:'Materials Depot',parts:'Build Parts',formation:'Formation Yard',
   boost:tier==='standard'?'Boost Bay':'Acceleration Bay',systems:'Part Systems',connections:'System connections',flame:'Flame workspace',
   commerce:'Orders and earnings',enterprise:'Enterprise and Legion',library:'Formation intelligence'}
 if(sound)stations.sound='Sound Room'
 for(const [key,name] of Object.entries(stations)){
   await search.fill(name)
   await desk.locator('[data-directory-open="'+key+'"]').waitFor()
   if(width===393){await open(key);await returnToDesk();console.log('OPEN',tier,key)}
 }
 await search.fill('Sound Room')
 assert.equal(await desk.locator('[data-directory-open="sound"]').count(),sound?1:0)
 await desk.getByRole('button',{name:'Publish and host'}).click()
 await desk.locator('[data-website-operating-instrument]').waitFor()
 assert.deepEqual(actions,[])
 if(locked){
   assert.match(await desk.locator('.ownerStatus').innerText(),/Public Customer Door · Funding gate/)
   const studio=desk.getByRole('link',{name:'Website Studio',exact:true})
   assert.equal(await studio.getAttribute('href'),'/client/website-studio')
   await studio.click()
   await page.getByRole('heading',{name:'01 · Design site'}).waitFor()
   await page.getByLabel('Website name').fill('Aurelia Studio')
   await page.getByLabel('Headline').fill('Independent business platform')
   await page.getByLabel('About your website').fill('A practical place for customers to discover our services.')
   await page.getByRole('button',{name:'Save private draft'}).click()
   await page.getByText('Draft saved privately. The public website has not changed.').waitFor()
   await page.reload({waitUntil:'domcontentloaded'})
   await page.locator('input[value="Aurelia Studio"]').waitFor()
   assert.equal(await page.getByLabel('Headline').inputValue(),'Independent business platform')
   assert.deepEqual(actions,['save'])
   assert.ok(reads>=2)
   assert.equal(website.published,false)
   assert.equal(await page.getByRole('link',{name:/fixture-site/}).count(),0)
   await page.getByLabel('Website name').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
   await capture('draft')
   authorized=false
   await page.goto(origin+'/client/system-switch',{waitUntil:'domcontentloaded'})
   await page.getByText('Synthetic owner session unavailable',{exact:false}).first().waitFor()
   assert.equal(await desk.count(),0)
   console.log('PASS funding gate, private draft reload and unauthorized entry')
 }
 assert.deepEqual(errors,[])
 console.log('PASS',tier,width)
 await context.close()
}

;(async()=>{
 for(const tier of ['standard','pro','premium','plus'])for(const width of [393,320,1280]){
   console.log('Testing',tier,width)
   const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{
     executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?
       ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']:[]
   }:{})
   try{await checkOwner(browser,tier,width)}finally{await browser.close()}
 }
})().catch(error=>{console.error(error);process.exitCode=1})
