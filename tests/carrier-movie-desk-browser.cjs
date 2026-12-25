// Real Movie Center interface, isolated local mock of moderation API. No external media requests.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin=new URL(process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100').origin
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname))
const post={id:'11111111-1111-4111-8111-111111111111',title:'Synthetic clip',creator:'Fixture creator',source_url:'https://youtu.be/abcdefghijk',description:'Test-only clip',category:'comedy',state:'pending'}
;(async()=>{
 const browserOptions=process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}:{}
 let proposal=null,approval=false
 for(const role of ['guest','agent','admin']){
   const browser=await chromium.launch(browserOptions)
   const ctx=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'})
   try{
    if(role!=='guest')await ctx.addInitScript(role=>{localStorage.setItem('ssb_auth_token','carrier-test-token');localStorage.setItem('ssb_auth_user',JSON.stringify({id:'22222222-2222-4222-8222-222222222222',name:'Fixture',username:'fixture-'+role,role}))},role)
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin&&['https:','http:'].includes(u.protocol))return r.abort();return r.continue()})
    await ctx.route(u=>u.origin===origin&&u.pathname==='/api/divine-shield/status',r=>r.fulfill({json:{success:true,active:false,administrationBypass:role==='admin',sessionValid:true}}))
    await ctx.route(u=>u.origin===origin&&u.pathname==='/api/carrier/movies',async r=>{
     assert.equal(r.request().headers().authorization,'Bearer carrier-test-token')
     if(r.request().method()==='POST'){
      const b=r.request().postDataJSON()
      if(role==='agent'){assert.equal(b.action,'suggest');assert.equal(b.sourceUrl,post.source_url);assert.equal(b.attributionConfirmed,true);proposal=b}
      else{assert.equal(role,'admin');assert.equal(b.action,'moderate_post');assert.equal(b.state,'published');assert.equal(b.reviewConfirmed,true);approval=true}
      return r.fulfill({json:{success:true,result:{id:post.id,state:role==='admin'?'published':'pending'}}})
     }
     return r.fulfill({json:{canModerate:role==='admin',posts:proposal?[{...post,state:approval?'published':'pending'}]:[],comments:[]}})
    })
    const page=await ctx.newPage()
    page.on('dialog',d=>d.accept())
    if(role==='guest'){
      const manifests=await Promise.all(['/manifest.webmanifest','/carrier/manifest.webmanifest','/system-switch/manifest.webmanifest'].map(async path=>{
        const res=await ctx.request.get(origin+path);assert.equal(res.status(),200);return res.json()
      }))
      assert.deepEqual(manifests.map(m=>m.id),['/','/carrier','/system-switch'])
      assert.deepEqual(manifests.map(m=>m.start_url),['/','/carrier','/system-switch/app'])
      await page.goto(origin+'/carrier')
      await page.getByRole('heading',{name:'Carrier',exact:true}).waitFor()
      assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/carrier/manifest.webmanifest')
      await page.getByLabel('Website or search words').fill('https://example.org/')
      await page.getByRole('button',{name:'Save website'}).click()
      await page.getByRole('link',{name:'example.org'}).waitFor()
      await page.reload()
      await page.getByRole('link',{name:'example.org'}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Carrier public app must fit phone')
      await page.goto(origin+'/system-switch/app')
      await page.getByRole('heading',{name:'System Switch',exact:true}).waitFor()
      assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/system-switch/manifest.webmanifest')
      assert.equal(await page.getByRole('link',{name:'Enter System Switch'}).getAttribute('href'),'/system-switch')
      const store=await ctx.request.get(origin+'/api/system-store?q=carrier')
      assert.equal(store.status(),200)
      assert.ok((await store.json()).systems.some(a=>a.public_slug==='carrier'&&a.price===0&&a.entry_url==='/carrier'))
    }
    await page.goto(origin+'/carrier/movies')
    await page.getByRole('heading',{name:'Movie Center',exact:true}).waitFor()
    if(role==='guest'){
     assert.equal(await page.getByRole('button',{name:/Open .* desk/}).count(),0)
    }else{
     await page.getByRole('button',{name:/Open .* desk/}).click()
     const desk=page.getByRole('region',{name:'Movie Center curation desk'})
     if(role==='agent'){
      await desk.getByLabel('Original source URL').fill(post.source_url)
      await desk.getByLabel('Title',{exact:true}).fill(post.title)
      await desk.getByLabel('Original creator').fill(post.creator)
      await desk.getByLabel('Description',{exact:true}).fill(post.description)
      await desk.getByRole('checkbox').check()
      await desk.getByRole('button',{name:'Submit suggestion'}).click()
      await desk.getByText('Suggestion queued for Administrations.',{exact:false}).waitFor()
      await desk.getByText('Synthetic clip · pending',{exact:true}).waitFor()
      assert.equal(await desk.getByRole('button',{name:'Approve publication'}).count(),0)
     }else{
      await desk.getByRole('button',{name:'Approve publication'}).click()
      await desk.getByText('Synthetic clip · published',{exact:true}).waitFor()
      assert.equal(approval,true)
     }
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Mobile viewport must not overflow')
   }finally{await ctx.close();await browser.close()}
  }
  assert.ok(proposal&&approval)
  console.log('PASS Movie Center guest entrance, 360px staff proposal and Administrations review UI; synthetic only.')
})().catch(e=>{console.error(e);process.exitCode=1})
