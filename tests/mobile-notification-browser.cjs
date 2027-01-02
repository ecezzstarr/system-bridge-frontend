// Render the real application with synthetic, role-scoped notification API fixtures.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
const id='11111111-1111-4111-8111-111111111111'
const firstId='22222222-2222-4222-8222-222222222222',secondId='33333333-3333-4333-8333-333333333333',olderId='44444444-4444-4444-8444-444444444444'
const title='A Time verification: company work is ready for the next step'
const content='Your private company notification. '+ 'Long message with an unbroken identifier: ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.repeat(6)
const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number)
const luminance=c=>rgb(c).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0)
const contrast=(a,b)=>{const v=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (v[0]+.05)/(v[1]+.05)}
async function run(browser,width,height,role){
 const mobile=width<768,ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.addInitScript(({id,role})=>{if(location.origin.startsWith('http://127.0.0.1:')){localStorage.setItem('ssb_auth_token','notice-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id,role,name:'Notice fixture',email:'fixture@example.invalid'}))}},{id,role})
 const notices=[{id:firstId,type:'company_notification_test',title,content,from_user_name:'WEAVE',link:'/admin/notification-health',is_read:false,created_at:'2026-12-22T10:05:00Z'},{id:secondId,type:'private_message',title:'Second notice',content:'Ordinary company message',is_read:false,created_at:'2026-12-21T12:00:00Z'}]
 const older={id:olderId,type:'private_message',title:'Older direct message',content:'Authorized older company record',is_read:true,created_at:'2026-12-01T12:00:00Z'}
 let unread=13,failPatch=true,failGet=false,patchCalls=0,olderRequests=0
 await ctx.route('**/api/**',route=>{
  const url=new URL(route.request().url())
  if(url.pathname==='/api/notifications'){
   assert.equal(route.request().headers().authorization,'Bearer notice-fixture')
   if(route.request().method()==='PATCH'){
    patchCalls++;if(failPatch)return route.fulfill({status:503,json:{success:false,error:'Fixture write failure'}})
    const b=route.request().postDataJSON();if(b.markAllRead){unread=0;notices.forEach(x=>x.is_read=true)}else for(const n of notices)if(b.notificationIds.includes(n.id)&&!n.is_read){n.is_read=true;unread--}
    return route.fulfill({json:{success:true}})
   }
   if(failGet)return route.fulfill({status:503,json:{success:false,error:'Fixture read failure'}})
   if(url.searchParams.has('id')){const target=url.searchParams.get('id');if(target===olderId)olderRequests++;return route.fulfill({json:{success:true,notification:target===olderId?older:notices.find(n=>n.id===target)||null}})}
   return route.fulfill({json:{success:true,notifications:notices,total:21,unread,hasMore:true,page:0}})
  }
  if(url.pathname==='/api/notifications/push')return route.fulfill({status:503,json:{error:'Phone notifications are not enabled on this host'}})
  return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],users:[],needsAcceptance:false,employment:{active:false}}})
 })
 const page=await ctx.newPage()
 await page.addInitScript(()=>{window.__noticePlays=0;HTMLMediaElement.prototype.play=function(){if(this.src.includes('weave-river-birds'))window.__noticePlays++;return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){}})
 try{
  await page.goto(origin+'/notifications',{waitUntil:'domcontentloaded'})
  const trigger=page.getByRole('button',{name:'Notifications, 13 unread',exact:true})
  await trigger.waitFor({timeout:30000})
  assert.equal(await trigger.count(),1,'One visible bell per viewport')
  assert.equal(await page.locator('[data-weave-new-message-popup]').count(),0,'Initial inbox does not popup')
  await trigger.click()
  const panel=page.getByRole('dialog',{name:'Notifications',exact:true})
  await panel.waitFor()
  assert.equal(await panel.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1}),true,'Panel viewport containment')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Page no horizontal overflow')
  const [ink,bg]=await panel.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]);assert.ok(contrast(ink,bg)>=4.5,'panel text contrast')
  const close=panel.getByRole('button',{name:'Close notifications'});const closeBox=await close.boundingBox();assert.ok(closeBox.width>=44&&closeBox.height>=44,'close hit area')
  await panel.getByText(title,{exact:false}).waitFor()
  const preview=panel.locator('.weave-notice-summary').first();assert.ok(await preview.evaluate(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)*2+2),'Preview stays two lines; full message opens separately')
  if(width===360&&role==='admin'){fs.mkdirSync('presentation-results',{recursive:true});await page.screenshot({path:'presentation-results/notification-mobile-360.png'})}
  await panel.getByRole('link',{name:'View message',exact:true}).first().scrollIntoViewIfNeeded()
  const action=await panel.getByRole('link',{name:'View message',exact:true}).first().boundingBox();assert.ok(action.height>=44,'message hit area')
  const mark=panel.getByRole('button',{name:`Mark ${title} as read`})
  await mark.click();await panel.getByText('Read status was not saved. Please try again.').waitFor();assert.equal(await mark.count(),1)
  failPatch=false;await mark.click();await panel.getByText('12 unread · Your company messages').waitFor();assert.equal(await mark.count(),0)
  assert.equal(patchCalls,2)
  failGet=true;await panel.getByRole('button',{name:'Refresh',exact:true}).click();await panel.getByText('Could not refresh notifications. Your last received messages are kept.').waitFor();assert.equal(await panel.getByText(title,{exact:false}).count(),1)
  failGet=false;await panel.getByRole('button',{name:'Refresh',exact:true}).click();await panel.getByText('Could not refresh notifications. Your last received messages are kept.').waitFor({state:'detached'})
  await close.click();await panel.waitFor({state:'detached'});await page.getByRole('button',{name:'Notifications, 12 unread',exact:true}).waitFor()
  await page.getByRole('button',{name:'Notifications, 12 unread',exact:true}).click();await panel.waitFor();await page.keyboard.press('Escape');await panel.waitFor({state:'detached'})
  await page.getByRole('button',{name:'Notifications, 12 unread',exact:true}).click();await panel.getByRole('link',{name:'View message',exact:true}).first().click()
  await page.waitForURL('**/notifications?open='+firstId)
  const detail=page.getByRole('region',{name:'Full notification message'})
  await detail.getByRole('heading',{name:title,exact:true}).waitFor();await detail.getByText(content,{exact:true}).waitFor()
  if(width<1024){assert.equal(await page.getByRole('region',{name:'Your notification messages'}).isVisible(),false);assert.equal(await detail.getByRole('button',{name:'Back to messages'}).isVisible(),true);await detail.getByRole('button',{name:'Back to messages'}).click();await page.getByRole('region',{name:'Your notification messages'}).waitFor()}
  else assert.equal(await page.getByRole('region',{name:'Your notification messages'}).isVisible(),true)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Inbox no horizontal overflow')
  if(width===360){await page.goto(origin+'/notifications?open='+olderId);await page.getByRole('heading',{name:older.title,exact:true}).waitFor();assert.equal(olderRequests,1);await page.getByRole('button',{name:'Refresh',exact:true}).click();for(let tries=0;olderRequests<2&&tries<50;tries++)await new Promise(resolve=>setTimeout(resolve,100));assert.ok(olderRequests>=2,'Refresh reloads the selected older authorized notification');await page.getByRole('heading',{name:older.title,exact:true}).waitFor();await page.getByRole('region',{name:'Full notification message'}).getByText(older.content,{exact:true}).waitFor()}
  if(width===360&&role==='admin'){
    await page.getByRole('button',{name:'Notifications, 12 unread',exact:true}).waitFor()
    // One genuine unread A Time notice received after the initial inbox poll; test no real network or loan action.
    notices.unshift({id:'55555555-5555-4555-8555-555555555555',type:'entry_loan',title:'Manual entry loan awaiting Administrations',content:'Synthetic private record',is_read:false,created_at:'2027-01-02T18:30:00Z'})
    const popup=page.locator('[data-weave-new-message-popup]')
    await popup.waitFor({timeout:15000});assert.equal(await popup.count(),1)
    assert.equal(await popup.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1}),true)
    assert.equal(await popup.getByText('Synthetic private record').count(),0,'Popup hides private content')
    assert.equal(await page.evaluate(()=>window.__noticePlays),1)
    const dismiss=popup.getByRole('button',{name:'Dismiss new notification'});assert.ok((await dismiss.boundingBox()).height>=44)
    await dismiss.click();await popup.waitFor({state:'detached'});await page.waitForTimeout(5300)
    assert.equal(await page.evaluate(()=>window.__noticePlays),1,'Repeated poll never rings again')
    assert.equal(await popup.count(),0)
    notices.shift()
  }
  console.log(`PASS ${role} ${width}x${height}: viewport, contrast, touch controls, failed read and refresh, exact total, full message navigation`)
 }finally{await ctx.close()}
}
async function main(){
 const args=process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]} : {}
 for(const [w,h,r] of [[320,568,'admin'],[360,640,'admin'],[393,852,'agent'],[667,375,'bridger'],[1280,800,'client']]){
  const browser=await chromium.launch(args)
  try{await run(browser,w,h,r)}finally{await browser.close()}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
