// Loopback-only signed-in synthetic Agent fixture. No actual jobs or payments.
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 const context=await browser.newContext({viewport:{width:360,height:740},reducedMotion:'reduce',serviceWorkers:'block'})
 try{
  const actor='11111111-1111-4111-8111-111111111111',job={id:'22222222-2222-4222-8222-222222222222',company_name:'Fixture hotel',service_area:'Fixture district',assignment:'Introduce Weave to a willing business manager.',reward_ngn:'6000.00',transport_ngn:'500.00',status:'available',agent_id:null,can_claim:true,public_address:null}
  await context.addInitScript(id=>{localStorage.setItem('ssb_auth_token','presentation-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id,name:'Synthetic Agent',role:'agent'}))},actor)
  const posted=[]
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin)return route.abort()
   if(u.pathname==='/api/stability/outreach'){
    if(route.request().method()==='POST'){const body=route.request().postDataJSON();posted.push(body);if(body.action==='claim'){job.status='claimed';job.agent_id=actor;job.public_address='Synthetic public address';job.can_claim=false}else if(body.action==='submit'){job.status='review';job.evidence_reference=body.evidenceReference;job.interaction_seconds=Number(body.interactionSeconds);job.interaction_summary=body.interactionSummary}return route.fulfill({json:{success:true,id:job.id,status:job.status}})}
    return route.fulfill({json:{success:true,jobs:[job],positions:[],managers:[]}})
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
   return route.continue()
  })
  const page=await context.newPage();await page.goto(origin+'/weave/stability-outreach',{waitUntil:'domcontentloaded'})
  await page.getByRole('button',{name:'Claim business visit'}).waitFor({timeout:20000})
  assert.equal(await page.getByText('Synthetic public address').count(),0)
  await page.getByRole('button',{name:'Claim business visit'}).click()
  await page.getByText('Public visit address: Synthetic public address').waitFor()
  await page.getByLabel('Duration in seconds (at least 300)').fill('300')
  await page.getByLabel('Private evidence or handoff reference').fill('fixture-evidence')
  await page.getByLabel('Business needs and willing interaction summary').fill('Synthetic manager asked about business website hosting.')
  await page.getByLabel('The business freely agreed to Mandate follow-up.').check()
  await page.getByRole('button',{name:'Submit to Mandate'}).click()
  await page.getByText('Recorded interaction: 300 seconds').waitFor()
  assert.equal(posted[1].followupAllowed,true);assert.equal(posted[1].interactionSeconds,'300')
  assert.equal(await page.getByRole('button',{name:'Record verified payout'}).count(),0)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  console.log('360px Stability business visit: claim, private address, consented five-minute handoff, submission and no payout authority.')
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
