// Real public page with synthetic endpoint fixtures; no chain calls or payments.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=new URL(process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100').origin
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname),'Synthetic checkout fixture must run only on loopback')
;(async()=>{
 for(const referral of [false,true]){
 const code='FixtureCode12';let expired=false
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {headless:true})
 try{
  const context=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const page=await context.newPage()
  const wallet='T'+'A'.repeat(33),id='71900000-0000-4000-8000-000000000001',key='Q'.repeat(43)
  let submitted=false, walletRequests=0, quoteRequests=0, firstReturnToken=null, attempts=0
  // CI has no company database: explicitly model an open maintenance boundary.
  // Never disable the real Divine Shield or bypass it on the production origin.
  await context.route(url=>url.origin===origin&&url.pathname==='/api/divine-shield/status',r=>r.fulfill({json:{success:true,active:false,administrationBypass:false,sessionValid:true}}))
  await context.route(url=>url.origin===origin&&url.pathname==='/api/bridge/file-folder',r=>{walletRequests++;assert.equal(new URL(r.request().url()).searchParams.get('bridgeCode'),referral?code:null);if(referral&&expired)return r.fulfill({status:409,json:{error:'This referral is no longer available. Do not send payment.'}});return r.fulfill({json:{success:true,fundingAsset:'TRX',standard:{minimumTrx:180,maximumTrx:3000},companyTrxWallet:wallet,depositMethods:['TRX','USDT'],...(referral?{referralExpiresAt:new Date(Date.now()+3600000).toISOString()}:{})}})})
  await context.route(url=>url.origin===origin&&url.pathname==='/api/public/file-folder/quote',r=>{quoteRequests++;const url=new URL(r.request().url());assert.equal(url.searchParams.get('tier'),'standard');assert.equal(url.searchParams.get('amountTrx'),'180');assert.equal(url.searchParams.get('bridgeCode'),referral?code:null);return r.fulfill({json:{quote:{id:'synthetic',tier:'standard',amountTrx:180,amountUsdt:54,recipient:wallet,expiresAt:Date.now()+600000,...(referral?{bridgeCode:code,referralExpiresAt:Date.now()+3600000}:{})},quoteToken:'synthetic-signed-quote'}})})
  await context.route(url=>url.origin===origin&&url.pathname==='/api/public/file-folder/purchase',async r=>{
    if(r.request().method()==='POST'){
      const body=r.request().postDataJSON()
      assert.equal(body.paymentMethod,'usdt');assert.equal(body.bridgeCode,referral?code:undefined);assert.equal(body.quoteToken,'synthetic-signed-quote');assert.equal(body.amountTrx,180);assert.equal(body.paymentReference,'a'.repeat(64));attempts++;if(attempts===1){firstReturnToken=body.returnToken;return r.fulfill({status:530,contentType:'text/html',body:'<!doctype html><title>Connection unavailable</title>'})}assert.equal(body.returnToken,firstReturnToken);submitted=true
      return r.fulfill({json:{success:true,purchase:{id,status:'pending_admin_confirmation',amountFlameCoin:180,paymentAsset:'USDT',amountUsdt:54},accessToken:key,message:'Awaiting Forensics verification.'}})
    }
    return r.fulfill({json:{purchase:{id,status:'pending_admin_confirmation',paymentAsset:'USDT',amountUsdt:54},crossing:{ready:false}}})
  })
  const walletResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/bridge/file-folder'&&r.ok())
  const nav=await page.goto(origin+'/file-folder'+(referral?'?bridgeCode='+code:'') )
  assert.equal(nav.status(),200)
  await walletResponse
  await page.getByText(wallet,{exact:true}).waitFor({state:'visible'})
  assert.equal(walletRequests,1,'wallet capability fixture intercepted')
  await page.getByRole('button',{name:'USDT · TRC-20'}).click()
  const amount=page.locator('input[type=number]').first()
  await amount.fill('180.0000001')
  assert.ok(await page.getByRole('button',{name:'Get exact USDT quote'}).isDisabled())
  assert.equal(quoteRequests,0)
  await amount.fill('180')

  assert.equal(await page.getByText(wallet,{exact:true}).count(),0,'USDT address withheld until quote')
  await page.getByRole('button',{name:'Get exact USDT quote'}).click()
  await page.getByText(wallet,{exact:true}).waitFor({state:'visible'})
  await page.getByText('54 USDT (TRC-20)',{exact:true}).waitFor({state:'visible'})
  assert.equal(quoteRequests,1,'one exact quote issued')
  await page.reload()
  await page.getByText('54 USDT (TRC-20)',{exact:true}).waitFor({state:'visible'})
  await page.getByText(wallet,{exact:true}).waitFor({state:'visible'})
  assert.equal(quoteRequests,1,'no replacement quote after refresh')
  // A previously issued quote may still carry paid evidence after its payment
  // window. Never re-display its receiving address or a fresh instruction.
  await page.evaluate(()=>{const k='weave:file-folder-usdt-quote-v1';const old=JSON.parse(localStorage.getItem(k));old.quote.expiresAt=Date.now()-1000;localStorage.setItem(k,JSON.stringify(old))})
  await page.reload()
  await page.getByText(/Original quote for verification/).waitFor({state:'visible'})
  assert.equal(await page.getByText(wallet,{exact:true}).count(),0)
  assert.ok(await page.getByRole('button',{name:/^Copy$/}).isDisabled())
  assert.equal(quoteRequests,1)

  await page.getByPlaceholder('Your name').fill('Synthetic buyer')
  await page.getByPlaceholder('International phone number').fill('0000000000')
  await page.getByPlaceholder('Paste TxID or TRONSCAN link').fill('https://tronscan.org/#/transaction/'+'A'.repeat(64))
  await page.getByRole('button',{name:'Submit File Folder purchase'}).click()
  await page.getByText(/could not confirm receipt of your File Folder submission/i).waitFor({state:'visible'})
  assert.equal(attempts,1)
  expired=true
  await page.reload()
  if(referral)await page.getByText('This referral is no longer available. Do not send payment.').waitFor({state:'visible'})
  await page.getByText(/previous transaction hash is saved/).waitFor({state:'visible'})
  assert.equal(await page.getByPlaceholder('Paste TxID or TRONSCAN link').inputValue(),'a'.repeat(64))
  assert.equal(quoteRequests,1,'outage recovery keeps original quote')
  await page.getByPlaceholder('Your name').fill('Synthetic buyer')
  await page.getByPlaceholder('International phone number').fill('0000000000')
  await page.getByRole('button',{name:'Submit File Folder purchase'}).click()
  await page.getByText('Awaiting Forensics verification.').waitFor({state:'visible'})
  assert.equal(attempts,2)
  assert.equal(submitted,true)
  assert.equal(await page.getByRole('link',{name:'Become a Client'}).count(),0)
  await page.getByText('Recorded proof: 54 USDT (TRC-20).').waitFor({state:'visible'})
  console.log((referral?'PASS referral:':'PASS direct:')+' 360px USDT quote, same receiving address, persisted quote, HTML outage recovery with original hash and key, pending proof without registration.')
 }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
