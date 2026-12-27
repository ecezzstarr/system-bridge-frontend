// Eight's signed review user flow; isolated loopback API fixtures only.
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
 try{
  await ctx.addInitScript(()=>{localStorage.setItem('ssb_auth_token','eight-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Eight fixture'}))})
  const manager='22222222-2222-4222-8222-222222222222',calls=[]
  await ctx.route('**/*',r=>{
   const url=new URL(r.request().url());if(url.origin!==origin)return r.abort()
   if(url.pathname==='/api/eight/dev'){
    if(r.request().method()==='POST'){assert.equal(r.request().postDataJSON().command,'Prepare company visit');return r.fulfill({json:{mode:'native',message:'Prepare an unfunded draft.',jobPublishing:'outreach'}})}
    return r.fulfill({json:{operator:true,history:[]}})
   }
   if(url.pathname==='/api/eight/job-publishing'){
    if(r.request().method()==='GET'){assert.equal(url.searchParams.get('kind'),'outreach');return r.fulfill({json:{success:true,jobs:[],managers:[{id:manager,name:'Fixture manager'}]}})}
    const body=r.request().postDataJSON();calls.push(body)
    if(body.action==='prepare')return r.fulfill({json:{details:{companyName:body.companyName,rewardNgn:body.rewardNgn,transportNgn:body.transportNgn,manager:'Fixture manager'},review:'signed-fixture'}})
    assert.deepEqual(body,{action:'publish',confirm:true,review:'signed-fixture'});return r.fulfill({json:{message:'Eight prepared the company visit draft. No funds were committed.',id:'fixture'}})
   }
   if(url.pathname.startsWith('/api/'))return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   return r.continue()
  })
  const p=await ctx.newPage();await p.goto(origin+'/admin/dashboard',{waitUntil:'domcontentloaded'})
  const chat=p.getByRole('textbox',{name:'Message Eight'});await chat.waitFor({timeout:20000});await chat.fill('Prepare company visit')
  await p.getByRole('button',{name:'Send message to Eight'}).click()
  const panel=p.getByRole('region',{name:'Post jobs with Eight'});await panel.waitFor({timeout:15000})
  await panel.getByLabel('Business name').fill('Fixture hotel');await panel.getByLabel('Town or operating area').fill('Fixture district');await panel.getByLabel('Public business address').fill('Fixture public address');await panel.getByLabel('Regional Manager').selectOption(manager)
  await panel.getByRole('button',{name:'Prepare job for review'}).click()
  await panel.getByRole('button',{name:'Confirm and prepare draft'}).waitFor()
  assert.equal(calls.length,1);assert.equal(calls[0].kind,'outreach');assert.equal(calls[0].rewardNgn,'6000')
  assert.match(await panel.innerText(),/unfunded company visit draft/i)
  await panel.getByRole('button',{name:'Confirm and prepare draft'}).click()
  await panel.getByText('Eight prepared the company visit draft. No funds were committed.').waitFor()
  assert.equal(calls.length,2);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  console.log('360px Eight company visit: native command, exact reviewed draft, explicit confirmation, no funding.')
 }finally{await ctx.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
