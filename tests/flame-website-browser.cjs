// Real mobile Echo composer with synthetic API movement; never uses a real account.
const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 try{
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
 const message='check my website status',summary='Your website record is published. Member portal: open · 3 registered. This is the saved hosting status, not proof of public uptime. No website, payment or member record was changed.'
 const directions=[{title:'Website Studio',href:'/client/website-studio',detail:'Review saved website',requirements:'Client ownership'}],requests=[]
 await context.addInitScript(()=>{localStorage.setItem('ssb_auth_token','flame-hosting-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',name:'Client fixture',role:'client',file_number:'FF-FIXTURE'}));localStorage.setItem('weave_live_sound_user_paused','1')})
 await context.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort()
  if(u.pathname==='/api/personal-flame'){
   if(r.request().method()==='GET')return r.fulfill({json:{messages:[],capabilities:{modelStatus:'Native',actions:[{id:'website-inspection',title:'Inspect Website Hosting',detail:'Inspect your website',available:true,command:message}]}}})
   const body=r.request().postDataJSON();requests.push(body);assert.equal(body.message,message)
   if(body.previewOnly)return r.fulfill({json:{movement:{kind:'inspection',state:'ready',summary:'Read saved hosting status',navigate:'/client/website-studio',directions}}})
   return r.fulfill({json:{mode:'native',movement:{kind:'inspection',state:'verified',summary,directions},messages:[{role:'user',content:message},{role:'assistant',content:summary,movement:{kind:'inspection',state:'verified',summary,directions}}]}})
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
 const direction=surface.getByRole('button',{name:/Website Studio/}).first()
 await direction.waitFor();await direction.click();await page.waitForURL('**/client/website-studio')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 console.log('360px Echo checked website status in chat without navigation or publication.')
 await context.close()
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
