import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createSharedSessions} from './shared-session.mjs'

const origin='https://company.example'
const allowedOrigins=new Set([origin,'https://different.example'])
test('actor binding, exact site opt-in, private mode, revocation and expiry',async()=>{
 let live=origin+'/signin',now=0,closed=0,reads=0,resolveRead
 const control=createSharedSessions({allowedOrigins,clock:()=>now,maxAgeMs:100,openTab:async()=>({
  currentUrl:()=>live,
  userControl:()=>{live=origin+'/account'},
  flameRead:()=>{reads++;return new Promise(resolve=>{resolveRead=resolve})},
  close:()=>{closed++},
 })})
 await assert.rejects(control.start({owner:'owner',url:live,approvedOrigin:'https://different.example'}),{code:'APPROVAL_REQUIRED'})
 const s=await control.start({owner:'owner',url:live,approvedOrigin:origin})
 assert.equal(s.mode,'user')
 assert.throws(()=>control.status('another account',s.id),{code:'NOT_FOUND'})
 await assert.rejects(control.flameRead('owner',s.id),{code:'USER_HAS_CONTROL'})
 assert.equal(reads,0)
 await control.userControl({owner:'owner',id:s.id,input:'test fixture only'})
 live='https://different.example/login'
 await assert.rejects(control.resume({owner:'owner',id:s.id,approvedOrigin:origin}),{code:'SITE_CHANGED'})
 live=origin+'/account'
 await control.resume({owner:'owner',id:s.id,approvedOrigin:origin})
 await assert.rejects(control.userControl({owner:'owner',id:s.id,input:'test'}),{code:'TAKE_CONTROL_FIRST'})
 const read=control.flameRead('owner',s.id)
 await Promise.resolve()
 control.pause('owner',s.id)
 resolveRead('Do not release the in-flight read')
 await assert.rejects(read,{code:'CONTROL_CHANGED'})
 await control.stop('owner',s.id)
 assert.equal(closed,1)
 assert.throws(()=>control.status('owner',s.id),{code:'NOT_FOUND'})
 const next=await control.start({owner:'owner',url:live,approvedOrigin:origin})
 now=100
 await control.sweep()
 assert.equal(closed,2)
 assert.throws(()=>control.status('owner',next.id),{code:'NOT_FOUND'})
})
test('Chromium signs into a fixture in private control and reads the same tab after approval',{skip:process.env.WEAVE_BROWSER_RENDER_TEST!=='1'},async()=>{
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({executablePath:process.env.WEAVE_BROWSER_TEST_EXECUTABLE||undefined})
 let contexts=0,closed=0,reads=0
 try{
  const control=createSharedSessions({allowedOrigins,openTab:async url=>{
   contexts++
   const browserContext=await browser.newContext({serviceWorkers:'block'})
   await browserContext.route('**/*',route=>{
    const req=route.request()
    if(req.url()===origin+'/signin'&&req.method()==='GET')return route.fulfill({contentType:'text/html',body:'<form method="post" action="/account"><label>Passcode <input type="password" name="passcode"></label><button>Sign in</button></form>'})
    if(req.url()===origin+'/account'&&req.method()==='POST'&&req.postData()==='passcode=fixture-only'){
     return route.fulfill({contentType:'text/html',body:'<main>Signed-in account fixture</main>'})
    }
    return route.abort()
   })
   const page=await browserContext.newPage()
   await page.goto(url)
   return {
    currentUrl:()=>page.url(),
    userControl:async()=>{await page.getByLabel('Passcode').fill('fixture-only');await page.getByRole('button',{name:'Sign in'}).click();await page.getByText('Signed-in account fixture').waitFor()},
    flameRead:()=>{reads++;return page.locator('main').innerText()},
    close:()=>{closed++;return browserContext.close()},
   }
  }})
  const started=await control.start({owner:'user',url:origin+'/signin',approvedOrigin:origin})
  await assert.rejects(control.flameRead('user',started.id),{code:'USER_HAS_CONTROL'})
  await control.userControl({owner:'user',id:started.id,input:null})
  assert.equal(reads,0)
  await control.resume({owner:'user',id:started.id,approvedOrigin:origin})
  assert.equal(await control.flameRead('user',started.id),'Signed-in account fixture')
  assert.equal(contexts,1)
  await control.stop('user',started.id)
  assert.equal(closed,1)
 }finally{await browser.close()}
})
