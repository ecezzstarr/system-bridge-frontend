// Local synthetic study evidence; no financial or production actions.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const now=new Date().toISOString()
const report={source:{sha:'5'.repeat(40),path:'lib/eight-study.ts',markersMatched:true,production:'passed',security:'passed',observation:'Study observed verified source.',next:'Inspect source.'},research:{topic:'Work continuity',sources:[],available:true},company:{launchWaiting:0,launchOlder48h:0,settled7d:1,next:'File Folder payment proofs: 2 waiting (1 older than 24 hours). Review original reference.',continuity:[{id:'folder-proof',waiting:2,older24h:1},{id:'hope-credit',waiting:null,older24h:null},{id:'stability-proof',waiting:0,older24h:0}]}}
;(async()=>{
 const path=process.env.WEAVE_BROWSER_EXECUTABLE
 const browser=await chromium.launch({headless:true,...(path?{executablePath:path}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  let writes=0
  await ctx.addInitScript(()=>{localStorage.setItem('ssb_auth_token','eight-continuity-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Eight fixture'}))})
  await ctx.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin!==origin)return r.abort()
   if(!url.pathname.startsWith('/api/'))return r.continue()
   if(r.request().method()!=='GET'&&r.request().method()!=='HEAD')writes++
   if(url.pathname==='/api/eight/study'){
    const brief={slot:1,finishedAt:now,report}
    return r.fulfill({json:url.searchParams.get('view')==='operations'?{brief:{slot:1,finishedAt:now,observation:report.source.observation,next:report.source.next,companyNext:report.company.next,companyHandoff:'folder-proof',production:'passed',security:'passed'},runningSince:null,latestFinishedAt:now}:{latest:brief,recent:[brief],runningSince:null}})
   }
   if(url.pathname==='/api/eight/dev')return r.fulfill({json:{operator:true,history:[]}})
   return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
  })
  const page=await ctx.newPage()
  await page.goto(origin+'/admin/dashboard')
  const signal=page.getByRole('article',{name:'Message from Eight'})
  await signal.waitFor({state:'visible'})
  assert.match(await signal.innerText(),/File Folder payment proofs: 2 waiting/)
  const link=signal.getByRole('link',{name:'Open current queue'})
  assert.equal(await link.getAttribute('href'),'/admin/control-center#bridge')
  await link.scrollIntoViewIfNeeded()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal((await page.getByRole('textbox',{name:'Message Eight'}).count()),1)
  // The signal is an observed backlog, never an automatic approval.
  const before=writes
  await signal.getByRole('link',{name:'Open study evidence'}).click()
  const movement=page.locator('[data-eight-continuity]')
  await movement.waitFor({state:'visible'})
  assert.match(await movement.innerText(),/File Folder payment proofs\s+2 waiting/)
  assert.match(await movement.innerText(),/Verified Hope rewards awaiting credit\s+Unknown waiting/)
  assert.match(await movement.innerText(),/Stability job evidence awaiting review\s+0 waiting/)
  assert.equal(await movement.getByRole('link',{name:'Check unavailable sources in Recovery Cockpit'}).getAttribute('href'),'/admin/recovery-cockpit')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(writes,before)
  await ctx.close()
  console.log('PASS Eight proactively reports measured handoff and unknown evidence on phone; exact queue entrance and no approval action')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
