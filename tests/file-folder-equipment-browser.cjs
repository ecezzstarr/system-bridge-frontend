// Loopback only: actual private File Folder UI against synthetic catalog/build records.
// The fixture intercepts every API and all external traffic; no real payment or publication.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const user={id:'11111111-1111-4111-8111-111111111111',name:'Platform fixture',role:'client',file_number:'FF-FIXTURE',file_folder_tier:'standard'}
const buildId='22222222-2222-4222-8222-222222222222'
const projectId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const parts=[
 {item_key:'basic_interface_part',name:'Basic Interface Part',category:'accessible_part',description:'A simple human-operated interface.',price_flame_coin:3,build_effect:'component',effect_value:1},
 {item_key:'manual_route_part',name:'Manual Route Part',category:'accessible_part',description:'A connection between compatible network functions.',price_flame_coin:5,build_effect:'route_capacity',effect_value:1},
 {item_key:'door_foundation_frame',name:'Customer Door Foundation Frame',category:'door_part',description:'Included public entrance frame.',price_flame_coin:0,build_effect:'component',effect_value:0},
 {item_key:'planning_kit',name:'Planning Kit',category:'formation',description:'Required material.',price_flame_coin:5,build_effect:'component'},
 {item_key:'build_speed_15',name:'15 percent boost',category:'acceleration',description:'Optional acceleration.',price_flame_coin:25,build_effect:'speed_boost',effect_value:1.15},
]
const kitFields={required_item_key:'planning_kit',required_item_name:'Planning Kit',required_item_quantity:1,required_item_price_flame_coin:5,required_item_published:true}
const plans=[{...kitFields,blueprint_key:'operations_board',name:'Operations Board',system_type:'operations_board',district:'formation_yard',build_hours:4,description:'An owner operating board.'},{...kitFields,blueprint_key:'route_station',name:'Route Station',system_type:'route_station',district:'network_district',build_hours:72,description:'A routing system.'}]
;(async()=>{
 for(const width of (process.env.WEAVE_EQUIPMENT_WIDTHS||'360,393,1280').split(',').map(Number)){
  const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']:[]}: {})
  try{
   const world={items:parts,blueprints:plans,inventory:[{...parts[0],quantity:0},{...parts[1],quantity:1},{...parts[3],quantity:1}],builds:[{id:buildId,title:'My operations board',blueprint_key:'operations_board',system_type:'operations_board',status:'building',started_at:new Date(Date.now()-3600000).toISOString(),completes_at:new Date(Date.now()+10800000).toISOString(),speed_multiplier:1,applied_parts:[]}],systems:[],platformProjects:[{id:projectId,kind:'hosted_business_platform',title:'Fixture platform',purpose:'A private project brief',completed:0,total:1,technicalLaunchVerified:false,stages:[{blueprintKey:'operations_board',label:'Operations Board',status:'building',buildId,systemId:null}]}],library:[],buildFunding:{publicDoorUnlocked:true,buildSpeedMultiplier:1},customerDoor:{formation_status:'building'}}
   const actions=[];const purchases=new Map();let discardResponse=width===360||width===393
   let hostingState='not_started'
   const height=width===1280?900:width===844?390:800
   const phone=width<768||height<=500
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:phone,isMobile:phone})
   await context.addInitScript(user=>{localStorage.setItem('ssb_auth_token','equipment-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(user));localStorage.setItem('weave_live_sound_user_paused','1')},user)
   await context.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.origin!==origin)return route.abort()
    if(u.pathname==='/api/client/website-studio'){assert.equal(route.request().method(),'GET');if(u.searchParams.get('view')==='operating'){if(hostingState==='unavailable')return route.fulfill({status:503,json:{error:'Offline'}});return route.fulfill({json:{success:true,operating:{state:hostingState,publicPath:hostingState==='published'?'/web/fixture-site':null,membersOpen:hostingState==='published',memberCount:hostingState==='published'?3:0,unpublishedChanges:false}}})}assert.equal(u.searchParams.get('project'),projectId);return route.fulfill({json:{success:true,website:null,members:[],project:{title:'Fixture platform',purpose:'A private project brief'}}})}
    if(u.pathname==='/api/client/file-folder-entry')return route.fulfill({json:{success:true,active:true}})
    if(u.pathname==='/api/client/system-switch')return route.fulfill({json:{verified:true,file_folder_tier:'standard',client:user,workshop:{title:'My independent platform',purpose:'Build a service platform',type:'custom'},file_folder_world:world}})
    if(u.pathname==='/api/client/file-folder-world'){
     if(u.searchParams.has('purchaseRequestId'))return route.fulfill({json:{success:true,purchase:purchases.get(u.searchParams.get('purchaseRequestId'))||{state:'not_confirmed'}}})
     if(route.request().method()==='POST'){
      const body=route.request().postDataJSON();actions.push(body)
      if(body.action==='purchase_item'){
       assert.equal(body.item_key,parts[0].item_key);assert.equal(body.quantity,1);assert.equal(body.quoted_price,'3');assert.match(body.request_id,/^[a-f0-9-]{36}$/i)
       let purchase=purchases.get(body.request_id)
       if(!purchase){world.inventory[0].quantity++;purchase={state:'committed',requestId:body.request_id,orderId:'fixture-order',receiptNumber:'WEAVE-PUR-FIXTURE'};purchases.set(body.request_id,purchase)}
       if(discardResponse){discardResponse=false;return route.abort()}
       return route.fulfill({json:{success:true,world,purchase}})
      }
      else if(body.action==='apply_build_item'){assert.equal(body.item_key,parts[0].item_key);assert.equal(body.build_id,buildId);assert.equal(world.inventory[0].quantity,1);world.inventory[0].quantity--;world.builds[0].applied_parts.push({id:'fixture-part',item_key:parts[0].item_key,name:parts[0].name,effect_type:'component',effect_value:1})}
      else throw new Error('Unexpected fixture write: '+body.action)
     }
     return route.fulfill({json:{success:true,world}})
    }
    if(u.pathname==='/api/rate/trx-usd')return route.fulfill({json:{usdPerTrx:.25}})
    if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
    return route.continue()
   })
   const page=await context.newPage()

   await page.goto(origin+'/client/system-switch',{waitUntil:'domcontentloaded',timeout:60000})
   const ownerConsole=page.locator('[data-mechanized-owner-console]')
   await ownerConsole.waitFor({timeout:45000})
   assert.equal(await ownerConsole.getByText('FF-FIXTURE',{exact:false}).count(),1)
   const allTools=ownerConsole.getByText('All instruments',{exact:true})
   await allTools.click()
   assert.ok(await ownerConsole.getByText('1 building',{exact:true}).count()>0)
   assert.ok(await ownerConsole.getByText('2 pieces in inventory',{exact:true}).count()>0)
   assert.equal(await ownerConsole.getByText('Owner: Platform fixture',{exact:true}).count(),1)
   assert.equal(await ownerConsole.locator('[data-standard-operating-line] [data-machine-station]').count(),12)
   const photos=ownerConsole.locator('[data-standard-instrument-photo]')
   assert.equal(await photos.count(),12,'Each Standard control has a distinct instrument photo')
   assert.equal(new Set(await photos.evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundPosition))).size,12)
   assert.match(await photos.first().evaluate(n=>getComputedStyle(n).backgroundImage),/standard-instrument-photo-atlas\.webp/)

   if(phone){
     await page.evaluate(()=>window.scrollTo(0,0))
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
     const back=await page.locator('[data-client-return-weave-open-world]').boundingBox()
     const menu=await page.locator('.ff-page-actions summary').boundingBox()
     assert.ok(back&&menu&&back.x+back.width<=menu.x+2,'Return and File Folder menu cannot cover each other')
     if(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR){fs.mkdirSync(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/owner-entrance-'+width+'.png'})}
   }
   await ownerConsole.locator('[data-machine-station="connections"]').click()
   await page.locator('[data-file-folder-module-connections]').waitFor()
   assert.equal(await page.getByText('Current movement',{exact:true}).isVisible(),false,'Direct system connections opens the connection panel, not an unrelated control page')
   assert.equal(await page.getByRole('button',{name:'Validate and connect systems'}).isEnabled(),false)
   assert.equal(actions.length,0,'Opening the connection instrument never writes an order or modifies a system')
   await page.locator('.ff-machine-operation-header button').click()
   if(width===360){
     await ownerConsole.getByRole('navigation',{name:'Primary File Folder instruments'}).getByRole('link',{name:'Echo'}).click()
     await page.locator('[data-weave-echo-workspace="inline"] button[aria-expanded="true"]').waitFor()
     await page.getByRole('button',{name:'Minimize Echo'}).click()
     assert.equal(actions.length,0)
   }
   await allTools.click()
   if(phone&&process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR){
     const line=ownerConsole.locator('[data-standard-operating-line]')
     await line.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/owner-instruments-'+width+'.png'})
   }
   await ownerConsole.getByRole("button",{name:"Publish and host"}).click()
   const hosting=ownerConsole.locator('[data-website-operating-instrument]')
   await hosting.getByText('Not started',{exact:true}).waitFor()
   assert.equal(await hosting.getByRole('link',{name:'Open public site'}).count(),0)
   hostingState='published'
   await hosting.getByRole('button',{name:'Refresh hosting status'}).click()
   await hosting.getByText('Published',{exact:true}).waitFor()
   assert.equal(await hosting.getByText('3 registered').count(),1)
   assert.equal(await hosting.getByRole('link',{name:'Open public site'}).getAttribute('href'),'/web/fixture-site')
   hostingState='unavailable'
   await hosting.getByRole('button',{name:'Refresh hosting status'}).click()
   await hosting.getByText('Not verified',{exact:true}).first().waitFor()
   assert.equal(await hosting.getByRole('link',{name:'Open public site'}).count(),0)
   hostingState='private_draft'
   await hosting.getByRole('button',{name:'Refresh hosting status'}).click()
   await hosting.getByText('Private draft',{exact:true}).waitFor()

   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   if(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR){fs.mkdirSync(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/owner-console-'+width+'.png'})}
   await ownerConsole.getByRole("button",{name:"Inspect machinery"}).click()
   const chamber=ownerConsole.locator('[data-operating-bay="file-folder"]')
   const scene=chamber.locator('[data-operating-scene]')
   await scene.scrollIntoViewIfNeeded()
   await scene.and(page.locator('[data-operating-scene="ready"],[data-operating-scene="fallback"]')).waitFor({timeout:45000})
   if(process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless')assert.equal(await scene.getAttribute('data-operating-scene'),'ready','software GPU renders File Folder machinery')
   if(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR)await chamber.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/live-file-folder-bay-'+width+'.png'})
   await chamber.locator('[data-operating-select="parts"]').click()
   assert.equal(await chamber.getAttribute('data-selected-machine'),'parts')
   assert.equal(actions.length,0,'selecting machinery never spends or installs')
   await chamber.locator('[data-operating-enter]').click()
   const bench=page.locator('[data-ff-equipment-bench]')
   await bench.waitFor({timeout:45000})
   const inspector=bench.locator('[data-ff-selected-equipment]')
   await inspector.locator('[data-equipment-mode="part"]').waitFor()
   assert.match(await inspector.locator('[data-equipment-photo]').evaluate(el=>getComputedStyle(el).backgroundImage),/equipment-photo-atlas\.webp/)
   assert.equal(await inspector.getByRole('button',{name:'Install on selected build'}).isEnabled(),false)
   await bench.getByLabel('Active construction').selectOption(buildId)
   await bench.getByRole('button',{name:/Manual Route Part/}).click()
   assert.equal(await inspector.getByText('Not compatible',{exact:true}).count(),1)
   assert.equal(await inspector.getByRole('button',{name:'Install on selected build'}).isEnabled(),false)
   await bench.getByLabel('Search capability parts').fill('Basic Interface')
   await inspector.getByRole('heading',{name:'Basic Interface Part'}).waitFor()
   assert.equal(await inspector.getByText('3 TRX',{exact:true}).count(),1)
   assert.equal(await inspector.getByRole('button',{name:'Install on selected build'}).isEnabled(),false)
   await inspector.getByRole('button',{name:'Acquire · 3 TRX',exact:true}).click()
   const review=page.getByRole('region',{name:'Review equipment purchase'});await review.waitFor()
   assert.match(await review.innerText(),/3 TRX each.*2 Flame units/)
   assert.equal(actions.length,0)
   await review.getByRole('button',{name:'Confirm purchase'}).click()
   if(width===360||width===393){
     const pending=page.getByRole('region',{name:'Pending equipment purchase'})
     await pending.waitFor()
     await page.getByText('Connection interrupted. Your original purchase reference is saved.',{exact:false}).waitFor()
     assert.equal(actions.length,1);assert.equal(purchases.size,1)
     // Same browser storage survives missing response and can recover
     const persisted=await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('weave:equipment-pending:v1:'))?.[1])
     assert.equal(JSON.parse(persisted).request_id,actions[0].request_id)
     if(width===360){
       await pending.getByRole('button',{name:'Retry original purchase'}).click()
       await pending.waitFor({state:'hidden'})
       assert.equal(actions.length,2);assert.equal(actions[0].request_id,actions[1].request_id)
     }else{
       await page.reload({waitUntil:'domcontentloaded'})
       await ownerConsole.waitFor({timeout:45000})
       await allTools.click()
    await ownerConsole.locator('[data-machine-station="parts"]').click()
       await bench.waitFor({timeout:45000})
       await pending.waitFor()
       await pending.getByRole('button',{name:'Check receipt'}).click()
       await pending.waitFor({state:'hidden'})
       assert.equal(actions.length,1,'Reload receipt recovery is read only')
       await bench.getByLabel('Active construction').selectOption(buildId)
       await bench.getByLabel('Search capability parts').fill('Basic Interface')
     }
   }
   await page.waitForFunction(()=>{const button=[...document.querySelectorAll('[data-ff-selected-equipment] button')].find(b=>b.innerText==='Install on selected build');return button&&!button.disabled},null,{timeout:20000})
   await inspector.getByRole('button',{name:'Install on selected build'}).click()
   await page.waitForFunction(()=>{const button=[...document.querySelectorAll('[data-ff-selected-equipment] button')].find(b=>b.innerText==='Install on selected build');return button&&button.disabled})
   assert.deepEqual(actions.map(a=>a.action),[...(width===360?['purchase_item','purchase_item']:['purchase_item']),'apply_build_item'])
   assert.equal(await inspector.getByRole('button',{name:'Install on selected build'}).isEnabled(),false)
   assert.equal(await bench.getByText('Included · 0 TRX').count(),1)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   assert.equal(await bench.evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
   if(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR){fs.mkdirSync(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR,{recursive:true});await inspector.locator('[data-equipment-mode="part"]').scrollIntoViewIfNeeded();await page.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/equipment-'+width+'.png'})}
   await inspector.getByRole('button',{name:'Inspect assembly and fitted parts'}).click()
   await page.locator('[data-file-folder-active-build] [data-equipment-mode="build"]').waitFor()
   assert.ok(await page.getByText('Basic Interface Part',{exact:true}).count()>0)
   if(width===360){
    await page.locator('.ff-machine-operation-header button').click()
    await allTools.click()
    await ownerConsole.locator('[data-machine-station="systems"]').click()
    const inside=page.locator('[data-website-operating-instrument]')
    await inside.getByText('Private draft',{exact:true}).waitFor()
    await page.locator('.ff-machine-operation-header button').click()
    await allTools.click()
    await ownerConsole.locator('[data-machine-station="blueprints"]').click()
    const projectLink=page.getByRole('link',{name:'Use this project in Website Studio'})
    await projectLink.waitFor();assert.equal(await projectLink.getAttribute('href'),'/client/website-studio?project='+projectId)
    await projectLink.click()
    await page.locator('[data-hosting-project-brief]').waitFor()
    assert.equal(await page.getByLabel('Website name').inputValue(),'')
    await page.getByRole('button',{name:'Use project brief'}).click()
    assert.equal(await page.getByLabel('Website name').inputValue(),'Fixture platform')
    assert.equal(await page.getByLabel('About your website').inputValue(),'A private project brief')
    assert.deepEqual(actions.map(a=>a.action),[...(width===360?['purchase_item','purchase_item']:['purchase_item']),'apply_build_item'],'hosting and project handoff perform no hidden writes')
   }
   console.log(width+'px: rendered equipment inspector, exact TRX price, compatibility, acquired inventory, applied part, inclusion and assembly passed.')
   await context.close()
  }finally{await browser.close()}
 }
})().catch(error=>{console.error(error);process.exitCode=1})
