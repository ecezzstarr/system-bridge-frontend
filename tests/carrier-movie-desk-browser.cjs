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
    let operationalCarrier=false
    if(role==='agent'){
      await ctx.route(u=>u.origin===origin&&u.pathname==='/api/weave/lifestyles/legion',r=>r.fulfill({json:{success:true,employment:{active:false}}}))
      await ctx.route(u=>u.origin===origin&&u.pathname==='/api/terms',r=>r.fulfill({json:{success:true,needsAcceptance:false}}))
      await ctx.route(u=>u.origin===origin&&u.pathname==='/api/weave/lifestyles/access',r=>r.fulfill({json:{success:true,access:{active:true,status:'active',role:'agent',source:'agentic_bridger_one_time',positionScoped:true}}}))
      await ctx.route(u=>u.origin===origin&&u.pathname==='/api/carrier/access',r=>r.fulfill({json:{success:true,access:{active:operationalCarrier,position:operationalCarrier?'Ace':null,role:'agent',reason:operationalCarrier?'Eligible':'Ace not opened'}}}))
    }
    const page=await ctx.newPage()
    page.on('dialog',d=>d.accept())
    if(role==='guest'){
      const manifests=await Promise.all(['/manifest.webmanifest','/carrier/manifest.webmanifest','/system-switch/manifest.webmanifest','/lifestyle/manifest.webmanifest'].map(async path=>{
        const res=await ctx.request.get(origin+path);assert.equal(res.status(),200);return res.json()
      }))
      assert.deepEqual(manifests.map(m=>m.id),['/','/carrier','/system-switch','/lifestyle'])
      assert.deepEqual(manifests.map(m=>m.start_url),['/','/carrier','/system-switch/app','/lifestyle'])
      // Independent launcher IDs with a common origin scope allow traversal on one install.
      assert.deepEqual(manifests.map(m=>m.scope),['/','/','/','/'])
      const targets=[['Weave','/'],['Carrier','/carrier'],['System Switch','/system-switch/app'],['Lifestyle','/lifestyle'],['System Store','/system-store']]
      for(const [,start] of targets.slice(0,4)){
        await page.goto(origin+start)
        for(const [label,route] of targets){
          // The approved professional homepage has a compact menu rather than
          // repeating a large application grid. All apps remain reachable.
          const atHome=new URL(page.url()).pathname==='/'
          let link
          if(atHome&&label==='Weave')link=page.locator('[data-weave-professional-home] header a[href="/"]').first()
          else if(atHome){await page.getByText('Menu',{exact:true}).click();link=page.getByRole('navigation',{name:'More company destinations'}).getByRole('link',{name:label,exact:true})}
          else link=page.getByRole('navigation',{name:'Weave ecosystem apps'}).getByRole('link',{name:label,exact:true})
          await link.waitFor({state:'visible'})
          assert.equal(await link.getAttribute('href'),route)
          await link.click()
          await page.waitForURL(u=>u.origin===origin&&u.pathname===route)
          assert.equal(ctx.pages().length,1,'Ecosystem traversal uses the same page, no compulsory installation or new tab')
        }
      }
      const listing=await ctx.request.get(origin+'/api/system-store?category=WEAVE')
      assert.equal(listing.status(),200)
      const apps=(await listing.json()).systems.filter(a=>['weave','carrier','system-switch','lifestyle'].includes(a.public_slug))
      assert.equal(apps.length,4)
      for(const app of apps){
        assert.equal(app.ecosystem_id,'weave-of-presence')
        assert.equal(app.navigation_scope,'/')
        assert.equal(app.additional_install_required,false)
        assert.equal(app.price,0)
        const launch=await ctx.request.get(origin+app.launch_url,{maxRedirects:0})
        assert.equal(launch.status(),302)
        assert.equal(launch.headers().location,app.entry_url)
        const install=await ctx.request.get(origin+app.download_url,{maxRedirects:0})
        assert.equal(install.status(),302)
        assert.equal(install.headers().location,app.public_slug==='weave'?'/download':app.entry_url)
      }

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
      await page.goto(origin+'/lifestyle')
      await page.getByRole('heading',{name:'Lifestyle',exact:true}).waitFor()
      assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'),'/lifestyle/manifest.webmanifest')
      await page.locator('[data-lifestyle-public-carrier]').click()
      await page.waitForURL(origin+'/carrier')
      const store=await ctx.request.get(origin+'/api/system-store?q=carrier')
      assert.equal(store.status(),200)
      assert.ok((await store.json()).systems.some(a=>a.public_slug==='carrier'&&a.price===0&&a.entry_url==='/carrier'))
    }
    if(role==='agent'){
      // A verified Lifestyle user can always access the free public app,
      // but opening private Carrier operations still requires Ace.
      await page.goto(origin+'/weave/lifestyles')
      await page.getByText('LIFESTYLE OPEN',{exact:true}).waitFor()
      const lifestyle=page.locator('[data-weave-lifestyle-catalog=canonical]')
      assert.equal(await lifestyle.locator('a[href="/weave/carrier"]').count(),0)
      await lifestyle.locator('[data-lifestyle-public-carrier]').click()
      await page.waitForURL(origin+'/carrier')
      await page.getByRole('heading',{name:'Carrier',exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>localStorage.getItem('ssb_auth_token')),'carrier-test-token')
      operationalCarrier=true
      await page.goto(origin+'/weave/lifestyles')
      await lifestyle.locator('a[href="/weave/carrier"]').waitFor({state:'visible'})
      await page.goto(origin+'/weave/lifestyles/ace')
      const ace=page.locator('[data-lifestyle-home=ace]')
      await ace.locator('a[href="/weave/carrier"]').waitFor({state:'visible'})
      await ace.locator('[data-lifestyle-public-carrier]').click()
      await page.waitForURL(origin+'/carrier')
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
