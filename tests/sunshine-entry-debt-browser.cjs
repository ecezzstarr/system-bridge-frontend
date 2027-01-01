const assert=require('node:assert/strict')
const {chromium}=require(process.env.WEAVE_PLAYWRIGHT_MODULE||'playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
const pkg={id:'11111111-1111-4111-8111-111111111111',name:'Returning staff fixture',role:'agent',reason:'Returning after platform migration.',evidence_reference:'Verified previous staff ID ABC',state:'requested',requested_amount:'9.000000',approved_amount:null,claimed_amount:null,reviewer_note:null}
async function withRole(role,work){
 const launch=process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--single-process']:['--no-sandbox']}:{}
 const browser=await chromium.launch(launch)
 const context=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 await context.addInitScript(role=>{
   localStorage.setItem('ssb_auth_token','presentation-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify({id:'22222222-2222-4222-8222-222222222222',name:'Staff fixture',role,username:'fixture',email:'fixture@example.invalid'}))
   localStorage.setItem('weave_live_sound_user_paused','1')
 },role)
 let record=role==='admin'?{...pkg}:null
 let published=false
 let reconciled=true
 const calls=[]
 await context.route('**/api/**',route=>{
  const req=route.request(),p=new URL(req.url()).pathname
  if(p==='/api/weave/lifestyles/access')return route.fulfill({json:{success:true,access:{active:false,status:'not_purchased',role}}})
  if(p==='/api/carrier/access')return route.fulfill({json:{success:true,access:{active:false}}})
  if(p==='/api/personal-flame'){
   if(req.method()==='POST'){const payload=req.postDataJSON();if(payload.previewOnly)return route.fulfill({json:{movement:null}});const response=record?.state==='issued'?'Administrations has issued your package. Nothing has been claimed.':'No returning-staff package request is recorded yet.';return route.fulfill({json:{messages:[{role:'assistant',content:response,mode:'native'}],movement:{kind:'inspection',state:'verified',summary:response,directions:[{href:'/weave/lifestyles/sunshine/presence#sunshine-entry-debt',title:'Open my returning-staff package',detail:'Review your own record.',requirements:'Explicit claim.'}]}}})}
   return route.fulfill({json:{messages:[],capabilities:null}})
  }
  if(p==='/api/sunshine/presence')return route.fulfill({json:{cases:[]}})
  if(p==='/api/sunshine/entry-debt'){
   if(req.method()==='POST'){
    const body=req.postDataJSON();calls.push(body)
    if(body.action==='publish'){assert.equal(role,'admin');assert.equal(body.confirmPublication,true);published=true;return route.fulfill({json:{success:true,published}})}
    if(body.action==='request'){assert.equal(published,true);record={...pkg,role,reason:body.reason,evidence_reference:body.evidenceReference,state:'requested'}}
    if(body.action==='issue')record={...pkg,state:'issued',approved_amount:'9.000000'}
    if(body.action==='claim')record={...pkg,state:'claimed',approved_amount:'9.000000',claimed_amount:'9.000000'}
    return route.fulfill({json:{success:true,state:record.state,needsReconciliation:body.action==='request'&&!reconciled}})
   }
   return route.fulfill({json:{published,packages:record?[record]:[],canRequest:published&&(reconciled||role==='bridger'),loanReview:reconciled?'reconciled':role==='bridger'?'needs_reconciliation':'unverified',debt:reconciled?{remaining:record?.state==='claimed'?'0.000000':'9.000000',hasDebt:record?.state!=='claimed'}:null}})
  }
  return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
 })
 const page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',msg=>{if(msg.text().includes('Encountered two children with the same key'))errors.push(msg.text())})
 try{await work(page,calls,()=>{record={...pkg,role,state:'issued',approved_amount:'9.000000'}},()=>{published=true},value=>{reconciled=value});assert.deepEqual(errors,[],'Sunshine desk has no runtime/key errors')}
 finally{await browser.close()}
}
async function main(){
 for (const role of ['agent','bridger']) await withRole(role,async(page,calls,issue,publish,setReconciled)=>{
   await page.goto(origin+'/'+role+'/dashboard',{waitUntil:'domcontentloaded'})
   const workspace=page.locator('[data-flame-primary-workspace="'+role+'"]')
   const shortcut=workspace.getByRole('link',{name:'Returning staff package',exact:true})
   await shortcut.waitFor({timeout:30000})
   assert.equal(await workspace.getAttribute('data-flame-view'),'conversation','package directly accessible before opening workshop tools')
   assert.equal(await shortcut.getAttribute('href'),'/weave/lifestyles/sunshine/presence#sunshine-entry-debt')
   assert((await shortcut.boundingBox()).height>=44,'phone account-package control has a usable touch target')
   assert(await workspace.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'phone Flame instruments fit width')
   await shortcut.click({timeout:30000})
   await page.locator('[data-sunshine-entry-debt]').waitFor({timeout:30000})
   // Preserve the separate original Lifestyle entrance before paid attainment.
   if(role==='agent'){
     await page.goto(origin+'/weave/lifestyles',{waitUntil:'domcontentloaded'})
     const lifestyleShortcut=page.getByRole('link',{name:'Sunshine · Returning staff package →'})
     await lifestyleShortcut.click({timeout:30000})
   }
   const desk=page.locator('[data-sunshine-entry-debt]')
   await desk.getByText('Verified outstanding entry debt:',{exact:false}).waitFor({timeout:30000})
   await desk.getByText('Returning staff package not yet published',{exact:true}).waitFor()
   assert.equal(await desk.getByRole('button',{name:'Request package review'}).count(),0)
   publish();await desk.getByRole('button',{name:'Refresh packages'}).click()
   await desk.getByText('Returning staff package published',{exact:true}).waitFor()
   setReconciled(false);await desk.getByRole('button',{name:'Refresh packages'}).click()
   if(role==='bridger'){
     await desk.getByText('Your opening entry loan is verified.',{exact:false}).waitFor()
     await desk.getByRole('button',{name:'Request package review'}).waitFor()
   }else{
     await desk.getByText('No verified opening entry loan was found.',{exact:false}).waitFor()
     assert.equal(await desk.getByRole('button',{name:'Request package review'}).count(),0)
     assert.equal(await desk.getByRole('link',{name:'Open entry-record support'}).getAttribute('href'),'#sunshine-support-case')
     setReconciled(true);await desk.getByRole('button',{name:'Refresh packages'}).click()
   }
   await desk.getByText('Returning staff package published',{exact:true}).waitFor()
   assert.equal(calls.length,0,'opening the desk never requests or waives a debt')
   await desk.getByRole('button',{name:'Work with Echo at Sunshine'}).click()
   const echo=page.getByRole('region',{name:'Echo workspace conversation'})
   await echo.getByRole('button',{name:'Check my Sunshine package'}).click({timeout:30000})
   await echo.getByText('No returning-staff package request is recorded yet.',{exact:true}).waitFor()
   assert.equal(calls.length,0,'Echo inspection does not submit or claim')
   await page.getByRole('button',{name:'Minimize Echo'}).click()

   await desk.getByLabel('State why you are returning to Weave and your previous staff participation').fill('Returning after migration and previous staff participation.')
   await desk.getByLabel('Previous staff proof or reference').fill('Previous staff reference ABC')
   await desk.getByRole('button',{name:'Request package review'}).click()
   await desk.getByText('Awaiting Administrations',{exact:true}).waitFor()
   assert.equal(calls[0].action,'request')
   if(role==='bridger')await desk.getByText('Proof received.',{exact:false}).waitFor()
   issue();setReconciled(false);await desk.getByRole('button',{name:'Refresh packages'}).click()
   await desk.getByText('Ready to claim',{exact:true}).waitFor()
   assert(await desk.getByRole('button',{name:'Claim staff package'}).isDisabled())
   await desk.getByRole('checkbox').check()
   assert(await desk.getByRole('button',{name:'Claim staff package'}).isDisabled(),'an issued but unreconciled package is not actionable even after explicit confirmation')
   setReconciled(true);await desk.getByRole('button',{name:'Refresh packages'}).click()
   await desk.getByRole('button',{name:'Work with Echo at Sunshine'}).click()
   await echo.getByRole('button',{name:'Help me claim'}).click()
   await echo.getByText('Administrations has issued your package. Nothing has been claimed.',{exact:true}).waitFor()
   assert.equal(calls.length,1,'Echo cannot claim without confirmation')
   await page.getByRole('button',{name:'Minimize Echo'}).click()
   await desk.getByRole('checkbox').check();await desk.getByRole('button',{name:'Claim staff package'}).click()
   await desk.getByText('Debt relief recorded',{exact:true}).waitFor()
   assert.equal(calls[1].action,'claim');assert.equal(calls[1].confirmClaim,true)
   assert(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile desk fits width')
  })
  await withRole('client',async(page,calls)=>{
   await page.goto(origin+'/weave/lifestyles/sunshine/presence#sunshine-entry-debt',{waitUntil:'domcontentloaded'})
   await page.getByRole('heading',{name:'Describe the next step you need help with'}).waitFor({timeout:30000})
   assert.equal(await page.locator('[data-sunshine-entry-debt]').count(),0,'client support does not expose staff package')
   assert.equal(calls.length,0)
  })
  await withRole('admin',async(page,calls)=>{
   await page.goto(origin+'/weave/lifestyles/sunshine/presence',{waitUntil:'domcontentloaded'})
   const desk=page.locator('[data-sunshine-entry-debt]')
   await desk.getByText('Previous staff proof:',{exact:false}).waitFor({timeout:30000})
   assert(await desk.getByRole('button',{name:'Publish returning staff package'}).isDisabled())
   await desk.getByLabel('I authorize publication of the returning staff package opportunity to Agents and Bridgers, without approving individual claims.').check()
   await desk.getByRole('button',{name:'Publish returning staff package'}).click()
   await desk.getByText('Returning staff package published',{exact:true}).waitFor()
   assert.equal(calls[0].action,'publish')
   assert(await desk.getByRole('button',{name:'Issue claimable package'}).isDisabled())
   await desk.getByLabel('Verification reference and decision reason').fill('Verified returning staff identity and previous account.')
   await desk.getByRole('checkbox').check()
   await desk.getByRole('button',{name:'Issue claimable package'}).click()
   await desk.getByText('Ready to claim',{exact:true}).waitFor()
   assert.equal(calls[1].confirmVerifiedReturningStaff,true)
   assert(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile admin desk fits width')
  })
  console.log('PASS: phone Agent and Bridger dashboards reach Sunshine before paid Lifestyle, Client staff-package isolation, publication gate and confirmation, proof request, admin verification, protected issue, explicit claim, receipt and width.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
