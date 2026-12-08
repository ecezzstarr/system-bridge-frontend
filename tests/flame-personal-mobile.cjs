const assert=require('node:assert/strict')

module.exports=async function checkPersonalConversation(browser,origin){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 const turns=[]
 const submissions=[]
 try{
  await context.addInitScript(()=>{
   localStorage.setItem('ssb_auth_token','presentation-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'client',name:'Personal account fixture'}))
  })
  await context.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.pathname!=='/api/personal-flame')return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   if(req.method()==='GET')return route.fulfill({json:url.searchParams.get('view')==='conversation'?{
     messages:turns,conversationModelReady:true,
   }:{messages:[{role:'assistant',content:'Existing company work',mode:'native'}]}})
   const body=req.postDataJSON()
   submissions.push(body)
   const mode=body.allowExternal?'model':'native'
   turns.push({role:'user',content:body.message,mode},{role:'assistant',content:body.allowExternal?'What did you enjoy most about that?':'What’s on your mind?',mode})
   return route.fulfill({json:{messages:turns,movement:null,mode}})
  })
  const page=await context.newPage()
  await page.goto(origin+'/flame',{waitUntil:'domcontentloaded'})
  const surface=page.getByRole('region',{name:'Echo workspace conversation',exact:true})
  const input=surface.getByRole('textbox',{name:'Message Echo'})
  const send=surface.getByRole('button',{name:'Send message',exact:true})
  const talk=surface.getByRole('button',{name:'Just talk',exact:true}),work=surface.getByRole('button',{name:'Weave tools',exact:true})
  await talk.waitFor({state:'visible'})
  await input.fill('Unsent work draft')
  await talk.tap()
  const consent=surface.getByRole('checkbox',{name:'Conversational replies'})
  await consent.waitFor({state:'visible'})
  assert.equal(await consent.isChecked(),false)
  assert.equal(await input.inputValue(),'')
  assert.equal(await surface.getByText('Existing company work').count(),0)
  await input.fill('Can we talk?')
  await send.tap()
  await surface.getByText('What’s on your mind?',{exact:true}).waitFor()
  assert.deepEqual(submissions[0],{message:'Can we talk?',conversationOnly:true,allowExternal:false})
  await consent.check()
  await input.fill('I started learning to paint.')
  await send.tap()
  await surface.getByText('What did you enjoy most about that?').waitFor()
  assert.deepEqual(submissions[1],{message:'I started learning to paint.',conversationOnly:true,allowExternal:true})
  await work.tap()
  await surface.getByText('Existing company work').waitFor()
  assert.equal(await input.inputValue(),'Unsent work draft')
  assert.equal(await surface.getByText('I started learning to paint.').count(),0)
  await talk.tap()
  await surface.getByText('I started learning to paint.').waitFor()
  assert.equal(await consent.isChecked(),false)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(new URL(page.url()).pathname,'/flame')
  console.log('PASS: 390×844 personal chat, explicit consent, separate saved chat, and return to work draft')
 }finally{await context.close()}
}
