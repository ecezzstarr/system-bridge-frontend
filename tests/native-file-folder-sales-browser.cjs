const assert=require('node:assert/strict'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100';assert.equal(new URL(origin).hostname,'127.0.0.1')
const metrics={confirmedSales:2,confirmedValueTrx:100,unpricedConfirmedSales:1,remainingSales:0,directPurchasesPending:1,bridgeDepositsPending:1,emailReplied:1,whatsappResponded:0,daysRemaining:2,emailSent:2,whatsappOpened:1,contactableEmailLeads:3,availableWhatsappProspects:4}
const user={id:'11111111-1111-4111-8111-111111111111',role:'admin',name:'Synthetic operator'}
;(async()=>{
 for(const width of [320,393,1280]){
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--single-process']}:{})
 try{
  const ctx=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block',reducedMotion:'reduce',isMobile:width<768})
  await ctx.addInitScript(u=>{localStorage.setItem('ssb_auth_token','native-sales-fixture');localStorage.setItem('ssb_auth_user',JSON.stringify(u));localStorage.setItem('weave_live_sound_user_paused','1')},user)
  let fail=true,posts=0,external=0,held=false;const errors=[]
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==origin){external++;return r.abort()}
   if(u.pathname==='/api/admin/file-folder-sales-manager'){
    if(req.method()==='POST'){posts++;assert.deepEqual(req.postDataJSON(),{action:'run'});return r.fulfill({json:{success:true,result:{enabled:true}}})}
    if(fail)return r.fulfill({status:503,json:{error:'Sales Manager records unavailable'}})
    return r.fulfill({json:{success:true,status:'target_met',config:{weekly_target:1,enabled:true,echo_active:true},metrics,
      latestReport:{eight_analysis:{mode:'native-evidence',message:'Native evidence: two confirmed File Numbers; no cash-income claim.',suggestions:['Review consent before contact']},echo_summary:{summary:'One internal review movement'}},reports:[],actions:[{id:'fixture-action',status:'open',priority:'high',channel:'admin',owner_role:'admin',instruction:'Review original proof',reason:'Verified queue evidence',evidence_state:held?'proof_confirmed':'reviewable'},{id:'held-email',status:'open',priority:'high',channel:'email',owner_role:'bridger',instruction:'DO NOT SHOW STALE EMAIL INSTRUCTION',reason:'Historical',evidence_state:'consent_revoked'},{id:'held-unknown',status:'open',priority:'normal',channel:'whatsapp',owner_role:'bridger',instruction:'DO NOT SHOW UNKNOWN INSTRUCTION',reason:'Historical'}]}})
   }
   if(u.pathname.startsWith('/api/'))return r.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false}})
   return r.continue()
  })
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/admin/file-folder-sales-manager');const root=page.locator('[data-file-folder-sales-manager]')
  await root.getByRole('alert').waitFor();assert.match(await root.innerText(),/Unavailable/)
  assert.equal(await root.getByRole('button',{name:'Run manager now'}).isEnabled(),false);assert.equal(posts,0)
  fail=false;await page.reload();await root.getByText('Native evidence: two confirmed File Numbers; no cash-income claim.').waitFor();await root.getByText(/Last recorded analysis · historical/).waitFor()
  assert.match(await root.innerText(),/Recorded gross TRX-equivalent purchase quotes: 100 TRX/);assert.match(await root.innerText(),/Unresolved quote values: 1/);assert.match(await root.innerText(),/not cash receipts or profit/)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  for(const name of ['Run manager now','Complete','Dismiss']){const control=root.getByRole('button',{name,exact:true});const measured=await control.boundingBox();assert.ok(measured.height>=44,JSON.stringify({name,height:measured.height,width}))}
  const heldRegion=root.getByRole('region',{name:'Held review movements'});await heldRegion.getByText('Contact permission withdrawn').waitFor();await heldRegion.getByText('Current evidence unverified').waitFor()
  assert.equal(await heldRegion.getByRole('button').count(),0);assert.doesNotMatch(await root.innerText(),/DO NOT SHOW STALE|DO NOT SHOW UNKNOWN/)
  assert.equal(await root.getByRole('button',{name:'Complete',exact:true}).count(),1)
  held=true;await root.getByRole('button',{name:'Refresh evidence'}).click();await heldRegion.getByText('Original proof already confirmed').waitFor();assert.equal(await root.getByRole('button',{name:'Complete',exact:true}).count(),0);assert.equal(await root.getByRole('button',{name:'Dismiss',exact:true}).count(),0);assert.equal(posts,0)
  held=false;await root.getByRole('button',{name:'Refresh evidence'}).click();await root.getByRole('button',{name:'Complete',exact:true}).waitFor()
  fail=true;await root.getByRole('button',{name:'Refresh evidence'}).click();await root.getByRole('alert').waitFor();assert.equal(await root.getByRole('button',{name:'Complete',exact:true}).count(),0);assert.equal(posts,0)
  fail=false;await root.getByRole('button',{name:'Refresh evidence'}).click();await root.getByRole('button',{name:'Complete',exact:true}).waitFor()
  await root.getByRole('button',{name:'Run manager now'}).click()
  await root.getByRole('status').filter({hasText:'No customer message or payment was sent'}).waitFor()
  assert.equal(posts,1);assert.equal(external,0);assert.deepEqual(errors,[])
  console.log('PASS native sales manager',width,'truthful unavailable and reviewed quote states, one explicit synthetic internal run')
  await ctx.close()
 }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
