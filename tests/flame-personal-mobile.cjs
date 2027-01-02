const assert=require('node:assert/strict')
const {personalFlameListeningReply}=require('./helpers/load-ts-module.cjs')('lib/personal-flame.ts')

module.exports=async function checkPersonalConversation(browser,origin,width=390,height=844){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<768,hasTouch:width<768,reducedMotion:'reduce',serviceWorkers:'block'})
 const turns=[]
 const submissions=[]
 try{
  await context.addInitScript(()=>{
   localStorage.setItem('ssb_auth_token','presentation-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'client',name:'Personal account fixture'}))
  })
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin!==origin)return route.abort()
   if(!url.pathname.startsWith('/api/'))return route.continue()
   if(url.pathname!=='/api/personal-flame')return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   if(req.method()==='GET')return route.fulfill({json:url.searchParams.get('view')==='conversation'?{
     messages:turns,conversationModelReady:true,
   }:{messages:[{role:'assistant',content:'Existing company work',mode:'native'}]}})
   const body=req.postDataJSON()
   submissions.push(body)
   assert.equal(body.allowExternal,false,'Even stale provider readiness must not activate assisted chat')
   const mode='native'
   const response=personalFlameListeningReply(body.message,turns).text
   turns.push({role:'user',content:body.message,mode,conversationOnly:true},{role:'assistant',content:response,mode,conversationOnly:true})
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
  await talk.click()
  const consent=surface.getByRole('checkbox',{name:'Conversational replies'})
  await surface.getByText(/Native personal conversation stays in Weave/).waitFor()
  assert.equal(await consent.count(),0)
  assert.equal(await input.inputValue(),'')
  assert.equal(await surface.getByText('Existing company work').count(),0)
  await input.fill('Can we talk?')
  await send.click()
  await surface.getByText(/We don’t have to start with a task/).waitFor()
  assert.deepEqual(submissions[0],{message:'Can we talk?',conversationOnly:true,allowExternal:false})
  await input.fill('I have an exam next week')
  await send.click()
  await surface.getByText(/Choose one subject or question/).waitFor()
  await input.fill('What should I do?')
  await send.click()
  await surface.getByText(/Choose one small topic now/).waitFor()
  assert.deepEqual(submissions[1],{message:'I have an exam next week',conversationOnly:true,allowExternal:false})
  assert.deepEqual(submissions[2],{message:'What should I do?',conversationOnly:true,allowExternal:false})
  await input.fill('I started learning to paint.')
  await send.click()
  await surface.getByText('I started learning to paint.',{exact:true}).waitFor()
  assert.deepEqual(submissions[3],{message:'I started learning to paint.',conversationOnly:true,allowExternal:false})
  await work.click()
  await surface.getByText('Existing company work').waitFor()
  assert.equal(await input.inputValue(),'Unsent work draft')
  assert.equal(await surface.getByText('I started learning to paint.').count(),0)
  await talk.click()
  await surface.getByText('I started learning to paint.').waitFor()
  for(const [message,pattern] of [
   ['I spent 82.25 dollars at the supermarket, then got 13.10 back.',/\$69.15 net spending/],
   ['I also bought another item for 10.25.',/\$79.40 net spending/],
   ['Actually, the refund was 12 dollars, not 13.10.',/\$80.50 net spending/],
   ['Convert 7.50 dollars to euros today.',/cannot establish a live exchange rate/],
   ['Use 0.98 euros per dollar.',/€7.35/],
   ['Transfer the amount now.',/Nothing has been submitted/],
   ['Actually, I meant I borrowed a charger, not money.',/item, not a financial loan/],
  ]){
   await input.fill(message);await send.click();await surface.getByText(pattern).waitFor()
   assert.deepEqual(submissions.at(-1),{message,conversationOnly:true,allowExternal:false})
  }
  await surface.getByText('Optional guided plan',{exact:true}).click()
  await surface.getByText(/A valid outline uses the normal guided native reply allowance/).waitFor()
  await input.fill('guide plan: learn chemistry | January 18 | 20 minutes daily | read one lecture');await send.click()
  await surface.getByText(/Guided personal plan · your stated details/).waitFor()
  await input.fill('guide revise: learn chemistry | January 20 | 30 minutes daily | read one lecture');await send.click()
  await surface.getByText(/Target date: January 20/).waitFor()
  assert.deepEqual(submissions.at(-1),{message:'guide revise: learn chemistry | January 20 | 30 minutes daily | read one lecture',conversationOnly:true,allowExternal:false})
  assert.equal(await consent.count(),0)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(new URL(page.url()).pathname,'/flame')
  console.log('PASS: '+width+'×'+height+' native personal study and contextual follow-up, outside model blocked, separate saved chat, and return to work draft')
 }finally{await context.close()}
}
