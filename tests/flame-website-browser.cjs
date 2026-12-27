// Real mobile Echo composer with synthetic API movement; never uses a real account.
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 try{
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
 const message='check my website status',summary='Your website record is published. Member portal: open · 3 registered. This is the saved hosting status, not proof of public uptime. No website, payment or member record was changed.'
 const setup='help me host my own website',draft='Save my private website draft: Fixture Business | Welcome | Service information | platform',setupSummary='Tell me your business details. Build Parts and Part Systems are in your File Folder.',draftSummary='Your first private website draft is saved. It is not public.'
 const directions=[{title:'Website Studio',href:'/client/website-studio',detail:'Review saved website',requirements:'Client ownership'}],requests=[]
 await context.addInitScript(()=>{localStorage.setItem('ssb_auth_token','flame-hosting-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',name:'Client fixture',role:'client',file_number:'FF-FIXTURE'}));localStorage.setItem('weave_live_sound_user_paused','1')})
 await context.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort()
  if(u.pathname==='/api/personal-flame'){
   if(r.request().method()==='GET')return r.fulfill({json:{messages:[],capabilities:{modelStatus:'Native',actions:[{id:'website-inspection',title:'Inspect Website Hosting',detail:'Inspect your website',available:true,command:message}]}}})
   const body=r.request().postDataJSON();requests.push(body);assert.ok([message,setup,draft].includes(body.message))
   const kind=body.message===draft?'execution':'inspection',response=body.message===draft?draftSummary:body.message===setup?setupSummary:summary
   if(body.previewOnly)return r.fulfill({json:{movement:{kind,state:'ready',summary:'Review original workshop',navigate:'/client/website-studio',directions}}})
   return r.fulfill({json:{mode:'native',movement:{kind,state:'verified',summary:response,directions},messages:[{role:'user',content:body.message},{role:'assistant',content:response,movement:{kind,state:'verified',summary:response,directions}}]}})
  }
  if(u.pathname.startsWith('/api/'))return r.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
  return r.continue()
 })
 const page=await context.newPage();await page.goto(origin+'/client/dashboard',{waitUntil:'domcontentloaded'})
 const surface=page.locator('[data-flame-primary-workspace="client"]'),composer=surface.getByRole('textbox',{name:'Message Echo',exact:true})
 await composer.waitFor({timeout:30000});await composer.fill(message);await surface.getByRole('button',{name:'Send message',exact:true}).click()
 await surface.getByText(summary,{exact:true}).first().waitFor({timeout:20000})
 assert.equal(new URL(page.url()).pathname,'/client/dashboard','Website read remains in the conversation')
 assert.equal(requests.length,2);assert.equal(requests[0].previewOnly,true);assert.ok(!requests[1].previewOnly)
 await composer.fill(setup);await surface.getByRole('button',{name:'Send message',exact:true}).click()
 await surface.getByText(setupSummary,{exact:true}).first().waitFor()
 assert.equal(new URL(page.url()).pathname,'/client/dashboard')
 await composer.fill(draft);await surface.getByRole('button',{name:'Send message',exact:true}).click()
 const review=surface.getByRole('region',{name:'Confirm Echo operation'})
 await review.getByRole('button',{name:'Confirm private website draft'}).waitFor()
 assert.match(await review.innerText(),/2 prepaid units/)
 assert.equal(requests.filter(r=>r.message===draft&&!r.previewOnly).length,0)
 await review.getByRole('button',{name:'Cancel'}).click()
 await composer.fill(draft);await surface.getByRole('button',{name:'Send message',exact:true}).click()
 await review.getByRole('button',{name:'Confirm private website draft'}).click()
 await surface.getByText(draftSummary,{exact:true}).first().waitFor()
 assert.equal(requests.filter(r=>r.message===draft&&!r.previewOnly).length,1)
 assert.equal(new URL(page.url()).pathname,'/client/dashboard')
 const direction=surface.getByRole('button',{name:/Website Studio/}).first()
 await direction.waitFor();await direction.click();await page.waitForURL('**/client/website-studio')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 console.log('360px Echo hosting inspection and explicit private-draft confirmation in chat; cancel does not submit; no publication.')
 await context.close()
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
