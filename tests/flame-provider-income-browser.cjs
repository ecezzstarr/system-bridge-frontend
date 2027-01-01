// Loopback-only presentation fixtures: no real accounts, settlements or usage.
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const costs={native_reply:1,model_reply:5,workshop_operation:2,creative_image:50,creative_text:5}
;(async()=>{
 for(const role of ['admin','agent']){
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
 try{
  let unavailable=false,writes=0
  await ctx.addInitScript(role=>{localStorage.setItem('ssb_auth_token','provider-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role,name:'Provider fixture'}))},role)
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort()
   if(u.pathname==='/api/admin/flame-provider')return r.fulfill({json:{days:14,usage:{completed:'2',used_units:'6',released_units:'3',reserved_units:'2'},prepaid:{purchases:'2',purchased_units:'1500'},inbox:{unread:'1'},revenue:unavailable?null:{month:'2026-12',reconciled_purchases:'1',unmatched_purchases:'1',usd_cents:'300',amount_trx:'20.000000',month_purchases:'1',month_unmatched:'1',month_usd_cents:'300',month_trx:'20.000000',plans:[{plan:'go',packs:'1',units:'300',usd_cents:'300',amount_trx:'20.000000'}]},activities:[{activity:'model_reply',completed:'1',units_used:'5',units_released:'0',units_reserved:'0'}]}})
   if(u.pathname==='/api/flame-subscription'){if(r.request().method()!=='GET')writes++;return r.fulfill({json:{subscription:{exempt:false,units:100,used:5,reserved:0,costs,plans:[],activities:[{activity:'model_reply',used:'5',returned:'3',reserved:'0'}]},quotes:[],walletBalance:0}})}
   if(u.pathname==='/api/image-workshop/production')return r.fulfill({json:{provider:'native',image:false,text:false,costs:{image:50,text:5},presets:[],designs:[],sizes:[],jobs:[]}})
   if(u.pathname.startsWith('/api/'))return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   return r.continue()
  })
  const p=await ctx.newPage();await p.goto(origin+(role==='admin'?'/admin/flame-provider':'/image-workshop/production'),{waitUntil:'domcontentloaded'})
  if(role==='admin'){
   const card=p.getByRole('region',{name:'Recorded Flame provider income'})
   await card.getByText('$3.00',{exact:true}).first().waitFor({timeout:20000})
   assert.match(await card.innerText(),/1 recorded purchases require reconciliation/); assert.match(await card.innerText(),/Advanced reply · 5 units each/)
   unavailable=true;await p.getByRole('button',{name:'Refresh overview'}).click()
   await card.getByText('Settlement evidence unavailable. Do not report this as zero income.').waitFor()
  }else{
   const panel=p.getByRole('region',{name:'Flame usage subscription'})
   await panel.getByText('100 units available',{exact:true}).waitFor({timeout:20000})
   await panel.getByRole('button',{name:'Usage & receipts'}).click()
   await panel.getByText('How units are used',{exact:true}).click()
   await panel.getByText('50 units · up to 2 at your current balance',{exact:true}).waitFor()
   await panel.getByText('My recorded usage by activity',{exact:true}).click()
   await panel.getByText('Advanced replies · 5 used · 3 returned · 0 reserved').waitFor()
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  assert.equal(writes,0)
  console.log('PASS 360px',role,'Flame usage and provider evidence')
 }finally{await ctx.close();await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
