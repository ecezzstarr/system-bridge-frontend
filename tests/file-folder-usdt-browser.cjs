// Real public page with synthetic endpoint fixtures; no chain calls or payments.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
;(async()=>{
 const browser=await chromium.launch({headless:true})
 try{
  const page=await browser.newPage({viewport:{width:360,height:780}})
  const wallet='T_SYNTHETIC_TRON_FIXTURE_ADDRESS',id='71900000-0000-4000-8000-000000000001',key='Q'.repeat(43)
  let submitted=false
  await page.route('**/api/bridge/file-folder',r=>r.fulfill({json:{companyTrxWallet:wallet,depositMethods:['TRX','USDT']}}))
  await page.route('**/api/public/file-folder/quote?*',r=>r.fulfill({json:{quote:{id:'synthetic',tier:'standard',amountTrx:180,amountUsdt:54,recipient:wallet,expiresAt:Date.now()+600000},quoteToken:'synthetic-signed-quote'}}))
  await page.route('**/api/public/file-folder/purchase**',async r=>{
    if(r.request().method()==='POST'){
      const body=r.request().postDataJSON()
      assert.equal(body.paymentMethod,'usdt');assert.equal(body.quoteToken,'synthetic-signed-quote');assert.equal(body.amountTrx,180);assert.equal(body.paymentReference,'a'.repeat(64));submitted=true
      return r.fulfill({json:{success:true,purchase:{id,status:'pending_admin_confirmation',amountFlameCoin:180,paymentAsset:'USDT',amountUsdt:54},accessToken:key,message:'Awaiting Forensics verification.'}})
    }
    return r.fulfill({json:{purchase:{id,status:'pending_admin_confirmation',paymentAsset:'USDT',amountUsdt:54},crossing:{ready:false}}})
  })
  await page.goto(origin+'/file-folder')
  await page.getByRole('button',{name:'USDT · TRC-20'}).click()
  assert.equal(await page.getByText(wallet,{exact:true}).count(),0,'USDT address withheld until quote')
  await page.getByRole('button',{name:'Get exact USDT quote'}).click()
  await page.getByText(wallet,{exact:true}).waitFor({state:'visible'})
  await page.getByText('54 USDT (TRC-20)',{exact:true}).waitFor({state:'visible'})
  await page.reload()
  await page.getByText('54 USDT (TRC-20)',{exact:true}).waitFor({state:'visible'})
  await page.getByPlaceholder('Your name').fill('Synthetic buyer')
  await page.getByPlaceholder('International phone number').fill('0000000000')
  await page.getByPlaceholder('Paste transaction hash after payment').fill('a'.repeat(64))
  await page.getByRole('button',{name:'Submit File Folder purchase'}).click()
  await page.getByText('Awaiting Forensics verification.').waitFor({state:'visible'})
  assert.equal(submitted,true)
  assert.equal(await page.getByRole('link',{name:'Become a Client'}).count(),0)
  await page.getByText('Recorded proof: 54 USDT (TRC-20).').waitFor({state:'visible'})
  console.log('PASS: 360px USDT quote, same receiving address, persisted quote and pending hash without registration.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
