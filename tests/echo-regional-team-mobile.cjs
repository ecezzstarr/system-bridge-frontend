const assert=require('node:assert/strict')
module.exports=async function echoRegionalTeamMobile(browser,origin){
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 const user={id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Fixture',email:'fixture@example.invalid'}
 const manager='22222222-2222-4222-8222-222222222222',lead='33333333-3333-4333-8333-333333333333'
 let saves=0,reads=0
 await context.addInitScript(user=>{
  localStorage.setItem('ssb_auth_token','regional-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify(user))
 },user)
 const movement={kind:'navigation',state:'ready',summary:'No assignment yet.',directions:[{href:'/admin/regional-operations#team-setup',title:'Open regional team setup'}]}
 await context.route('**/api/**',r=>{
  const req=r.request(),path=new URL(req.url()).pathname
  if(path==='/api/eight/study')return r.fulfill({json:{brief:null,latestFinishedAt:null,runningSince:null}})
  if(path==='/api/eight/dev')return r.fulfill({json:{history:[],operator:true}})
  if(path==='/api/personal-flame'){
   if(req.method()==='GET')return r.fulfill({json:{messages:[]}})
   const body=req.postDataJSON()
   assert.equal(body.message,'Set up a regional team')
   if(body.previewOnly)return r.fulfill({json:{movement:null}})
   return r.fulfill({json:{movement,messages:[{role:'user',content:body.message},{role:'assistant',content:'Choose an appointed Regional Manager and an employed Lead Distribution Manager.',movement}]}})
  }
  if(path==='/api/admin/regional-managers'){
   if(req.method()==='GET'){
    reads++
    return r.fulfill({json:{managers:[{id:manager,name:'Regional Fixture'}],leads:[{id:lead,name:'Lead Fixture',manager_id:null}],assistants:[]}})
   }
   saves++
   assert.deepEqual(req.postDataJSON(),{action:'assign_distribution_manager',userId:lead,regionalManagerId:manager,requireUnassigned:true})
   return r.fulfill({json:{success:true,assignment:{regional_manager_user_id:manager,distribution_manager_user_id:lead}}})
  }
  return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
 })
 try{
  const page=await context.newPage()
  await page.goto(origin+'/admin/dashboard',{timeout:100000,waitUntil:'domcontentloaded'})
  const workspace=page.locator('[data-flame-primary-workspace="admin"]')
  const picker=workspace.getByRole('combobox',{name:'Flame model',exact:true})
  if(await picker.count())await picker.selectOption('echo')
  else await workspace.getByRole('tab',{name:/^Echo/}).click({timeout:50000})
  await workspace.getByRole('textbox',{name:'Message Echo',exact:true}).fill('Set up a regional team')
  await workspace.getByRole('button',{name:'Send message',exact:true}).click()
  const setup=workspace.getByRole('region',{name:'Regional team setup',exact:true})
  await setup.getByRole('button',{name:'Choose appointed people'}).waitFor({timeout:30000})
  assert.equal(reads,0)
  await setup.getByRole('button',{name:'Choose appointed people'}).click()
  await setup.getByRole('combobox',{name:'Regional Manager',exact:true}).selectOption(manager)
  await setup.getByRole('combobox',{name:'Lead Distribution Manager',exact:true}).selectOption(lead)
  await setup.getByText('No assistant appointed. This does not delay the team.',{exact:false}).waitFor()
  await setup.getByRole('button',{name:'Review team assignment'}).click()
  assert.equal(saves,0)
  await setup.getByRole('button',{name:'Confirm team assignment'}).click()
  await setup.getByText('Regional Fixture and Lead Fixture are linked. They can start work together.',{exact:true}).waitFor()
  assert.equal(saves,1)
  assert.equal(new URL(page.url()).pathname,'/admin/dashboard')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  console.log('PASS: Echo opens, reviews and confirms the regional pair on mobile without an assistant')
 }finally{await context.close()}
}
