// Synthetic loopback fixture bundles the actual panel, not a replacement UI.
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http')
const esbuild=require('esbuild'),{chromium}=require('playwright')
const root=path.resolve(__dirname,'..')
;(async()=>{
 const app=await esbuild.build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Panel from './components/system-switch/client-owner-earnings-panel';import {UsdQuoteProvider} from './components/usd-value';localStorage.setItem('ssb_auth_token','fixture');createRoot(document.getElementById('root')).render(<UsdQuoteProvider><Panel storeApiPath="/api/client/business-store"/></UsdQuoteProvider>)`,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',tsconfig:path.join(root,'tsconfig.json')})
 const calls=[];let costSaved=false
 const report={fileNumber:'FF-FIXTURE',summary:{verifiedReceiptsFlameCoin:100,verifiedSalesCount:1,reportedCostFlameCoin:0,provisionalRemainderFlameCoin:100,totalOrders:2,awaitingPayment:1,fulfilledOrders:1},revenue:[],costs:[],costTotals:[],accountingNote:'Verified receipts only'}
 const server=http.createServer(async(req,res)=>{
  if(req.url==='/app.js'){res.setHeader('content-type','application/javascript');return res.end(app.outputFiles[0].text)}
  if(req.url==='/api/rate/trx-usd'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({usdPerTrx:.25}))}
  if(req.url==='/api/client/business-store/earnings'){
   assert.equal(req.headers.authorization,'Bearer fixture')
   res.setHeader('content-type','application/json')
   if(req.method==='POST'){
    const data=JSON.parse(await new Promise(resolve=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>resolve(b))}));calls.push(data);costSaved=true
    if(calls.length===1){res.statusCode=503;return res.end(JSON.stringify({error:'Synthetic lost response'}))}
    return res.end(JSON.stringify({success:true,message:'Operating cost recorded.'}))
   }
   return res.end(JSON.stringify(costSaved?{...report,summary:{...report.summary,reportedCostFlameCoin:5,provisionalRemainderFlameCoin:95},costs:[{id:'fixture',currency:'FLAME COIN',amount:'5',description:'Supplies',category:'production',recorded_at:'2026-12-26'}]}:report))
  }
  res.setHeader('content-type','text/html');res.end('<div id="root"></div><script src="/app.js"></script>')
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 let browser
 try{
  browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--single-process']}: {})
  const origin='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:360,height:800}})
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  await page.goto(origin)
  await page.getByText('Verified receipts',{exact:true}).waitFor()
  await page.getByText('100 TRX · $25.00',{exact:true}).first().waitFor()
  await page.getByLabel('Amount',{exact:true}).fill('5')
  await page.locator('select').nth(1).selectOption('TRX')
  await page.getByLabel('Purpose or obligation').fill('Supplies')
  await page.getByRole('button',{name:'Record operating cost'}).click()
  await page.getByRole('button',{name:'Retry same cost'}).waitFor()
  assert.equal(await page.getByLabel('Amount',{exact:true}).isDisabled(),true)
  await page.getByRole('button',{name:'Retry same cost'}).click()
  await page.getByText('Operating cost recorded.',{exact:true}).waitFor()
  assert.deepEqual(calls[1],calls[0]);assert.equal(calls[0].currency,'TRX')
  await page.getByText('95 TRX · $23.75',{exact:true}).waitFor()
  await page.getByText('5 TRX',{exact:true}).waitFor()
  console.log('PASS actual owner earnings panel: native currency, retained exact retry after transient failure, separate estimates and legacy display.')
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
