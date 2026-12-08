// Virtual provider and storage: this test never spends live usage.
const assert=require('node:assert/strict')
module.exports=async function checkEchoImageChat(browser,origin){
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 const client={id:'11111111-1111-4111-8111-111111111111',role:'client',name:'Image chat fixture',email:'fixture@example.invalid'}
 await context.addInitScript(user=>{
  localStorage.setItem('ssb_auth_token','presentation-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify(user))
 },client)
 const assetId='22222222-2222-4222-8222-222222222222'
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZsAAAAASUVORK5CYII=','base64')
 let reads=0,reviewed=0,generated=0,ordinary=0
 let personal=[]
 const replyWithMessages=(r,messages)=>r.fulfill({json:{messages}})
 await context.route('**/api/**',r=>{
  const request=r.request(),url=new URL(request.url())
  if(url.pathname==='/api/image-workshop/assets/'+assetId){
   reads++;assert.equal(request.headers().authorization,'Bearer presentation-fixture')
   return r.fulfill({contentType:'image/png',body:png})
  }
  if(url.pathname==='/api/personal-flame'){
   if(request.method()==='GET'){
    if(url.searchParams.get('view')==='conversation')
     return r.fulfill({json:{messages:personal,conversationModelReady:true}})
    return r.fulfill({json:{messages:[],capabilities:{modelStatus:'fixture',actions:[]}}})
   }
   const b=request.postDataJSON()
   assert.equal(b.conversationOnly,true)
   if(b.echoImage){
    const prompt=b.echoImage.prompt
    assert.equal(prompt,'A navy bag on a white table')
    if(b.previewOnly){
     reviewed++;assert.deepEqual(b.echoImage,{prompt})
     return r.fulfill({json:{imageReview:{prompt,units:50}}})
    }
    generated++;assert.equal(b.echoImage.approveProvider,true)
    assert.equal(b.echoImage.units,50)
    assert.equal(typeof b.echoImage.requestId,'string')
    const movement={kind:'execution',state:'verified',summary:'Private image saved.',directions:[],creativeImage:{assetId}}
    personal=[...personal,{role:'user',content:prompt,mode:'native'},{role:'assistant',content:'Your image is ready.',mode:'native',movement}]
    return r.fulfill({json:{messages:personal,movement}})
   }
   ordinary++;assert.equal(b.message,'Help me think of a bag design')
   personal=[{role:'user',content:b.message,mode:'native'},{role:'assistant',content:'A green tote on a table',mode:'native'}]
   return replyWithMessages(r,personal)
  }
  return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
 })
 try{
  const page=await context.newPage()
  await page.goto(origin+'/client/dashboard',{timeout:100000,waitUntil:'domcontentloaded'})
  const echo=page.getByRole('region',{name:'Echo workspace conversation'})
  const input=echo.getByRole('textbox',{name:'Message Echo'})
  await echo.getByRole('button',{name:'Just talk',exact:true}).click({timeout:50000})
  await input.fill('Help me think of a bag design')
  await echo.getByRole('button',{name:'Send message',exact:true}).click()
  await echo.getByText('A green tote on a table',{exact:true}).waitFor()
  assert.equal(ordinary,1)
  await echo.getByRole('button',{name:'Use Echo’s reply as an image brief'}).click()
  const brief=echo.getByRole('region',{name:'Image brief',exact:true})
  const description=brief.getByRole('textbox',{name:'Describe the image'})
  assert.equal(await description.inputValue(),'A green tote on a table')
  await description.fill('A navy bag on a white table')
  await brief.getByRole('button',{name:'Review image request'}).click()
  await brief.getByText(/50 prepaid units/).waitFor()
  assert.equal(reviewed,1);assert.equal(generated,0)
  await brief.getByRole('button',{name:'Generate private image'}).click()
  await echo.getByText('Your image is ready.',{exact:true}).waitFor()
  assert.equal(generated,1)
  await echo.getByRole('button',{name:'View private image'}).click()
  await echo.getByRole('link',{name:'Download PNG'}).waitFor()
  assert.equal(reads,1)
  await page.reload({waitUntil:'domcontentloaded'})
  await echo.getByRole('button',{name:'Just talk',exact:true}).click()
  await echo.getByText('Your image is ready.',{exact:true}).waitFor()
  assert.equal(generated,1)
  await echo.getByRole('button',{name:'Use this brief for a new image'}).click()
  assert.equal(await description.inputValue(),'A navy bag on a white table')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(new URL(page.url()).pathname,'/client/dashboard')
  console.log('PASS: Echo mobile conversation, reviewed generation, private download and reopened brief')
 }finally{await context.close()}
}
