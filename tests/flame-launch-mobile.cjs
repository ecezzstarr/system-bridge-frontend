// Synthetic phone-sized browser route fixtures; no public accounts, orders or money.
const assert=require('node:assert/strict')
const target='/flame/launch'
const idFor={client:'11111111-1111-4111-8111-111111111111',bridger:'22222222-2222-4222-8222-222222222222',agent:'33333333-3333-4333-8333-333333333333',admin:'44444444-4444-4444-8444-444444444444'}
const offer='50000000-0000-4000-8000-000000000000'
module.exports=async function checkFlameLaunch(browser,origin){
let record=null
const contexts=[]
async function open(role,pathname=target){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 contexts.push(ctx)
 const user={id:idFor[role],role,name:'Launch fixture',email:'fixture@example.invalid'}
 await ctx.addInitScript(user=>{
  localStorage.setItem('ssb_auth_token','presentation-fixture')
  localStorage.setItem('ssb_auth_user',JSON.stringify(user))
 },user)
 await ctx.route('**/api/**',route=>{
   const req=route.request(), p=new URL(req.url()).pathname
   if(p==='/api/personal-flame'){
     if(req.method()==='GET')return route.fulfill({json:{messages:[],capabilities:{actions:[]}}})
     if(req.postDataJSON().previewOnly)return route.fulfill({json:{movement:null}})
     const movement={kind:'navigation',state:'ready',summary:'Nothing was posted.',directions:[{title:'Open Customer Door launch',href:target}]}
     return route.fulfill({json:{messages:[{role:'assistant',content:'Nothing was posted.',movement}],movement}})
   }
   if(p==='/api/flame/launch'){
     if(req.method()==='GET'){
       const canSee=record&&(role==='client'||role==='bridger'||role==='agent'&&record.state!=='draft'||role==='admin'&&['submitted','reviewing','approved'].includes(record.state))
       const view=record?{...record,my_review:role==='admin'&&record.state==='reviewing',draft:role==='agent'?null:record.draft}:null
       return route.fulfill({json:{cases:canSee?[view]:[],offers:role==='bridger'?[{id:offer,offer:'Pilot offer',door:'Pilot Door'}]:[]}})
     }
     const b=req.postDataJSON()
     if(b.action==='create'){assert.equal(role,'bridger');record={id:b.id,revision:0,offer:'Pilot offer',door_slug:'pilot-door',door_state:'live',availability:'unknown',state:'draft',draft:b.draft}}
     else{
       assert.equal(b.revision,record.revision)
       if(b.action==='share'){assert.equal(role,'client');assert.equal(b.confirm,true);record.state='shared'}
       if(b.action==='stock'){assert.equal(role,'agent');assert.equal(b.confirm,true);record.availability=b.availability}
       if(b.action==='submit'){assert.equal(role,'bridger');assert.equal(b.confirm,true);record.state='submitted'}
       if(b.action==='claim'){assert.equal(role,'admin');record.state='reviewing'}
       if(b.action==='decide'){assert.equal(role,'admin');assert.equal(b.confirm,true);record.state='approved';record.decision_note=b.note}
       record.revision++
     }
     return route.fulfill({json:{id:record.id}})
   }
   return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,authenticated:true,user,permissions:[],employment:{active:false}}})
 })
 const page=await ctx.newPage()
 await page.goto(origin+pathname,{waitUntil:'domcontentloaded'})
 return {page,ctx}
}
 try{
  const h=await open('bridger','/flame'), hope=h.page
  await hope.getByRole('textbox',{name:'Message Echo'}).fill('Prepare a TikTok post for this Customer Door')
  await hope.getByRole('button',{name:'Send message',exact:true}).click()
  await hope.getByRole('button',{name:'Open Customer Door launch'}).click()
  await hope.waitForURL('**/flame/launch')
  await hope.getByLabel('Client’s live product offer').selectOption({label:'Pilot Door · Pilot offer'})
  await hope.getByRole('button',{name:'Prepare a starter caption'}).click()
  assert.match(await hope.getByLabel('Launch draft').inputValue(),/Pilot offer/)
  await hope.getByRole('button',{name:'Save draft for Client review'}).click()
  await hope.getByText('Waiting for Client consent',{exact:true}).waitFor()
  await hope.getByText('Stability: Availability not confirmed',{exact:true}).waitFor()
  const c=await open('client'), client=c.page
  await client.getByRole('button',{name:'Approve this draft for internal review'}).click()
  await client.getByText('Ready for internal submission',{exact:true}).waitFor()
  const a=await open('agent'), agent=a.page
  assert.equal(await agent.getByText('Read launch draft').count(),0)
  await agent.getByLabel('Availability you checked for this offer').selectOption('confirmed')
  await agent.getByRole('button',{name:'Record this observation'}).click()
  await agent.getByText('Availability observation saved.').waitFor()
  await hope.getByRole('button',{name:'Refresh launch status'}).click()
  await hope.getByRole('button',{name:'Submit this draft to A Time'}).click()
  await hope.getByText('Waiting for A Time',{exact:true}).waitFor()
  const t=await open('admin'), time=t.page
  await time.getByRole('button',{name:'Take this review'}).click()
  await time.getByLabel('Decision reason').fill('The offer and availability were verified for review.')
  await time.getByRole('button',{name:'Approve for preparation'}).click()
  await time.getByText('Approved internally',{exact:true}).waitFor()
  await hope.reload({waitUntil:'domcontentloaded'})
  await hope.getByText('A Time: The offer and availability were verified for review.').waitFor()
  assert.equal(await hope.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  console.log('PASS: 390×844 Echo entry, Hope draft, Client consent, Stability check, A Time decision, and resume (synthetic browser fixtures).')
 }finally{await Promise.all(contexts.map(ctx=>ctx.close()))}
}
