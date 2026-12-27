// Loopback-only mobile fixture. No actual wallet, payment, customer or production requests.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const launch=process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}:{}
 for(const referral of [false,true]){
 const browser=await chromium.launch(launch)
 try{
  const code='FixtureCode12';let expired=false;const catalogRequests=[]
  const context=await browser.newContext({viewport:{width:360,height:740},reducedMotion:'reduce',serviceWorkers:'block'})
  const hash='a'.repeat(64);const posted=[];const reviews=[];const id='11111111-1111-4111-8111-111111111111'
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin)return route.abort()
   if(u.pathname==='/api/bridge/file-folder'){
    catalogRequests.push(u.searchParams.get('bridgeCode'))
    if(referral&&expired)return route.fulfill({status:409,json:{error:'This referral is no longer available. Do not send payment.'}})
    return route.fulfill({json:{success:true,companyTrxWallet:'T'+'A'.repeat(33),fundingAsset:'TRX',depositMethods:['TRX'],standard:{minimumTrx:180,maximumTrx:3000},...(referral?{referralExpiresAt:new Date(Date.now()+600000).toISOString()}: {})}})
   }
   if(u.pathname==='/api/public/file-folder/purchase/review-request'){
    assert.equal(route.request().method(),'POST')
    const body=route.request().postDataJSON();reviews.push(body)
    if(reviews.length===1)return route.fulfill({status:503,json:{error:'Review request not confirmed. Keep the original proof.'}})
    return route.fulfill({json:{success:true,message:'Review request recorded.'}})
   }
   if(u.pathname==='/api/public/file-folder/purchase'){
    if(route.request().method()==='POST'){
     const body=route.request().postDataJSON();posted.push(body)
     if(posted.length===1)return route.fulfill({status:530,contentType:'text/html',body:'<!doctype html><title>Connection unavailable</title>'})
     return route.fulfill({status:201,json:{success:true,purchase:{id,status:'pending_admin_confirmation',fileNumber:null,amountTrx:180,fileFolderTier:'standard'},accessToken:body.returnToken,crossing:{ready:false},message:'Payment proof recorded for manual Administrations verification.'}})
    }
    return route.fulfill({json:{success:true,purchase:{id,status:'pending_admin_confirmation',fileNumber:null,amountTrx:180,fileFolderTier:'standard'},crossing:{ready:false}}})
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
   return route.continue()
  })
  const page=await context.newPage()
  if(referral){
   await page.goto(origin+'/file-folder-preview?bridgeCode='+code,{waitUntil:'domcontentloaded'})
   const entry=page.getByRole('link',{name:'Continue to Standard checkout'}).last()
   await page.waitForFunction(code=>Array.from(document.querySelectorAll('a')).some(a=>a.textContent.includes('Continue to Standard checkout')&&a.href.includes('bridgeCode='+code)),code)
   await entry.click()
   await page.waitForURL('**/file-folder?bridgeCode='+code+'&tier=standard')
  }else await page.goto(origin+'/file-folder',{waitUntil:'domcontentloaded'})
  const submit=page.getByRole('button',{name:'Submit File Folder purchase'})
  await submit.waitFor({timeout:20000})
  await page.getByText('T'+'A'.repeat(33),{exact:true}).waitFor()
  assert.ok(catalogRequests.includes(referral?code:null))
  if(referral)await page.getByText('Your original Weave referral is connected to this checkout.').waitFor()
  await page.locator('input[type=number]').fill('250')
  await page.getByPlaceholder('Your name').fill('Synthetic prospect')
  await page.getByPlaceholder('International phone number').fill('00000000000')
  await page.getByPlaceholder('Paste TxID or TRONSCAN link').fill('https://tronscan.org/#/transaction/'+hash.toUpperCase())
  await submit.click()
  await page.getByText(/could not confirm receipt of your File Folder submission/i).waitFor({timeout:15000})
  assert.equal(posted.length,1)
  assert.equal(posted[0].paymentReference,hash)
  assert.equal(posted[0].amountTrx,250)
  assert.equal(await page.getByText(/Unexpected token/).count(),0)
  assert.match(posted[0].returnToken,/^[A-Za-z0-9_-]{43}$/)
  assert.equal(posted[0].bridgeCode,referral?code:undefined)
  expired=true
  await page.reload({waitUntil:'domcontentloaded'})
  if(referral)await page.getByText('This referral is no longer available. Do not send payment.').waitFor()
  await page.getByText(/previous transaction hash is saved/).waitFor({timeout:15000})
  assert.equal(await page.getByPlaceholder('Paste TxID or TRONSCAN link').inputValue(),hash)
  assert.equal(await page.locator('input[type=number]').inputValue(),'250')
  await page.getByPlaceholder('Your name').fill('Synthetic prospect')
  await page.getByPlaceholder('International phone number').fill('00000000000')
  await submit.click()
  await page.getByText('Payment proof recorded for manual Administrations verification.').waitFor({timeout:15000})
  assert.equal(posted.length,2)
  assert.equal(posted[1].paymentReference,hash)
  assert.equal(posted[1].amountTrx,250)
  assert.equal(posted[1].returnToken,posted[0].returnToken)
  assert.equal(posted[1].bridgeCode,referral?code:undefined)
  assert.equal(posted[1].amountTrx,posted[0].amountTrx)
  assert.equal(await page.getByRole('link',{name:'Become a Client'}).count(),0)
  const review=page.getByRole('button',{name:'Request Administrations review'})
  await review.click()
  await page.getByText('Review request not confirmed. Keep the original proof.',{exact:true}).waitFor()
  await review.click()
  await page.getByText('Review request recorded in the Administrations inbox. No new payment is needed.',{exact:true}).waitFor()
  assert.equal(reviews.length,2)
  assert.deepEqual(reviews[0],{purchaseId:id,accessToken:posted[0].returnToken})
  assert.deepEqual(reviews[1],reviews[0])
  assert.equal(posted.length,2,'requesting review must not create another payment')

  console.log((referral?'360px referral checkout:':'360px manual checkout:')+' HTML outage, same hash/key retry after reload, pending proof, no registration before approval.')
  await context.close()
 }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
