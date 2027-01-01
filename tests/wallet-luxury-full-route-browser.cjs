const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const receiving='T'+'A'.repeat(33)
const out=process.env.WEAVE_WALLET_SCREENSHOT_DIR
// An existing background reconciliation check is not a new deposit or withdrawal submission. It is intercepted like every API.
const isNewPayment=p=>/^\/api\/(?:deposit\/(?:tron|paystack)|wallet\/withdraw(?:\/opay)?)$/.test(p)
if(out)fs.mkdirSync(out,{recursive:true})
async function test(browser,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,serviceWorkers:'block',reducedMotion:'reduce'})
 let ready=false;const writes=[]
 const user={id:'11111111-1111-4111-8111-111111111111',role:'client',name:'Synthetic Wallet Owner',username:'fixture_client',email:'fixture@example.invalid',file_number:'FF-FIXTURE'}
 await context.addInitScript(u=>{localStorage.setItem('ssb_auth_token','wallet-luxury-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(u));localStorage.setItem('weave_live_sound_user_paused','1')},user)
 await context.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url());if(u.origin!==origin||u.pathname==='/sw.js'||req.headers()['next-router-prefetch'])return r.abort()
  if(!u.pathname.startsWith('/api/'))return r.continue()
  if(req.method()!=='GET'&&req.method()!=='HEAD'){writes.push(u.pathname);if(isNewPayment(u.pathname))return r.fulfill({status:400,json:{error:'Fixture prohibits payment submission'}});return r.fulfill({json:{success:true,active:false,sessionValid:true}})}
  if(u.pathname==='/api/wallet/balance')return r.fulfill({json:{success:true,trxBalance:123.456,recordedAt:'2027-01-01T13:00:00Z'}})
  if(u.pathname==='/api/rate/trx-usd')return r.fulfill({json:{usdPerTrx:.3}})
  if(u.pathname==='/api/deposit/tron')return r.fulfill({json:{success:true,fundingEnabled:ready,companyTrxWallet:ready?receiving:null}})
  if(u.pathname==='/api/wallet/history')return r.fulfill({json:{success:true,entries:[],nextCursor:null,readAt:'2027-01-01T13:00:00Z'}})
  return r.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
 })
 const page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(origin+'/wallet/deposit-withdraw',{waitUntil:'domcontentloaded',timeout:60000})
 const wallet=page.locator('[data-wallet-workspace]');await wallet.waitFor({timeout:60000})
 await wallet.locator('[data-funding-state="blocked"]').waitFor()
 assert.match(await wallet.innerText(),/Do not send payment/)
 assert(!((await wallet.innerText()).includes(receiving)))
 assert.equal(await wallet.getByRole('button',{name:'Submit TRX deposit for verification'}).isEnabled(),false)
 ready=true;await wallet.getByRole('button',{name:'Refresh deposit availability'}).click()
 await wallet.locator('[data-funding-state="ready"]').waitFor()
 assert((await wallet.innerText()).includes(receiving))
 const controls=await wallet.locator('button:visible').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent,size:parseFloat(getComputedStyle(n).fontSize),h:n.getBoundingClientRect().height})))
 const primary=controls.find(x=>x.text.includes('Submit TRX deposit'))
 assert(primary&&primary.size>=14&&primary.h>=44,JSON.stringify(primary))
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 if(out&&width!==320)await page.screenshot({path:path.join(out,'wallet-full-'+width+'.png'),fullPage:true})
 if(width<768){
  const amount=wallet.getByLabel('Exact amount sent (TRX)'),hash=wallet.getByLabel('TRON transaction hash')
  await amount.fill('10');await hash.fill('a'.repeat(64))
  await wallet.getByRole('button',{name:'Records',exact:true}).click()
  assert(await wallet.locator('#wallet-financial-record').isVisible())
  assert.equal(await wallet.locator('#wallet-movement-instrument').isVisible(),false)
  await wallet.getByRole('button',{name:'Deposit',exact:true}).click()
  assert.equal(await amount.inputValue(),'10');assert.equal(await hash.inputValue(),'a'.repeat(64))
 }else{
  assert(await wallet.locator('#wallet-financial-record').isVisible())
  assert(await wallet.locator('#wallet-movement-instrument').isVisible())
 }
 await wallet.getByRole('button',{name:'Withdraw',exact:true}).click()
 await wallet.getByLabel('Withdrawal amount (TRX)').waitFor()
 const label=await wallet.getByLabel('Withdrawal amount (TRX)').evaluate(el=>({size:parseFloat(getComputedStyle(el).fontSize),h:el.getBoundingClientRect().height}))
 assert(label.size>=14&&label.h>=44,JSON.stringify(label))
 assert.deepEqual(writes.filter(isNewPayment),[]);assert.deepEqual(errors,[])
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASS actual wallet route',width,'blocked/ready, history, withdraw controls, no payment submissions',primary,label)
 await context.close()
}
;(async()=>{for(const w of [320,393,1280]){const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}:{})
try{await test(browser,w)}finally{await browser.close()}}})().catch(e=>{console.error(e);process.exitCode=1})
