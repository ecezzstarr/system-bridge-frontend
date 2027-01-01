// Actual wallet route + Echo Deposit Card, rendered from candidate source with
// local fixture auth/balance/readiness. No provider, real user, or live funds.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path')
const {build}=require('esbuild'),{chromium}=require('playwright')
;(async()=>{
 const root=process.cwd()
 const stubs={
  '@/lib/auth-provider':`export function useAuth(){const role=location.pathname==='/staff'?'agent':'client';return {user:{id:'fixture-owner',role,name:'Fixture Owner'},token:'fixture-token'}}`,
  '@/lib/wallet-balance-client':`export function watchBalance(id,token,callback){callback({balance:123.456,loan:null,readAt:'2027-01-01T14:00:00Z'},'');return ()=>{}}; export function refreshBalance(){}`,
  '@/components/usd-value':`export const useUsdValue=()=>n=>n==null?'USD unavailable':'$'+(n*.3).toFixed(2)`,
  '@/components/wallet-activity-history':`export function WalletActivityHistory(){return <div aria-label="Wallet history">Fixture wallet history</div>}`,
  'next/link':`import React from 'react';export default function Link(p){return React.createElement('a',p,p.children)}`
 }
 const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Wallet from './app/(app)/wallet/deposit-withdraw/page';import {EchoDepositCard} from './components/echo-deposit-card';createRoot(document.getElementById('root')).render(location.pathname==='/echo'?<EchoDepositCard/>:<Wallet/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outfile:path.join(root,'fixture.js'),platform:'browser',jsx:'automatic',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^\/weave\/materials\//},a=>({path:a.path,external:true}))
  b.onResolve({filter:/^(?:@\/|next\/link$)/},a=>{
   if(stubs[a.path])return {path:a.path,namespace:'fixture'}
   const raw=path.join(root,a.path.slice(2))
   for(const suffix of ['', '.ts','.tsx','.js','.jsx','.css','/index.ts','/index.tsx'])if(fs.existsSync(raw+suffix)&&fs.statSync(raw+suffix).isFile())return {path:raw+suffix}
   throw Error('Unable to resolve '+a.path)
  })
  b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:root}))
 }}]})
 const server=http.createServer((req,res)=>{
  const file=bundle.outputFiles.find(f=>f.path.endsWith(req.url))
  if(file&&/\.(css|js)$/.test(req.url)){res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'text/javascript');return res.end(file.text)}
  if(/^\/weave\/materials\/[a-z-]+\.webp$/.test(req.url)){res.setHeader('Content-Type','image/webp');return res.end(fs.readFileSync(path.join(root,'public',req.url)))}
  res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:12px;font:16px system-ui;background:#e7ebee}#root{max-width:1280px;margin:auto}p{overflow-wrap:anywhere}</style><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>')
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port
 try{
  for(const width of [320,393,1280]){
   const browser=await chromium.launch({executablePath:process.env.WEAVE_BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']})
   try{
    const context=await browser.newContext({viewport:{width,height:850},isMobile:width<768,hasTouch:width<768})
    let eligible=true,available=false,unknown=false,providerReads=0,posts=0,external=0,amount=0
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
    await context.route('**/*',r=>{
      const u=new URL(r.request().url())
      if(u.origin!==origin){external++;return r.abort()}
      if(u.pathname.startsWith('/api/')){
       if(u.pathname==='/api/deposit/paystack'&&r.request().method()==='POST'){
        posts++;assert.equal(r.request().headers().authorization,'Bearer fixture-token');const body=r.request().postDataJSON();assert.match(body.requestId,/^[a-f0-9-]{36}$/);amount=body.amount
        if(unknown)return r.fulfill({status:503,json:{checkoutState:'unknown'}})
        return r.fulfill({json:{success:true,amountNgn:amount,trxAmount:amount/100,paymentLink:'https://checkout.paystack.com/synthetic-do-not-open',reference:'STANDARD-'+body.requestId}})
       }
       if(r.request().method()!=='GET')return r.fulfill({json:{success:true}})
       if(u.pathname==='/api/deposit/standard-paystack'){
        providerReads++;assert.equal(r.request().headers().authorization,'Bearer fixture-token')
        return r.fulfill({json:{success:true,eligible,available,reason:available?'ready':'provider_authorization_required'}})
       }
       if(u.pathname==='/api/deposit/tron')return r.fulfill({json:{success:true,fundingEnabled:false,companyTrxWallet:null}})
       if(u.pathname==='/api/rate/flame-coin-ngn')return r.fulfill({json:{source:'live',rate:100}})
       return r.fulfill({json:{success:true}})
      }
      return r.continue()
    })
    await page.goto(origin)
    const option=page.getByRole('region',{name:'Standard Paystack wallet deposit'})
    await option.waitFor()
    assert.equal(await page.getByText('123.456 TRX',{exact:true}).count(),1,'Ordinary wallet balance must appear once')
    assert.ok((await option.innerText()).includes('Main TRX Wallet'))
    assert.ok((await option.innerText()).includes('authorization'))
    assert.equal(await option.locator('input,a').count(),0)
    assert.equal(posts,0)
    const b=await option.boundingBox(),button=option.getByRole('button',{name:'Check deposit availability'})
    assert.ok(b.x>=0&&b.x+b.width<=width+1,JSON.stringify({width,b}))
    available=true;await button.click()
    await option.getByLabel('Amount (NGN)').fill('5000')
    await option.getByRole('button',{name:'Review deposit'}).click()
    await option.getByRole('button',{name:'Create Paystack checkout'}).click()
    await option.getByRole('link',{name:'Open secure Paystack checkout'}).waitFor()
    assert.equal(posts,1);assert.equal(amount,5000);assert.ok((await option.innerText()).includes('50 TRX'))
    assert.equal(await page.getByText('123.456 TRX',{exact:true}).count(),1,'Checkout must not credit balance')
    await page.reload();await option.getByText(/Checkout status is unknown/).waitFor()
    assert.equal(posts,1,'Reload cannot create another payment')
    await option.getByRole('button',{name:'I checked my history; start a new deposit'}).click()
    eligible=false;await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/deposit/standard-paystack')),page.reload()]);assert.equal(await option.count(),0)
    eligible=true;await page.goto(origin+'/echo');await option.getByLabel('Amount (NGN)').fill('1200');await option.getByRole('button',{name:'Review deposit'}).click();unknown=true;await option.getByRole('button',{name:'Create Paystack checkout'}).click();await option.getByText(/Checkout status is unknown/).waitFor();assert.equal(posts,2)
    const before=providerReads;await page.goto(origin+'/staff');await page.getByLabel('Amount to deposit (NGN)').waitFor();assert.equal(await option.count(),0);assert.equal(providerReads,before,'Staff must not query Standard eligibility')
    assert.equal(await page.getByText('123.456 TRX',{exact:true}).count(),1);assert.equal(external,0);assert.deepEqual(errors,[])
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await context.close();console.log('PASS actual wallet and Echo deposit entry sources',width,'one balance, blocked/ready, one synthetic checkout, recovery and staff preserved')
   }finally{await browser.close()}
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1})
