// Actual checkout and provider panel components with isolated fixture responses.
// No real server account, wallet, or external rate request.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path')
const {build}=require('esbuild'),{chromium}=require('playwright')
const root=process.cwd(),usage=path.join(root,'components/flame-subscription.tsx'),provider=path.join(root,'app/(app)/admin/flame-provider/page.tsx')
const {FLAME_PLANS,FLAME_USAGE_COST}=(()=>{const m={exports:{}};const ts=require('typescript');new Function('module','exports',ts.transpileModule(fs.readFileSync('lib/flame-usage-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);return m.exports})()
;(async()=>{
 const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{FlameSubscriptionPanel}from${JSON.stringify(usage)};import Provider from${JSON.stringify(provider)};createRoot(document.getElementById('root')).render(location.pathname==='/provider'?<Provider/>:<FlameSubscriptionPanel/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outfile:path.join(root,'fixture.js'),platform:'browser',loader:{'.webp':'dataurl'},jsx:'automatic',plugins:[{name:'test-auth',setup(b){
  b.onResolve({filter:/^\/weave\/materials\//},a=>({path:a.path,external:true}));
  const stubs={'@/components/usd-value':"export const useUsdValue=()=>n=>'$'+(n*0.2863).toFixed(2)",'@/lib/client-auth':"export const getClientToken=()=> 'fixture-token'",'@/lib/auth-provider':"export const useAuth=()=>({user:{id:'fixture',role:location.pathname==='/provider'?'admin':'bridger'},token:'fixture-token',isInitialized:true})",'next/link':"import React from 'react';export default function Link(p){return React.createElement('a',p,p.children)}"};
  b.onResolve({filter:/^(?:@\/|next\/link$)/},a=>stubs[a.path]?{path:a.path,namespace:'stub'}:{path:path.join(root,a.path.slice(2)+'.ts')});
  b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path],loader:'js',resolveDir:root}))
 }}]})
 const server=http.createServer((req,res)=>{if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.js')).text)}else if(req.url==='/fixture.css'){res.setHeader('Content-Type','text/css');res.end(bundle.outputFiles.find(f=>f.path.endsWith('.css')).text)}else if(/^\/weave\/materials\/[a-z-]+\.webp$/.test(req.url)){res.setHeader('Content-Type','image/webp');res.end(fs.readFileSync(path.join(root,'public',req.url)))}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:12px;font:16px system-ui;background:#e7ebee}#root{max-width:1120px;margin:auto}p{overflow-wrap:anywhere}</style><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>')}})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 try{
  for(const width of [320,393,1280]){
   const browser=await chromium.launch({executablePath:process.env.WEAVE_BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage',...(process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--single-process','--disable-gpu']:[])]})
   try{
   const ctx=await browser.newContext({viewport:{width,height:850}})
   const page=await ctx.newPage();let ready=false,posted=0,units=0,purchase=null
   const sub=()=>({exempt:false,units,used:0,reserved:0,activities:[],costs:FLAME_USAGE_COST,plans:FLAME_PLANS})
   const quotes=FLAME_PLANS.map(p=>({planId:p.id,name:p.name,units:p.units,usdCents:p.usdCents,usdPerTrx:.2863,amountTrx:Math.ceil(p.usdCents/100/.2863*1e6)/1e6}))
   await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort()
    if(u.pathname==='/api/flame-subscription'&&r.request().method()==='POST'){posted++;const body=r.request().postDataJSON();assert.equal(body.planId,'go');assert.equal(body.confirmation,'BUY FLAME USAGE');assert.equal(body.maxAmountTrx,quotes[0].amountTrx);assert(ready);units=300;purchase={id:'fixture-receipt',plan_id:'go',units:300,usd_cents:300,amount_trx:quotes[0].amountTrx,created_at:'2026-12-31T21:00:00Z',balance_after:115.105945-quotes[0].amountTrx};return r.fulfill({json:{purchase,subscription:sub(),walletBalance:purchase.balance_after}})}
    if(u.pathname==='/api/flame-subscription')return r.fulfill({json:{subscription:sub(),settlementReady:ready,walletBalance:purchase?.balance_after??115.105945,quotes:ready?quotes:[],purchases:purchase?[purchase]:[]}})
    if(u.pathname==='/api/admin/flame-provider')return r.fulfill({json:{days:14,settlement:'primary_wallet_unavailable',usage:null,prepaid:null,inbox:null,revenue:null,activities:null}})
    return r.continue()
   })
   await page.goto(origin);await page.getByText('Purchasing temporarily unavailable').waitFor();assert.equal(await page.getByRole('button',{name:'Select Flame Go'}).isEnabled(),false);assert.equal(posted,0)
   ready=true;await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Select Flame Pro'&&!b.disabled))
   const measurements=await page.locator('[data-flame-usage-surface]').evaluate(el=>({background:getComputedStyle(el).backgroundImage,targets:[...el.querySelectorAll('button,a,summary')].filter(a=>a.getBoundingClientRect().height>0).map(a=>({text:a.textContent,height:a.getBoundingClientRect().height,size:parseFloat(getComputedStyle(a).fontSize)})),overflow:document.documentElement.scrollWidth>innerWidth}))
   assert(measurements.background.includes('machined-aluminum'));assert.equal(measurements.overflow,false);assert(measurements.targets.every(t=>t.height>=44&&t.size>=14),JSON.stringify(measurements.targets));console.log('PASS readable touch targets and viewport',width)
   if(process.env.WEAVE_FLAME_USAGE_SCREENSHOT_DIR&&width!==320)await page.screenshot({path:path.join(process.env.WEAVE_FLAME_USAGE_SCREENSHOT_DIR,'flame-usage-'+width+'.png'),fullPage:true})
   if(width<860){assert.equal(await page.getByText('My recorded usage by activity').isVisible(),false);await page.getByRole('button',{name:'Usage & receipts'}).click();assert.equal(await page.getByText('My recorded usage by activity').isVisible(),true);assert.equal(await page.getByRole('button',{name:'Select Flame Go'}).isVisible(),false);if(process.env.WEAVE_FLAME_USAGE_SCREENSHOT_DIR&&width===393)await page.screenshot({path:path.join(process.env.WEAVE_FLAME_USAGE_SCREENSHOT_DIR,'flame-usage-393-records.png'),fullPage:true});await page.getByRole('button',{name:'Usage plans'}).click();assert.equal(await page.getByRole('button',{name:'Select Flame Go'}).isVisible(),true)}
   await page.getByRole('button',{name:'Select Flame Pro'}).click();await page.getByRole('button',{name:'Confirm purchase'}).waitFor();assert.equal(await page.getByRole('button',{name:'Confirm purchase'}).isEnabled(),false);if(width<860){await page.getByRole('button',{name:'Usage & receipts'}).click();assert.equal(await page.getByRole('button',{name:'Confirm purchase'}).isVisible(),true);await page.getByRole('button',{name:'Usage plans'}).click()}await page.getByRole('button',{name:'Cancel',exact:true}).click()
   await page.getByRole('button',{name:'Select Flame Go'}).click();await page.getByRole('button',{name:'Confirm purchase'}).click();await page.getByText('300 units credited').waitFor();assert.equal(posted,1)
   await page.getByRole('button',{name:'Refresh',exact:true}).click();if(width<860){await page.getByRole('button',{name:'Usage & receipts'}).click();assert.equal(await page.getByRole('button',{name:'Select Flame Go'}).isVisible(),false);assert.equal(await page.getByText('300 units credited').isVisible(),true)}await page.getByText('My recent purchase receipts').click();await page.getByText('Receipt: fixture-receipt').last().waitFor();assert.equal(posted,1)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   await page.goto(origin+'/provider');await page.getByText('Blocked · the configured settlement identity needs one usable primary wallet.').waitFor();assert.equal(posted,1)
   await ctx.close();console.log('PASS checkout/provider component fixture '+width+'px')
   }finally{await browser.close()}
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1})
