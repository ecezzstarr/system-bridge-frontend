// Browser fixture, loopback only; no production account, payment or publication.
const assert=require('node:assert/strict'),fs=require('node:fs')
const {chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
;(async()=>{
 const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
 try{
  const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
  await context.addInitScript(()=>{
   localStorage.setItem('ssb_auth_token','presentation-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',name:'Website fixture',role:'client',file_number:'FF-FIXTURE'}))
  })
  let website=null,actions=[]
  await context.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.origin!==origin)return route.abort()
   if(u.pathname==='/api/client/website-studio'){
    if(route.request().method()==='GET'){assert.equal(u.searchParams.get('project'),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');return route.fulfill({json:{success:true,website,members:[],project:{title:'Project title',purpose:'Private project description'}}})}
    const body=route.request().postDataJSON();actions.push(body.action)
    if(body.action==='save')website={slug:'fixture-site',draft:body.draft,revision:(website?.revision||0)+1,published:website?.published||false,membersEnabled:website?.membersEnabled||false,unpublishedChanges:true}
    else if(body.action==='publish'){assert.equal(body.confirm,true);website={...website,published:true,revision:website.revision+1,unpublishedChanges:false}}
    else if(body.action==='membership'){assert.equal(body.confirm,true);website={...website,membersEnabled:body.enabled,revision:website.revision+1}}
    else if(body.action==='unpublish'){assert.equal(body.confirm,true);website={...website,published:false,revision:website.revision+1}}
    return route.fulfill({json:{success:true,website,members:[]}})
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,employment:{active:false}}})
   return route.continue()
  })
  const page=await context.newPage()
  await page.goto(origin+'/client/website-studio?project=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',{waitUntil:'domcontentloaded'})
  await page.getByRole('heading',{name:'01 · Design site'}).waitFor({timeout:20000})
  const rails=page.getByRole('navigation',{name:'Website Studio instruments'})
  assert.equal(await rails.getByRole('link',{name:/Design/}).count(),1)
  assert.equal(await rails.getByRole('link',{name:/Publish/}).count(),1)
  await page.getByLabel('Website name').fill('Aurelia Studio')
  await page.getByLabel('Headline').fill('Independent business platform')
  await page.getByLabel('About your website').fill('A practical place for customers to discover our services.')
  page.once('dialog',d=>d.dismiss())
  await page.getByRole('button',{name:'Use project brief'}).click()
  assert.equal(await page.getByLabel('Website name').inputValue(),'Aurelia Studio')
  assert.deepEqual(actions,[])
  await page.frameLocator('iframe[title="Private website preview"]').getByRole('heading',{name:'Independent business platform'}).waitFor()
  await page.getByLabel('Website cover image',{exact:true}).setInputFiles('public/weave/file-folder/assets/website-hosting-instrument.webp')
  try{await page.getByText('Photo prepared privately.',{exact:false}).waitFor({timeout:20000})}catch(e){console.error('Photo preparation status:',await page.locator('[role="status"]').allTextContents());throw e}
  assert.equal(await page.getByRole('button',{name:'Save private draft'}).isEnabled(),false,'Add image description before saving')
  await page.getByLabel('Image description').fill('Synthetic website hosting equipment')
  const cover=page.frameLocator('iframe[title="Private website preview"]').getByRole('img',{name:'Synthetic website hosting equipment'})
  await cover.waitFor()
  assert.ok(await cover.evaluate(async img=>{await img.decode();return img.naturalWidth>0}))
  assert.deepEqual(actions,[],'Photo preparation never uploads or publishes without explicit save')
  assert.equal(await page.getByRole('button',{name:'Publish website'}).isEnabled(),false)
  await page.getByRole('button',{name:'Save private draft'}).click()
  await page.getByText('Draft saved privately. The public website has not changed.').waitFor()
  assert.match(website.draft.heroImage,/^data:image\/webp;base64,/)
  assert.equal(await page.getByRole('link',{name:/fixture-site/}).count(),0)
  page.once('dialog',d=>d.dismiss())
  await page.getByRole('button',{name:'Publish website'}).click()
  assert.deepEqual(actions,['save'])
  page.once('dialog',d=>d.accept())
  await page.getByRole('button',{name:'Publish website'}).click()
  await page.getByRole('link',{name:/fixture-site/}).waitFor()
  page.once('dialog',d=>d.accept())
  await page.getByRole('button',{name:'Open member portal'}).click()
  await page.getByRole('link',{name:/Visit member registration/}).waitFor()
  assert.equal(await page.getByText('Payments: not connected').count(),1)
  if(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR){fs.mkdirSync(process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR,{recursive:true});await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:process.env.WEAVE_EQUIPMENT_SCREENSHOT_DIR+'/website-studio-360.png'})}
  await page.getByLabel('Headline').fill('Unpublished updated site')
  assert.equal(await page.getByRole('button',{name:'Publish saved update'}).isEnabled(),false)
  page.once('dialog',d=>d.accept())
  await page.getByRole('button',{name:'Unpublish'}).click()
  await page.getByText('Website unpublished. Your draft is still saved.').waitFor()
  assert.equal(await page.getByRole('link',{name:/fixture-site/}).count(),0)
  assert.deepEqual(actions,['save','publish','membership','unpublish'])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  console.log('360px Website Studio: private draft, sandboxed preview, explicit publish, member portal, unconnected payments, unpublished edits and unpublish passed.')
  await context.close()
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
