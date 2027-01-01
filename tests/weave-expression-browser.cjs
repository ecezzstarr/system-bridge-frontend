// Presentation-only fixtures: no production credentials, orders or payments.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')
const load = require('./helpers/load-ts-module.cjs')
const { LEGACY_LOADER_LESSONS } = load('lib/weave-loader-copy-history.ts')
const { FLAME_EVENT } = load('lib/weave-event.ts')

const output = path.resolve('presentation-results')
const origin = process.env.WEAVE_PRESENTATION_ORIGIN || 'http://127.0.0.1:3100'
const routes = ['/', '/company-overview', '/file-folder-preview', '/login', '/client/login', '/client/pro-verification']
const luminance = rgb => rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
const contrast = (a, b) => {
  const sorted = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (sorted[0] + .05) / (sorted[1] + .05)
}

async function checkLoaders(browser) {
  const cases = [
    {role:'visitor'}, {role:'agent'}, {role:'bridger'}, {role:'admin'},
    ...['standard','pro','premium','plus'].map(tier=>({role:'client',tier})),
    {role:'visitor',flame:true},
  ]
  for(const entry of cases){
    const context=await browser.newContext({viewport:{width:360,height:640},reducedMotion:'reduce'})
    if(entry.role!=='visitor')await context.addInitScript(({role,tier})=>{
      localStorage.setItem('ssb_auth_token','presentation-fixture')
      localStorage.setItem('ssb_auth_user',JSON.stringify({
        id:'11111111-1111-4111-8111-111111111111',role,name:'Presentation fixture',
        email:'presentation@example.invalid',file_folder_tier:tier,
      }))
    },entry)
    await context.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({
      success:true,active:false,sessionValid:true,items:[],needsAcceptance:false,
      employment:{active:false},
      event:{...FLAME_EVENT,status:entry.flame?'active':'planned',effectiveStatus:entry.flame?'active':'planned',autoStart:false},
      runtime:{config:{loading:{bootMinMs:12000,transitMinMs:2000,autoAdvanceMs:3000,lessons:LEGACY_LOADER_LESSONS}}},
    })}))
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    const audience=entry.flame?'flame-event':entry.role
    const label=entry.tier?'client-'+entry.tier:audience
    await page.goto(origin+(entry.flame?'/flame-event':entry.role==='client'?'/client/login':'/login'),{waitUntil:'domcontentloaded'})
    await page.locator('[data-environment-content-state="ready"]').waitFor({state:'visible',timeout:10000})
    assert.equal(await page.locator('.weave-loader-stable').count(),0,label+' has no global loader')
    assert.equal(await page.locator('[data-weave-radiance-crossing]').count(),0,label+' has no full-screen crossing')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.deepEqual(errors,[],label+' runtime errors')
    await page.screenshot({path:path.join(output,`direct-entry-${label}.png`)})
    await context.close()
  }
  console.log('PASS: direct entry at 360×640 across all roles, four File Folder tiers and Flame Event')
}

async function checkHomepageEntrances(browser) {
  for (const role of ['bridger', 'client']) {
    const context = await browser.newContext({reducedMotion:'reduce'})
    const user = {id:'11111111-1111-4111-8111-111111111111', role, name:'Presentation fixture', email:'fixture@example.invalid'}
    await context.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname
      const data = {success:true, items:[], sessionValid:true, needsAcceptance:false,employment:{active:false}}
      if (['/api/auth/login', '/api/client/weave-login'].includes(path)) Object.assign(data, {user, token:'presentation-fixture'})
      if (path === '/api/events/flame') data.event = {...FLAME_EVENT, effectiveStatus:'active'}
      if (path === '/api/client/file-folder-entry') data.active = true
      if (path === '/api/client/system-switch') Object.assign(data, {
        verified:true, file_folder_tier:'standard', client:user, workshop:{title:'Fixture workshop'},
        file_folder_world:{blueprints:[], builds:[], systems:[]},
      })
      return route.fulfill({json:data})
    })
    const page = await context.newPage()
    await page.goto(origin)
    await page.locator('[data-weave-professional-home]').waitFor({state:'visible'})
    assert.equal(await page.locator('[data-weave-open-world-home="live"]').count(),0,'Sign-in does not require starting the scene')
    await page.getByRole('link',{name:role==='client'?/^Client access/:/^Staff access/}).click()
    const form = page.locator('form')
    await form.locator('input').first().fill(role === 'client' ? 'FF-123456' : user.email)
    await form.locator('input[type=password]').fill('presentation-fixture')
    await form.locator('button[type=submit]').click()
    await page.waitForURL(origin + (role === 'client' ? '/client/event' : '/event'))
    await page.goto(origin)
    const own = role==='client'?'Dream Lovely':'Hope'
    const link = page.getByRole('link',{name:new RegExp('^'+own)})
    await link.waitFor({state:'visible'})
    assert.equal(await link.getAttribute('href'),role==='client'?'/client/dashboard':'/bridger/dashboard')
    await page.goto(origin+'/company-grounds')
    const scene = page.locator('#grounds-panorama')
    if (role === 'client') {
      await scene.getByRole('button', {name:'Library access'}).click()
      await page.getByRole('link', {name:'Open File Folder Library'}).click()
      await page.waitForFunction(() => document.querySelector('#ff-build-district')?.value === 'library_district')
    } else {
      await scene.getByRole('button', {name:/Check access to Agents/}).click()
      const denial = page.locator('dialog[open]')
      assert.equal(await denial.getByRole('link').getAttribute('href'), '/bridger/dashboard')
      await denial.getByRole('button', {name:'Stay on the grounds'}).click()
    }
    await context.close()
  }
  console.log('PASS: staff and Client event arrival, department access and Client Library')
}

async function checkLoopTwoWorkspaceDoors(browser) {
  const arrivals = [
    ['visitor', '/flame-event', '/login'],
    ['admin', '/event', '/admin/dashboard'],
    ['agent', '/event', '/agent/dashboard'],
    ['bridger', '/event', '/bridger/dashboard'],
    ['client', '/client/event', '/client/dashboard'],
  ]
  for (const [role, arrival, destination] of arrivals) {
    const context = await browser.newContext({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce'})
    const user = {id:'11111111-1111-4111-8111-111111111111', role, name:'Presentation fixture', email:'fixture@example.invalid'}
    if (role !== 'visitor') await context.addInitScript(user => {
      localStorage.setItem('ssb_auth_token','presentation-fixture')
      localStorage.setItem('ssb_auth_user', JSON.stringify(user))
    },user)
    const estate={domainId:'public-estate',publicName:'Fixture Customer Door',tier:'standard',stage:'operating',
      location:{slot:1,x:18.5,z:0,region:'ember_reach'},activity:{activeBuilds:0,operatingSystems:1,jointFormations:0},
      customerDoor:{open:true,href:'/market/fixture?via=system-switch'}}
    const closedEstate={...estate,domainId:'closed-estate',publicName:'Unpublished estate',
      location:{...estate.location,slot:2},customerDoor:{open:false,href:null}}
    await context.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname
      const common={success:true, active:false, items:[], sessionValid:true, needsAcceptance:false,employment:{active:false}}
      if(path==='/api/system-switch/open-world')return route.fulfill({json:{...common,domains:[estate,closedEstate]}})
      if(path==='/api/client/company-loop-connections')return route.fulfill({json:{...common,domainId:'closed-estate',worldSlot:2}})
      return route.fulfill({json:common})
    })
    const page = await context.newPage()
    await page.clock.setFixedTime(new Date('2026-12-05T12:00:00Z'))
    await page.goto(origin + arrival)
    const entrance = page.locator('[data-loop-two-event-design]')
    await entrance.getByRole('heading',{name:'Country Formation',exact:true}).waitFor({state:'visible'})
    assert.equal(await entrance.locator('img, canvas, video').count(),0,'Loop 2 is an interface, not a poster or 3D scene')
    const workspaceLink = entrance.locator('[data-country-event-entrance="workspace"]')
    assert.equal(await workspaceLink.getAttribute('href'),destination,role+' goes to its own workspace')
    assert.equal(await entrance.locator('[aria-current="step"]').innerText().then(t=>t.includes('Country Formation')),true)
    const buildings = entrance.getByRole('navigation',{name:'Company buildings'})
    assert.equal(await buildings.getByRole('link').count(),role==='visitor'?4:1)
    await entrance.getByRole('button',{name:'Customer Doors',exact:true}).tap()
    const customers = page.getByRole('dialog',{name:'Customer Doors'})
    await customers.waitFor()
    await customers.getByRole('button',{name:/Fixture Customer Door/}).waitFor()
    assert.equal(await customers.getByText('Unpublished estate',{exact:true}).count(),0)
    await customers.getByRole('button',{name:/Fixture Customer Door/}).tap()
    const listing=page.getByRole('dialog',{name:'Fixture Customer Door'})
    assert.equal(await listing.getByRole('link',{name:/Open public Customer Door/}).getAttribute('href'),'/market/fixture?via=system-switch#offers')
    const privateDoor=entrance.locator('[data-ground-private-estate]')
    if(role==='client')assert.equal(await privateDoor.getAttribute('href'),'/client/system-switch')
    else assert.equal(await privateDoor.count(),0)

    await listing.getByRole('button',{name:/Close/}).tap()
    assert.equal(await workspaceLink.evaluate(element => {
      const r=element.getBoundingClientRect()
      return r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('a')===element
    }),true,role+' workspace must remain visible and unobstructed')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,role+' event horizontal overflow')
    const work = entrance.locator('[data-country-event-entrance="workspace"]')
    await work.tap()
    await page.waitForURL(new URL(destination,origin).href)
    if(role==='visitor'){
      await page.locator('form input[type="password"]').first().waitFor({state:'visible'})
    }else{
      const workspace=page.locator('[data-flame-primary-workspace="'+role+'"]')
      await workspace.getByRole('heading',{name:role==='admin'?'Operations console':'Work with Flame',exact:true}).waitFor({state:'visible'})
      const composerName=role==='admin'?'Message Eight':'Message Echo'
      await workspace.getByRole('textbox',{name:composerName,exact:true}).waitFor({state:'visible'})
      const tools=workspace.locator('[data-flame-manual-tools="'+role+'"]')
      const legacy={
        admin:'[data-admin-workplace]',agent:'[data-agent-workplace]',
        bridger:'[data-bridger-workplace]',client:'[data-department="dream-lovely"]',
      }[role]
      assert.equal(await tools.locator(legacy).count(),0,role+' opens its conversation without rendering the manual workshop')
      await workspace.getByRole('button',{name:role==='admin'?'Open workshop directory':'Other workshop tools',exact:true}).tap()
      await tools.locator(legacy).waitFor({state:'visible'})
      await workspace.getByRole('button',{name:'Hide workshop tools',exact:true}).tap()
      await tools.locator(legacy).waitFor({state:'detached'})
      assert.equal(await workspace.getByRole('textbox',{name:composerName,exact:true}).isVisible(),true,role+' keeps its primary conversation mounted')
    }
    await context.close()
  }
  console.log('PASS: Loop 2 mobile workspace access for all positions; event and workspace links unobstructed')
}

async function checkWorkspaceRecovery(browser) {
  for (const role of ['agent','bridger']) {
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    await context.addInitScript(role=>{
      localStorage.setItem('ssb_auth_token','presentation-fixture')
      localStorage.setItem('ssb_auth_user',JSON.stringify({
        id:'11111111-1111-4111-8111-111111111111',role,name:'Workspace fixture',email:'fixture@example.invalid',
      }))
    },role)
    const positionPath='/api/weave/lifestyles/legion'
    let requests=0, catalogRequests=0, exclusive=false, allowPosition=false
    await context.route('**/api/**', async route=>{
      const url=new URL(route.request().url())
      if(url.pathname===positionPath&&url.searchParams.get('scope')==='position'){
        requests++
        if(!allowPosition)return route.fulfill({status:503,json:{success:false}})
        return route.fulfill({json:{success:true,employment:{active:exclusive}}})
      }
      if(url.pathname===positionPath)catalogRequests++
      return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:exclusive}}})
    })
    try {
      const page=await context.newPage()
      const dashboard=page.locator('[data-flame-primary-workspace="'+role+'"]')
      await page.goto(origin+'/'+role+'/dashboard',{waitUntil:'domcontentloaded'})
      const retry=page.getByRole('button',{name:'Retry workspace check'})
      await retry.waitFor()
      assert.equal(await dashboard.count(),0,'Unknown position must not open protected work')
      allowPosition=true
      await retry.tap()
      await dashboard.getByRole('textbox',{name:'Message Echo',exact:true}).waitFor({state:'visible'})
      assert.equal(requests,2,'one position request and one explicit retry')
      assert.equal(catalogRequests,0,'dashboard never downloads the Legion marketplace')

      exclusive=true
      await page.evaluate(()=>window.dispatchEvent(new Event('weave:legion-position-changed')))
      await page.waitForURL(origin+'/weave/lifestyles/legion')
      assert.equal(await dashboard.count(),0,'exclusive Legion remains redirected to its own work')
    } finally { await context.close() }
  }
  const manager=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  try {
    await manager.addInitScript(()=>{
      localStorage.setItem('ssb_auth_token','presentation-fixture')
      localStorage.setItem('ssb_auth_user',JSON.stringify({
        id:'11111111-1111-4111-8111-111111111111',role:'bridger',name:'Regional fixture',email:'fixture@example.invalid',
      }))
    })
    let regionReady=false
    await manager.route('**/api/**',route=>{
      const url=new URL(route.request().url())
      if(url.pathname==='/api/regional-manager/workspace'){
        if(!regionReady)return route.fulfill({status:503,json:{error:'Unable to read regional records'}})
        return route.fulfill({json:{mode:'member',managerId:'22222222-2222-4222-8222-222222222222',membership:null,team:[],tasks:[],checkins:[],supportAvailable:true,supportQueue:[],summary:null,metrics:null}})
      }
      return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
    })
    const page=await manager.newPage()
    await page.goto(origin+'/weave/lifestyles/regional-manager/workspace',{waitUntil:'domcontentloaded'})
    const retry=page.getByRole('button',{name:'Retry regional workspace'})
    await retry.waitFor()
    await page.bringToFront()
    regionReady=true
    await Promise.all([
      page.waitForResponse(response=>new URL(response.url()).pathname==='/api/regional-manager/workspace'&&response.ok()),
      retry.tap(),
    ])
    await page.getByRole('heading',{name:'My Regional Work & Check-in'}).waitFor()
  } finally { await manager.close() }
  console.log('PASS: signed-in Agent and Bridger workspace retry, lightweight status, and exclusive-role routing')
}

async function checkInsideEachDepartment(browser) {
  // Signed-in phone routes. Force a read error, retry successfully, and never
  // send an actual order, publication, payment, or release request.
  const cases=[
    ['bridger','/bridger/my-prospects','/api/bridger/prospects','Retry my records','No prospects assigned yet.',{success:true,prospects:[]}],
    ['agent','/agent/distribution','/api/agent/distribution','Retry stock and outlet records',null,{success:true,stock:[],outlets:[],placements:[],summary:{}}],
    ['client','/client/staff-workspace','/api/client/staff-workspace','Retry workspace check','This workspace is reserved for Clients with an Administrations-approved employee offer.',{employed:false}],
    ['admin','/admin/release-workshop','/api/admin/release-workshop','Retry release status',null,{success:true,activeRelease:null,healthyReleases:[],jobs:[]}],
  ]
  for(const [role,entry,endpoint,retryText,afterText,payload] of cases){
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    try {
      await ctx.addInitScript(role=>{
        localStorage.setItem('ssb_auth_token','presentation-fixture')
        localStorage.setItem('ssb_auth_user',JSON.stringify({
          id:'11111111-1111-4111-8111-111111111111',role,name:'Workspace fixture',email:'fixture@example.invalid',
        }))
      },role)
      let success=false
      await ctx.route('**/api/**',route=>{
        const url=new URL(route.request().url())
        if(url.pathname===endpoint)return route.fulfill(success?{json:payload}:{status:503,json:{success:false,error:'Records temporarily unavailable'}})
        if(url.pathname==='/api/admin/work-github-release')return route.fulfill({status:503,json:{success:false}})
        return route.fulfill({json:{
          success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,
          employment:{active:false},orders:[],doors:[],placements:[],outlets:[],
        }})
      })
      const page=await ctx.newPage()
      const errors=[]
      page.on('pageerror',error=>errors.push(error.message))
      await page.goto(origin+entry,{waitUntil:'domcontentloaded'})
      const retry=page.getByRole('button',{name:retryText,exact:true})
      await retry.waitFor()
      const workroom=page.locator('[data-weave-workspace-standard="workshop"]')
      await workroom.getByRole('navigation',{name:'Workshop location'}).locator('[aria-current="page"]').waitFor()
      await workroom.locator('[data-weave-workshop-guide-art]').waitFor({state:'hidden'})
      success=true
      const response=page.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.ok())
      await retry.tap()
      await response
      await retry.waitFor({state:'hidden'})
      if(afterText)await page.getByText(afterText,{exact:false}).first().waitFor()
      assert.equal(new URL(page.url()).pathname,entry)
      assert.deepEqual(errors,[],role+' workroom must not crash on a failed read')
    } finally{await ctx.close()}
  }
  console.log('PASS: Hope, Stability, Dream Lovely and A Time retry an internal workroom read on phones')
}

async function checkEchoWorkspaces(browser) {
  for(const [role,department] of [['bridger','Hope'],['agent','Stability'],['client','Dream Lovely'],['admin','A Time']]){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    try {
      await context.addInitScript(role=>{
        localStorage.setItem('ssb_auth_token','presentation-fixture')
        localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',role,name:'Echo fixture'}))
      },role)
      let loads=0
      let executions=0
      let humanSends=0
      let availabilityReads=0
      let showCreation=false
      const fixtureCapabilities=()=>({modelStatus:'fixture',actions:[
        {id:'find',title:'Find a workshop',available:true,command:'find '},
        {id:'create-image',title:'Create an image',available:showCreation,href:'/image-workshop/production'},
      ]})
      let hope={focus:null,due:0}
      const prospectId='88888888-8888-4888-8888-888888888888'
      const work={
        agent:['Work on outlet Sunrise','Save my next step: confirm stock','Resume my Stability work','Resume Stability work','Sunrise outlet'],
        client:['Inspect build Bakery Door','Save build next step: review the opening hours','Resume my File Folder work','Resume File Folder work','Bakery Door build'],
        admin:['Review the latest release','Save release next step: check preview health','Resume my release review','Resume release review','Release review'],
      }[role]
      let departmentWork=work?{focus:null}:null
      let savedWork=false
      const [namedDoor,namedPath]={
        bridger:['My Prospects','/bridger/my-prospects'],
        agent:['Distribution','/agent/distribution'],
        client:['File Folder','/client/system-switch'],
        admin:['Release Workshop','/admin/release-workshop'],
      }[role]
      const operation={kind:'execution',state:'ready',summary:'A free prospect can be claimed.',directions:[]}
      await context.route('**/api/**',route=>{
        const request=route.request()
        const endpoint=new URL(request.url()).pathname
        if(endpoint==='/api/company-guidance'||endpoint==='/api/client/messages'){
          assert.equal(endpoint,role==='client'?'/api/client/messages':'/api/company-guidance')
          if(request.method()==='GET')return route.fulfill({json:{messages:[]}})
          assert.deepEqual(request.postDataJSON(),{position:'admin',content:'A private question for staff.'})
          humanSends++
          return route.fulfill({json:{success:true,message:{id:'human-test',content:'A private question for staff.',userId:'11111111-1111-4111-8111-111111111111',sender_type:role}}})
        }
        if(endpoint==='/api/eight/study'){
          assert.equal(role,'admin')
          return route.fulfill({json:{brief:{slot:1,finishedAt:'2026-12-08T12:17:00Z',observation:'I found a release worth reviewing.',next:'Inspect the verified source.',companyNext:'File Folder payment proofs: 2 waiting. Review the original reference.',companyHandoff:'folder-proof',production:'passed',security:'passed'},runningSince:null,latestFinishedAt:'2026-12-08T12:17:00Z'}})
        }
        if(endpoint==='/api/eight/dev'){
          assert.equal(role,'admin')
          if(request.method()==='GET')return route.fulfill({json:{history:[],operator:true}})
          if(request.postDataJSON().mode==='assisted-draft'){
            assert.deepEqual(request.postDataJSON(),{command:'Write a public welcome brief',mode:'assisted-draft',approvedExternal:true})
            return route.fulfill({json:{message:'A completed welcome draft.',mode:'assisted-draft'}})
          }
          assert.deepEqual(request.postDataJSON(),{command:'check production status'})
          return route.fulfill({json:{message:'Release fixture verified',mode:'native'}})
        }
        if(new URL(request.url()).pathname==='/api/personal-flame'){
          if(request.method()==='GET'){
            if(new URL(request.url()).searchParams.get('view')==='availability'){
              availabilityReads++
              return route.fulfill({json:{capabilities:fixtureCapabilities()}})
            }
            loads++;return route.fulfill({json:{messages:[],hope:role==='bridger'?hope:null,departmentWork,capabilities:fixtureCapabilities()}})
          }
          const body=request.postDataJSON()
          const isClaim=body.message==='claim my daily free prospect'
          if(body.previewOnly)return route.fulfill({json:{movement:isClaim?operation:null}})
          if(body.message===namedDoor){
            const movement={kind:'navigation',state:'ready',summary:'Opening '+namedDoor+'.',directions:[],navigate:namedPath}
            return route.fulfill({json:{movement,messages:[{role:'assistant',content:movement.summary,movement}]}})
          }
          if(!isClaim){
            let content
            if(work){
              if(body.message===work[0]){
                departmentWork={focus:prospectId}
                content='Selected: '+work[4]
              }else if(body.message===work[1]){
                assert.equal(body.departmentFocus,prospectId)
                savedWork=true
                content='Saved next step: '+work[4]
              }else if(body.message===work[2]){
                assert.equal(body.departmentFocus,prospectId)
                assert.equal(savedWork,true)
                content='Resumed: '+work[4]
              }else throw Error('Unexpected department work: '+body.message)
              return route.fulfill({json:{movement:null,departmentWork,messages:[{role:'assistant',content}]}})
            }
            if(body.message==='Work on Ada’s Shop'){
              hope={...hope,focus:prospectId};content='Working on Ada’s Shop.'
            }else if(body.message==='She is interested; follow up today'){
              assert.equal(body.hopeFocus,prospectId)
              hope={...hope,due:1};content='Follow-up saved for Ada’s Shop.'
            }else if(body.message==='Resume my Hope work'){
              assert.equal(body.hopeFocus,prospectId)
              content='Working on Ada’s Shop. Follow-up: today.'
            }else throw Error('Unexpected Echo interaction: '+body.message)
            return route.fulfill({json:{movement:null,hope,messages:[{role:'assistant',content}]}})
          }
          executions++
          const movement={...operation,state:'verified'}
          return route.fulfill({json:{movement,messages:[{role:'assistant',content:'Prospect claimed. No message was sent.',movement}]}})
        }
        return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
      })
      const page=await context.newPage()
      const path='/'+role+'/dashboard'
      await page.goto(origin+path,{waitUntil:'domcontentloaded'})
      const surface=page.locator('[data-flame-primary-workspace="'+role+'"]')
      await surface.getByRole('heading',{name:role==='admin'?'Operations console':'Work with Flame'}).waitFor()
      assert.equal(await surface.getAttribute('data-weave-workspace-standard'),'department')
      const frame=await surface.evaluate(element=>({
        radius:parseFloat(getComputedStyle(element).borderRadius),
        rem:parseFloat(getComputedStyle(document.documentElement).fontSize),
        accent:getComputedStyle(element).getPropertyValue('--weave-work-brass').trim(),
        materialRadius:parseFloat(getComputedStyle(element).getPropertyValue('--weave-industry-radius')),
      }))
      assert.ok(Math.abs(frame.radius-frame.rem*frame.materialRadius)<.01,department+' uses the shared material frame at its current text scale')
      assert.equal(frame.accent,'#e4c18a',department+' inherits the company material palette')
      assert.equal(await surface.evaluate(element=>getComputedStyle(element).colorScheme),'light',department+' restores the white Plus theme')
      assert.equal(await surface.locator('[data-flame-manual-tools]').isVisible(),false,department+' shows Flame before loading its manual tools')
      assert.equal(await page.getByRole('button',{name:'Talk to Echo',exact:true}).count(),0)
      if(role==='admin'){
        const eight=surface.getByRole('textbox',{name:'Message Eight',exact:true})
        await eight.waitFor()
        const firstMessage=surface.getByRole('article',{name:'Message from Eight'})
        await firstMessage.getByText('I found a release worth reviewing.',{exact:true}).waitFor({state:'visible'})
        assert.match(await firstMessage.innerText(),/File Folder payment proofs: 2 waiting/)
        const handoff=firstMessage.getByRole('link',{name:'Open current queue'})
        assert.equal(await handoff.getAttribute('href'),'/admin/control-center#bridge')
        await firstMessage.getByRole('button',{name:'Discuss with Eight'}).tap()
        assert.equal(await eight.inputValue(),'What did you learn?','Eight can start without a user turn, and follow-up is an editable draft')
        await surface.getByRole('heading',{name:'What would you like to do?'}).waitFor({state:'visible'})
        await surface.getByRole('button',{name:'Inspect release',exact:true}).tap()
        assert.equal(await eight.inputValue(),'check production status')
        assert.equal(loads,0,'A Time does not load Echo until requested')
        assert.equal(await surface.getByRole('navigation',{name:'A Time workshops'}).count(),0,'Eight starts with the conversation, not the workshop directory')
        await surface.getByRole('button',{name:'Conversation tools',exact:true}).tap()
        const workshopNavigation=surface.getByRole('navigation',{name:'A Time workshops'})
        const expectedWorkshopHrefs=[
          '/admin/native-foundry','/admin/flame-training','/admin/code-workshop','/admin/github-workshop',
          '/admin/sovereign-server','/admin/release-workshop','/admin/origin-systems','/weave/lifestyles/sunshine/presence',
          '/flame/launch','/admin/bridging','/weave/reach-delivery?view=forensic','/admin/control-center#bridge',
          '/admin/file-folder-health','/admin/control-center#deposits','/admin/client-deposits','/admin/control-center#withdrawals',
          '/admin/email-outreach','/admin/file-folder-sales-manager','/admin/flame-provider','/admin/company-guidance',
          '/communications?tab=clients','/admin/river-call-settings'
        ]
        const actualWorkshopHrefs=await workshopNavigation.getByRole('link').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')))
        assert.deepEqual(actualWorkshopHrefs.sort(),expectedWorkshopHrefs.sort(),'all 22 approved workshop routes are present exactly once; no arbitrary links')
        assert.equal(await workshopNavigation.getByRole('link',{name:/Computer Workshop/}).getAttribute('href'),'/admin/sovereign-server')
        assert.equal(await workshopNavigation.getByRole('link',{name:/GitHub Workshop/}).getAttribute('href'),'/admin/github-workshop')
        assert.equal(await surface.getByRole('link',{name:/Customer Door launch review/}).getAttribute('href'),'/flame/launch')
        assert.equal(await surface.getByRole('link',{name:/Sunshine support review/}).getAttribute('href'),'/weave/lifestyles/sunshine/presence')
        assert.equal(await surface.getByRole('link',{name:/Native Foundry/}).getAttribute('href'),'/admin/native-foundry')
        await surface.getByRole('button',{name:'Conversation tools',exact:true}).tap()
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
        await eight.fill('check production status')
        await surface.getByRole('button',{name:'Send message to Eight'}).tap()
        await surface.getByText('Release fixture verified',{exact:true}).waitFor()
        await surface.getByRole('button',{name:'Assisted draft',exact:true}).tap()
        await eight.fill('Write a public welcome brief')
        await surface.getByRole('button',{name:'Send message to Eight'}).tap()
        const approval=surface.getByRole('region',{name:'Approve assisted draft'})
        await approval.getByRole('button',{name:'Cancel'}).tap()
        assert.equal(await eight.inputValue(),'Write a public welcome brief')
        await surface.getByRole('button',{name:'Send message to Eight'}).tap()
        await approval.getByRole('button',{name:'Approve this message'}).tap()
        await surface.getByText('A completed welcome draft.',{exact:true}).waitFor()
        await eight.fill('Keep this Eight draft')
        const model=surface.getByRole('combobox',{name:'Flame model'})
        await model.selectOption('river')
        const river=surface.getByRole('textbox',{name:'Message River',exact:true})
        await river.waitFor()
        assert.equal(await eight.count(),0,'Inactive Eight does not remain mounted')
        assert.equal(await surface.locator('[data-flame-composer-input]').count(),1)
        await model.selectOption('eight')
        await eight.waitFor()
        assert.equal(await river.count(),0)
        assert.equal(await eight.inputValue(),'Keep this Eight draft','Returning restores the draft for that databoard')
        await model.selectOption('echo')
        await surface.getByRole('textbox',{name:'Message Echo',exact:true}).waitFor()
        assert.equal(await surface.locator('[data-flame-composer-input]').count(),1)
        await page.getByRole('button',{name:'Open Flame workspace',exact:true}).tap()
        await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Message Echo')
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      }
      const composer=surface.getByRole('textbox',{name:'Message Echo',exact:true})
      await composer.waitFor()
      await surface.getByText(department,{exact:false}).first().waitFor()
      assert.equal(new URL(page.url()).pathname,path)
      await page.waitForFunction(()=>document.querySelector('[data-flame-primary-workspace] [aria-label="Message Echo"]')?.disabled===false)
      assert.equal(loads,1)
      assert.equal(await page.getByRole('textbox',{name:'Message Echo',exact:true}).count(),1)
      const talk=surface.getByRole('region',{name:'Echo workspace conversation',exact:true})
      assert.equal(await talk.locator('[data-flame-chat-composer]').count(),1)
      const chatColors=await talk.evaluate(element=>{
        const rgb=value=>value.match(/\d+/g).slice(0,3).map(Number)
        const tab=element.querySelector('[data-weave-flame-tabs] button[aria-pressed=true]')
        const channel=element.querySelector('[data-flame-reading-channel]')
        const channelStyle=getComputedStyle(channel)
        const frameStyle=getComputedStyle(element)
        return {reading:rgb(channelStyle.backgroundColor),readingText:rgb(channelStyle.color),channelMaterial:channelStyle.backgroundImage,frameMaterial:frameStyle.backgroundImage,tab:rgb(getComputedStyle(tab).backgroundColor),text:rgb(getComputedStyle(tab).color),scheme:frameStyle.colorScheme}
      })
      assert.equal(chatColors.scheme,'light')
      assert.ok(chatColors.reading.every(value=>value>=205),'Echo preserves a light glass instrument reading channel')
      assert.match(chatColors.channelMaterial,/machined-aluminum\.webp/,'Echo glass reading channel uses the real underlying alloy')
      assert.match(chatColors.frameMaterial,/machined-aluminum\.webp/,'Echo enclosure uses the machined metal finish')
      assert.ok(contrast(chatColors.readingText,chatColors.reading)>=4.5,'Echo reading channel remains legible')
      assert.ok(contrast(chatColors.text,chatColors.tab)>=4.5,'The selected chat tab remains readable on Plus gold')
      const intro=talk.getByRole('heading',{name:'What would you like to do?'})
      await intro.waitFor({state:'visible'})
      await talk.getByRole('button',{name:'Help me get started',exact:true}).tap()
      assert.equal(await composer.inputValue(),'Explain my department','First-step example fills the composer without sending')
      assert.equal(await composer.evaluate(el=>document.activeElement===el),true)
      assert.equal(await intro.isVisible(),true,'Choosing a prompt must not start a conversation')
      await composer.fill('')

      assert.equal(await page.locator('[data-weave-guide-bubble]:visible').count(),0,'No fixed guide can intercept the mobile composer')
      assert.equal(await talk.getByRole('button',{name:'Deposit',exact:true}).count(),0)
      await talk.getByRole('button',{name:'Conversation tools',exact:true}).tap()
      if(role==='bridger'){
        await talk.getByRole('button',{name:'Find a workshop',exact:true}).last().waitFor()
        assert.equal(await talk.getByRole('button',{name:'Create an image',exact:true}).count(),0)
        showCreation=true
        await page.evaluate(()=>{
          const original=Date.now
          try{Date.now=()=>original()+20000;window.dispatchEvent(new Event('focus'))}
          finally{Date.now=original}
        })
        await talk.getByRole('button',{name:'Create an image',exact:true}).waitFor()
        assert.equal(availabilityReads,1,'Visible focus refreshes availability without loading records again')
      }
      await talk.getByText('Account and other tools',{exact:true}).tap()
      await talk.getByRole('button',{name:'Deposit',exact:true}).waitFor()
      await talk.getByRole('button',{name:'Conversation tools',exact:true}).tap()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      if(role==='bridger'||role==='client'){
        await composer.fill('Talk to Administrations')
        await surface.getByRole('button',{name:'Send message',exact:true}).tap()
        const human=surface.getByRole('textbox',{name:'Message for Weave staff',exact:true})
        await human.waitFor()
        assert.equal(humanSends,0,'Opening human contact must not send the Echo instruction')
        await human.fill('A private question for staff.')
        await surface.getByRole('button',{name:'Send to Weave staff',exact:true}).tap()
        await surface.getByText('Message sent to the human thread.',{exact:true}).waitFor()
        assert.equal(humanSends,1)
        await surface.getByRole('button',{name:'Close Weave contacts',exact:true}).tap()
      }
      if(role==='bridger'){
        await composer.fill('claim my daily free prospect')
        await surface.getByRole('button',{name:'Send message',exact:true}).tap()
        const confirm=surface.getByRole('button',{name:'Confirm free prospect claim',exact:true})
        await confirm.waitFor()
        assert.equal(executions,0)
        await confirm.tap()
        await surface.getByText('Prospect claimed. No message was sent.').waitFor()
        assert.equal(executions,1)
        const say=async message=>{
          await composer.fill(message)
          await surface.getByRole('button',{name:'Send message',exact:true}).tap()
        }
        await say('Work on Ada’s Shop')
        await surface.getByText('Working on Ada’s Shop.',{exact:true}).waitFor()
        await say('She is interested; follow up today')
        await surface.getByText('Follow-up saved for Ada’s Shop.',{exact:true}).waitFor()
        await page.reload({waitUntil:'domcontentloaded'})
        await surface.getByRole('button',{name:'1 Hope follow-up due',exact:true}).waitFor()
        await surface.getByRole('button',{name:'Resume Hope work',exact:true}).tap()
        await surface.getByText('Working on Ada’s Shop. Follow-up: today.',{exact:true}).waitFor()
        assert.equal(new URL(page.url()).pathname,path)
      }else{
        const say=async message=>{
          await composer.fill(message)
          await surface.getByRole('button',{name:'Send message',exact:true}).tap()
        }
        await say(work[0])
        await surface.getByText('Selected: '+work[4],{exact:true}).waitFor()
        await say(work[1])
        await surface.getByText('Saved next step: '+work[4],{exact:true}).waitFor()
        await page.reload({waitUntil:'domcontentloaded'})
        if(role==='admin')await surface.getByRole('combobox',{name:'Flame model'}).selectOption('echo')
        await surface.getByRole('button',{name:work[3],exact:true}).tap()
        await surface.getByText('Resumed: '+work[4],{exact:true}).waitFor()
        assert.equal(new URL(page.url()).pathname,path)
      }
      await composer.fill(namedDoor)
      await Promise.all([
        page.waitForURL(url=>url.pathname===namedPath),
        surface.getByRole('button',{name:'Send message',exact:true}).tap(),
      ])
    } finally {await context.close()}
  }
  console.log('PASS: Flame composer is the signed-in work surface in all four departments, with manual tools closed')
  console.log('PASS: Echo department work resumes after reload in Hope, Stability, Dream Lovely and A Time')
  console.log('PASS: naming a workshop or page opens it directly from Echo in all four departments')
}

async function checkDepartmentWorkReceipts(browser) {
  const cases=[
    ['agent','Record that Sunrise received two cartons','Record outlet receipt','Sunrise received two cartons. No payment or sale was recorded.','/agent/distribution',2],
    ['bridger','Save a Hope social draft titled Meet Weave: Bridgers connect customers with the company.','Save a Hope social draft','Private draft saved. Nothing was published.','/distribution-studio',2],
    ['client','Save Customer Door draft: product | Orange soap | 4500 NGN | Hand-cut orange soap','Save Customer Door draft','Offer draft saved. Nothing was published.','/client/system-switch',2],
    ['admin','Mark entry loan ENTRY-A-00000000ABCD under review','Put entry loan under review','Case marked under review. No approval or payment.','/admin/departmental-registration',0],
  ]
  for(const [role,command,title,summary,href,units] of cases){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
    const user='11111111-1111-4111-8111-111111111111'
    const source='22222222-2222-4222-8222-222222222222'
    const id='33333333-3333-4333-8333-333333333333'
    const receipt={id,sourceId:source,department:'Workshop fixture',summary,units,nextStep:'Check the resulting work record.',href,linkLabel:'Open work record',completedAt:'2026-12-07T12:00:00Z'}
    let committed=false
    let confirmed=0
    try{
      await context.addInitScript(({user,role})=>{
        localStorage.setItem('ssb_auth_token','presentation-fixture')
        localStorage.setItem('ssb_auth_user',JSON.stringify({id:user,role,name:'Department fixture'}))
      },{user,role})
      await context.route('**/api/**',route=>{
        const request=route.request()
        if(new URL(request.url()).pathname!=='/api/personal-flame')
          return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
        const answer={role:'assistant',content:summary,movement:{kind:'execution',state:'verified',directions:[],receipt}}
        if(request.method()==='GET')return route.fulfill({json:{messages:committed?[answer]:[],operationReceipts:committed?[receipt]:[]}})
        const body=request.postDataJSON()
        if(body.previewOnly){
          assert.equal(body.message,command)
          return route.fulfill({json:{operationReview:{id,title,summary:'Review fixture. No operation has been submitted.',units,expiresAt:'2026-12-07T12:05:00Z'}}})
        }
        assert.deepEqual(body,{confirmWorkReview:id})
        confirmed++
        committed=true
        return route.fulfill({json:{messages:[answer],operationReceipt:receipt}})
      })
      const page=await context.newPage()
      const path='/'+role+'/dashboard'
      await page.goto(origin+path,{waitUntil:'domcontentloaded'})
      const surface=page.locator('[data-flame-primary-workspace="'+role+'"]')
      if(role==='admin')await surface.getByRole('combobox',{name:'Flame model'}).selectOption('echo')
      async function requestReview(){
        await surface.getByRole('textbox',{name:'Message Echo'}).fill(command)
        await surface.getByRole('button',{name:'Send message',exact:true}).tap()
        const review=surface.getByRole('complementary',{name:'Review workshop operation'})
        await review.getByText('Review is free.',{exact:false}).waitFor()
        return review
      }
      const draft=await requestReview()
      assert.equal(confirmed,0)
      await draft.getByRole('button',{name:'Cancel',exact:true}).tap()
      assert.equal(confirmed,0)
      await (await requestReview()).getByRole('button',{name:'Confirm work'}).tap()
      await surface.getByRole('complementary',{name:'Verified work receipt'}).getByText(units+' units used',{exact:false}).waitFor()
      assert.equal(confirmed,1)
      assert.equal(new URL(page.url()).pathname,path)
      await page.reload({waitUntil:'domcontentloaded'})
      if(role==='admin')await surface.getByRole('combobox',{name:'Flame model'}).selectOption('echo')
      await surface.getByRole('button',{name:'Activity',exact:true}).tap()
      const historyReceipt=surface.getByRole('complementary',{name:'Verified work receipt'})
      await historyReceipt.getByText(source,{exact:false}).waitFor()
      await historyReceipt.getByText(summary,{exact:true}).waitFor()
    }finally{await context.close()}
  }
  console.log('PASS: Android-size Flame-first work review, confirmation, unit receipt and Activity recovery in all four departments')
}

async function checkLiveFlameConversations(browser){
  const starter='11111111-1111-4111-8111-111111111111'
  const recipient='22222222-2222-4222-8222-222222222222'
  const id='33333333-3333-4333-8333-333333333333'
  let state=null
  let messages=[]
  let opened=0
  const contexts=[]
  async function setup(role,user){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
    contexts.push(context)
    await context.addInitScript(({role,user})=>{
      localStorage.setItem('ssb_auth_token','presentation-fixture')
      localStorage.setItem('ssb_auth_user',JSON.stringify({id:user,role,name:role}))
    },{role,user})
    await context.route('**/api/**',async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.pathname!=='/api/flame-conversations')return route.fulfill({json:{success:true,sessionValid:true,items:[],active:false,needsAcceptance:false,employment:{active:false}}})
      const other={name:role==='admin'?'Bridger fixture':'Administrator fixture',role:role==='admin'?'bridger':'admin'}
      if(req.method()==='GET'){
        if(url.searchParams.has('people'))return route.fulfill({json:{contacts:[{id:recipient,...other,channel:'Administrations'}]}})
        const room={id,state,starter_id:starter,recipient_id:recipient,other,channel:'Administrations'}
        return route.fulfill({json:url.searchParams.has('conversation')?{room,messages}:{rooms:state?[room]:[]}})
      }
      const body=req.postDataJSON()
      if(body.action==='invite'){
        assert.equal(user,starter);assert.equal(body.recipientId,recipient);assert.deepEqual(Object.keys(body).sort(),['action','recipientId','requestId'])
        state='pending';opened++
      }else if(body.action==='accept'){assert.equal(user,recipient);state='accepted'}
      else if(body.action==='message'){assert.equal(state,'accepted');messages=[{id:'1',author_id:user,body:body.content}]}
      return route.fulfill({json:{id,state}})
    })
    return context.newPage()
  }
  try{
    const originator=await setup('bridger',starter),receiver=await setup('admin',recipient)
    await originator.bringToFront()
    await originator.goto(origin+'/flame-conversations')
    await originator.getByRole('button',{name:'Invite Administrator fixture',exact:true}).tap()
    await originator.getByText('Waiting for acceptance',{exact:false}).first().waitFor()
    assert.equal(await originator.getByRole('textbox',{name:'Message your contact'}).count(),0)
    assert.equal(opened,1)
    // Open the same URL carried by the notification.
    await receiver.bringToFront()
    await receiver.goto(origin+'/flame-conversations?conversation='+id)
    await receiver.getByRole('button',{name:'Accept and join'}).tap()
    await originator.bringToFront()
    const field=originator.getByRole('textbox',{name:'Message your contact'})
    await field.waitFor()
    await field.fill('Hello from the live room')
    await originator.getByRole('button',{name:'Send message',exact:true}).tap()
    await receiver.bringToFront()
    await receiver.getByText('Hello from the live room',{exact:false}).waitFor()
    assert.equal(messages.length,1)
    assert.equal(await originator.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  }finally{for(const context of contexts)await context.close()}
  console.log('PASS: Android-size private live invitation, acceptance and two-party chat')
}

async function checkEchoWalletConversation(browser) {
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const writes=[]
  let paid=false
  let queued=false
  let speechPosts=0
  const time='2026-12-06T12:00:00Z'
  const id='11111111-1111-4111-8111-111111111111'
  const plan={id:'fixture-plan',name:'Starter fixture',usdCents:100,units:20,description:'Mobile fixture'}
  const subscription={exempt:false,units:0,used:0,reserved:0,costs:{native_reply:1,model_reply:2,workshop_operation:1,creative_image:1,creative_text:1},plans:[plan]}
  await context.addInitScript(id=>{
    localStorage.setItem('ssb_auth_token','presentation-fixture')
    localStorage.setItem('ssb_auth_user',JSON.stringify({id,role:'bridger',name:'Wallet fixture'}))
  },id)
  await context.route('**/api/**',route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method()
    if(url.pathname==='/api/personal-flame'){
      if(method==='POST')speechPosts++
      return method==='POST'?route.fulfill({status:402,json:{error:'Prepaid usage required'}}):route.fulfill({json:{messages:[]}})
    }
    if(url.pathname==='/api/wallet/balance')return route.fulfill({json:{success:true,flameCoinBalance:100,recordedAt:time}})
    if(url.pathname==='/api/rate/flame-coin-ngn')return route.fulfill({json:{rate:100,source:'live',platformFeePercent:5}})
    if(url.pathname==='/api/deposit/paystack'&&method==='POST'){
      writes.push(['deposit',request.postDataJSON()])
      return route.fulfill({json:{success:true,status:'pending',depositId:id,reference:'ECHO-FIXTURE',amountNgn:1.25,paymentLink:'https://checkout.paystack.com/echo-fixture'}})
    }
    if(url.pathname==='/api/wallet/withdraw/opay'&&method==='POST'){
      writes.push(['withdraw',request.postDataJSON()]);queued=true
      return route.fulfill({json:{success:true,reference:'WD-FIXTURE',amountNgn:950,platformFeePercent:5}})
    }
    if(url.pathname==='/api/wallet/history'){
      const kind=url.searchParams.get('kind')
      const entries=kind==='withdrawal'?(queued?[{id,status:'pending',method:'opay',amount_trx:10,created_at:time,updated_at:time}]:[]):
        writes.some(w=>w[0]==='deposit')?[{id,status:paid?'approved':'pending',method:'paystack',reference:'ECHO-FIXTURE',amount_trx:1,created_at:time,updated_at:time,credit_count:paid?1:0,verified_at:paid?time:null}]:[]
      return route.fulfill({json:{success:true,entries,nextCursor:null,readAt:time}})
    }
    if(url.pathname==='/api/flame-subscription'){
      if(method==='POST'){
        writes.push(['usage',request.postDataJSON()])
        return route.fulfill({json:{purchase:{id:'usage-fixture',plan_id:plan.id,units:20,usd_cents:100,amount_trx:2},subscription:{...subscription,units:20},walletBalance:98}})
      }
      return route.fulfill({json:{subscription,walletBalance:100,quotes:[{planId:plan.id,name:plan.name,units:20,usdCents:100,usdPerTrx:0.5,amountTrx:2}]}})
    }
    return route.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
  })
  try{
    const page=await context.newPage()
    await page.goto(origin+'/bridger/dashboard',{waitUntil:'domcontentloaded'})
    const echo=page.locator('[data-flame-primary-workspace="bridger"]')
    await echo.getByRole('textbox',{name:'Message Echo'}).waitFor()
    const say=async text=>{
      await echo.getByRole('textbox',{name:'Message Echo'}).fill(text)
      await echo.getByRole('button',{name:'Send message'}).tap()
    }
    await say('I want to deposit')
    await echo.getByRole('textbox',{name:'Amount (NGN)'}).fill('1.25')
    await echo.getByRole('button',{name:'Review deposit'}).tap()
    assert.equal(writes.length,0,'review cannot begin checkout')
    const create=echo.getByRole('button',{name:'Create Paystack checkout'})
    assert(await create.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'checkout action is visible on first review')
    assert.equal(await echo.locator('[data-weave-flame-tabs]').isVisible(),false)
    await create.tap()
    await echo.getByText('Awaiting Paystack verification',{exact:false}).first().waitFor()
    assert.equal(await echo.getByRole('link',{name:'Open secure Paystack checkout'}).getAttribute('href'),'https://checkout.paystack.com/echo-fixture')
    assert.deepEqual(writes[0],['deposit',{amount:1.25}])
    paid=true
    await echo.getByRole('button',{name:'Refresh',exact:true}).tap()
    await echo.getByText('Paystack verified · wallet credited',{exact:false}).first().waitFor()
    await echo.getByText('Credit recorded for ECHO-FIXTURE',{exact:false}).waitFor()
    assert.equal(await echo.getByRole('link',{name:'Open secure Paystack checkout'}).count(),0)

    await say('Withdraw to my account')
    await echo.getByLabel('Withdrawal amount (TRX)').fill('10')
    await echo.getByLabel('Bank name').fill('Fixture bank')
    await echo.getByLabel('Account number').fill('0123456789')
    await echo.getByLabel('Account name').fill('Fixture owner')
    await echo.getByRole('button',{name:'Review withdrawal',exact:true}).tap()
    await echo.locator('[data-wallet-withdraw-review]').waitFor()
    assert.equal(writes.length,1,'withdrawal review does not submit a payout')
    await echo.getByRole('button',{name:'Confirm withdrawal request'}).tap()
    await echo.getByText('Pending Administrations review; payment has not been sent.',{exact:false}).waitFor()
    await echo.getByRole('button',{name:'Check wallet status'}).tap()
    await echo.getByText('Awaiting approval',{exact:false}).first().waitFor()

    await say('Top up my prepaid usage')
    await echo.getByRole('button',{name:'Select Starter fixture'}).tap()
    assert.equal(writes.length,2,'selecting prepaid usage only opens a review')
    await echo.getByRole('button',{name:'Confirm purchase'}).tap()
    await echo.getByText('20 units credited',{exact:true}).waitFor()
    assert.equal(writes[2][0],'usage')
    assert.equal(writes[2][1].confirmation,'BUY FLAME USAGE')
    assert.ok(writes[2][1].requestId)
    assert.equal(speechPosts,0,'wallet operation and payout details must not hit the metered chat API')
    assert.equal(new URL(page.url()).pathname,'/bridger/dashboard')
    console.log('PASS: Echo deposit verification, reviewed pending withdrawal and prepaid receipt in one workspace')
  } finally {await context.close()}
}

async function checkPublicEntryLoan(browser) {
  for (const role of ['agent','bridger']) {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    const calls=[]
    await context.route('**/api/**', route => {
      const pathname = new URL(route.request().url()).pathname
      const method=route.request().method()
      calls.push(method+' '+pathname)
      const payload = {success:true,active:false,items:[]}
      if (pathname === '/api/department-entry/ticket') Object.assign(payload, {
        accessToken:'presentation-fixture',
        ticket:{id:'fixture-'+role,ticketNumber:'ENTRY-FIXTURE',department:role.toUpperCase(),status:'PRESENTED',
          priceFlameCoin:12.5,loanPrincipal:12.5,priceUsd:5,amountNgn:7000,usdNgnRate:1400,trxNgnRate:560},
      })
      if(pathname === '/api/department-entry/loan-support') Object.assign(payload,{request:null})
      return route.fulfill({json:payload})
    })
    const page=await context.newPage()
    await page.goto(origin+'/register?role='+role+'&entry=loan')
    await page.getByRole('button',{name:'Open Entry Loan Support',exact:true}).tap()
    const loan=page.locator('#entry-loan-form')
    await loan.getByLabel('Full name').waitFor({state:'visible'})
    assert.ok(await loan.getByRole('checkbox').isVisible(),role+' applicant can review and consent to the loan')
    assert.equal(await loan.getByRole('checkbox').evaluate(el=>el.checked),false,'consent must not be preselected')
    assert.ok(calls.includes('POST /api/department-entry/ticket'))
    assert.equal(calls.some(call=>/POST .*paystack/.test(call)),false,'opening loan support must not start checkout')
    assert.equal(calls.includes('POST /api/department-entry/loan-support'),false,'opening the form must not submit it')
    await context.close()
  }
  console.log('PASS: public mobile Agent and Bridger loan form opens without checkout or auto-submission')
}

async function main() {
  fs.mkdirSync(output, { recursive: true })
  const browser = await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE ? {executablePath:process.env.WEAVE_BROWSER_EXECUTABLE} : {})
  const results = []
  try {
    await checkLoaders(browser)
    await checkHomepageEntrances(browser)
    await require('./weave-material-continuity-browser.cjs')(browser,origin)
    await checkLoopTwoWorkspaceDoors(browser)
    await checkWorkspaceRecovery(browser)
    await checkInsideEachDepartment(browser)
    await checkEchoWorkspaces(browser)
    await require("./flame-model-boards-mobile.cjs")(browser,origin)
    await require("./echo-regional-team-mobile.cjs")(browser,origin)
    await require('./regional-first-work-mobile.cjs')(browser,origin)
    await require('./flame-launch-mobile.cjs')(browser,origin)
    await checkDepartmentWorkReceipts(browser)
    await checkLiveFlameConversations(browser)
    await require('./flame-personal-mobile.cjs')(browser,origin)
    await checkEchoWalletConversation(browser)
    await checkPublicEntryLoan(browser)
    for (const width of [360, 390, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
      await context.route('**/api/**', route => route.fulfill({
        contentType: 'application/json', body: JSON.stringify({
          success: true, active: false, sessionValid: true, items: [],
          runtime: { config: { loading: { bootMinMs: 2000, transitMinMs: 2000, autoAdvanceMs: 1500 } } },
        }),
      }))
      const page = await context.newPage()
      for (const route of routes) {
        const errors = []
        const onError = error => errors.push(error.message)
        page.on('pageerror', onError)
        await page.goto(origin + route, { waitUntil: 'networkidle' })
        await page.locator('[data-environment-content-state="ready"]').waitFor({ state: 'visible', timeout: 10000 })
        assert.equal(await page.locator('.weave-loader-stable').count(), 0, 'No global loading cover')
        await page.evaluate(() => document.fonts.ready)
        const slug = route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')
        await page.screenshot({ path: path.join(output, `${slug}-${width}.png`), fullPage: true })
        const state = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          font: getComputedStyle(document.body).fontFamily,
          titleFont: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')).fontFamily : '',
          loaded: [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family),
          panels: [...document.querySelectorAll('[data-file-folder-inspection-copy]')].map(panel => {
            const article = panel.closest('article')
            const canvas = document.createElement('canvas')
            canvas.width = canvas.height = 1
            const pixel = canvas.getContext('2d', { willReadFrequently: true })
            const rgb = value => {
              pixel.clearRect(0, 0, 1, 1)
              pixel.fillStyle = value
              pixel.fillRect(0, 0, 1, 1)
              return Array.from(pixel.getImageData(0, 0, 1, 1).data).slice(0, 3)
            }
            // Read the displayed inspection copy against its own surface.
            const style = getComputedStyle(panel)
            const background = style.backgroundImage === 'none' ? style.backgroundColor
              : (style.backgroundImage.match(/rgba?\([^)]+\)/)?.[0] || style.backgroundColor)
            return {
              tier: article.dataset.fileFolderTier,
              ink: rgb(getComputedStyle(panel.querySelector('p')).color),
              headingInk: rgb(getComputedStyle(panel.querySelector('h3')).color),
              background: rgb(background),
            }
          }),
        }))
        assert.equal(state.overflow, false, `${route} overflows at ${width}px`)
        assert.match(state.font, /Weave Manrope/, `${route} uses the bundled body font`)
        assert.ok(state.loaded.some(font => font.includes('Weave Manrope')), 'Body font actually loaded')
        if (route==='/file-folder-preview') assert.match(state.titleFont,/Weave Manrope/,'Operating title uses the shared reading family')
        else if (route==='/') assert.match(state.titleFont,/Weave Cormorant/,'Professional entrance uses the bundled display family')
        else assert.ok(state.loaded.some(font => font.includes('Weave Cormorant')), 'Display font actually loaded where used')
        assert.deepEqual(errors, [], `${route} runtime errors`)
        if (route === '/') {
          const entrance=page.locator('[data-weave-professional-home]')
          await entrance.getByRole('heading',{name:'Build a business. Find meaningful work.'}).waitFor({state:'visible'})
          await entrance.getByRole('link',{name:/^Staff access/}).waitFor({state:'visible'})
          await entrance.getByRole('link',{name:/^Client access/}).waitFor({state:'visible'})
          const marketLink = entrance.locator('footer a[href="/market"]')
          await marketLink.waitFor({state:'visible'})
          assert.match(await marketLink.innerText(), /Customer Market/)
          const buyLink = entrance.locator('a[data-buy-file-folder][href="/file-folder"]')
          await buyLink.waitFor({state:'visible'})
          assert.match(await buyLink.innerText(), /Buy a File Folder/)
          assert.equal(await page.locator('[data-weave-open-world-home], [data-weave-professional-home] canvas, [data-weave-professional-home] a[href="/company-grounds/3d"]').count(),0,'The homepage neither offers nor renders a 3D scene')
          assert.equal(await entrance.getByRole('button',{name:/Enter Company Grounds in 3D/}).count(),0)
          await page.goto(origin+'/company-grounds',{waitUntil:'networkidle'})
          const company = await page.evaluate(() => {
            const grounds = document.querySelector('[data-weave-company-home="company-grounds"]')
            const panorama = grounds?.querySelector('img[src="/images/weave-company-file-folder.webp"]')
            return {
              grounds: Boolean(grounds),
              original: Boolean(document.querySelector('[data-public-weave-world]')),
              imageLoaded: Boolean(panorama && panorama instanceof HTMLImageElement && panorama.complete && panorama.naturalWidth > 0),
              registration: Boolean(grounds?.querySelector('a[href="/register"]')),
              client: Boolean(grounds?.querySelector('a[href="/client/register"]')),
              services: Boolean(grounds?.querySelector('a[href="/company-overview"]')),
            }
          })
          assert.ok(company.grounds && company.imageLoaded, 'The old panorama remains available as the recovery entrance')
          assert.equal(company.original, false, 'The former WEAVE homepage must not appear underneath the Company Grounds')
          assert.ok(company.registration && company.client && company.services, 'Mobile company gates and public services remain reachable')
          const scene = page.locator('#grounds-panorama')
          const artwork = scene.locator('img')
          // Measure against the printed centers on the 1536 × 1152 original.
          for (const [label, x, y] of [
            ['Digital Infrastructure', 1320, 385], ['Departments', 1320, 454],
            ['Services', 1320, 519], ['Physical Operations', 1320, 588],
            ['Register or login as staff', 1310, 733], ['Login as Client', 1310, 815],
          ]) {
            await scene.getByLabel(label, {exact:true}).scrollIntoViewIfNeeded()
            const hit = await artwork.evaluate((img, [x, y]) => {
              const box = img.getBoundingClientRect()
              return document.elementFromPoint(box.left + x / img.naturalWidth * box.width,
                box.top + y / img.naturalHeight * box.height)?.closest('a, button')?.getAttribute('aria-label')
            }, [x, y])
            assert.equal(hit, label, 'Printed control opens its matching entrance')
          }
          assert.equal(await scene.getByRole('link', {name:'Home', exact:true}).getAttribute('href'),'/')
          await scene.getByRole('button', {name:'Register or login as staff'}).click()
          const staff = page.getByRole('dialog', {name:'Staff access'})
          assert.equal(await staff.getByRole('link', {name:'Register as staff'}).getAttribute('href'), '/register')
          await staff.getByRole('button', {name:'Close'}).click()
          await scene.getByRole('button', {name:'Library access'}).click()
          const library = page.getByRole('dialog', {name:'Library access'})
          assert.equal(await library.getByRole('link', {name:'Client File Folder login'}).getAttribute('href'), '/client/login')
          await library.getByRole('button', {name:'Close'}).click()
          if (width === 390) {
            const approved = page.locator('#grounds-panorama img[src="/images/weave-company-file-folder.webp"]')
            assert.equal(await approved.count(), 1, 'The approved image must be served from Weave assets')
            const imageBounds = await approved.boundingBox()
            assert.ok(imageBounds && Math.abs(imageBounds.height-page.viewportSize().height)<=1, 'Artwork fills the phone height')
            const viewport=page.locator('#grounds-panorama')
            await viewport.evaluate(el=>{el.scrollLeft=el.scrollWidth})
            const rightBounds=await approved.boundingBox()
            assert.ok(rightBounds && Math.abs(rightBounds.x+rightBounds.width-width)<=1,'Rightmost entrances are reachable')
            await viewport.evaluate(el=>{el.scrollLeft=0})
            const leftBounds=await approved.boundingBox()
            assert.ok(leftBounds && Math.abs(leftBounds.x)<=1,'Leftmost entrances are reachable')
            await viewport.evaluate(el=>{el.scrollLeft=(el.scrollWidth-el.clientWidth)/2})
            await page.mouse.click(width / 2, imageBounds.y + imageBounds.height * .88)
            await page.waitForFunction(() => document.querySelector('#grounds-panorama')?.getAttribute('data-exploring') === 'true')
            await page.locator('#grounds-panorama').focus()
            await page.keyboard.press('Escape')
            await page.waitForFunction(() => document.querySelector('#grounds-panorama')?.getAttribute('data-exploring') === 'false')
            await page.locator('#grounds-panorama a[aria-label="File Folder previews"]').click()
            await page.waitForURL('**/file-folder-preview', { timeout: 15000 })
          }

        }
        if (route === '/company-overview') {
          // A scroll to the final station must never reveal dark/black surfaces
          // under the otherwise porcelain public homepage.
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
          const lightSurfaces = await page.evaluate(() => {
            const selectors = [
              '.weave-home-nav',
              '.weave-home-footer',
              '[data-weave-reach-delivery] select',
              '[data-weave-reach-delivery] input:not([type="checkbox"])',
              '[data-weave-reach-delivery] textarea',
              '[data-reach-request-tracker] input',
            ]
            return selectors.map(selector => {
              const element = document.querySelector(selector)
              if (!element) throw Error('Homepage surface missing: ' + selector)
              const style = getComputedStyle(element)
              const channels = style.backgroundColor.match(/[\d.]+/g)?.slice(0, 3).map(Number) || []
              return { selector, channels, background: style.backgroundColor }
            })
          })
          for (const surface of lightSurfaces) {
            assert.equal(surface.channels.length, 3, 'Resolved surface colour: ' + surface.selector)
            assert.ok(luminance(surface.channels) > .75,
              surface.selector + ' must remain a light premium surface while scrolling; got ' + surface.background)
          }
          // The whole scroll must be readable without relying on tiny words
          // embedded in the Plus poster, including on narrow phones.
          const readability = await page.evaluate(() => {
            const samples = [
              ['Company introduction','[data-home-system-switch-explanation]'],
              ['Department purpose','.weave-home-department .weave-home-role-purpose'],
              ['Plus File Folder','[data-home-plus-readable-explanation] > p'],
              ['Business systems','[data-home-what-weave-builds] .weave-home-work-copy > p.mt-4'],
              ['Client access','[data-home-client-access] > p.mt-4'],
              ['Reach service','[data-weave-reach-delivery] > div > p.mt-3'],
              ['Reach tracking','[data-reach-request-tracker] > p.mt-2'],
              ['Agent service','[data-reach-agent-application] > div > p.mt-3'],
              ['Department entrances','[data-home-staff-entry] > p.mt-3'],
              ['Family Food','[data-home-farm-to-family] > p.mt-3'],
              ['AI participation','[data-ai-participation] p'],
            ]
            return samples.map(([name,selector]) => {
              const node = document.querySelector(selector)
              if (!node) throw Error('Missing Plus homepage reading passage: ' + name)
              const style = getComputedStyle(node)
              return {
                name, colour: style.color, fontSize: Number.parseFloat(style.fontSize),
                visibility: style.visibility, display: style.display,
              }
            })
          })
          for (const passage of readability) {
            const ink = passage.colour.match(/[\d.]+/g)?.slice(0,3).map(Number) || []
            assert.equal(ink.length,3,passage.name+' has a resolved ink colour')
            assert.ok(contrast(ink,[247,249,247]) >= 4.5,
              passage.name+' must use deep ink against the light Plus ground: '+passage.colour)
            assert.ok(passage.fontSize >= 14,
              passage.name+' must remain readable on phones: '+passage.fontSize+'px')
            assert.notEqual(passage.display,'none',passage.name+' is displayed')
            assert.notEqual(passage.visibility,'hidden',passage.name+' is visible')
          }
          const homeMaterials = await page.evaluate(() => ({
            main: getComputedStyle(document.querySelector('[data-public-weave-world]')).backgroundImage,
            countryFormation: document.documentElement.dataset.weaveLoopTheme === 'one-nigerian',
            sectionBorder: getComputedStyle(document.querySelector('[data-home-what-weave-builds]')).borderTopWidth,
            section: getComputedStyle(document.querySelector('[data-home-what-weave-builds]')).backgroundImage,
            poster: document.querySelector('[data-plus-file-folder-official-image]')
              ? getComputedStyle(document.querySelector('[data-plus-file-folder-official-image]')).filter
              : null,
          }))
          assert.match(homeMaterials.main,/linear-gradient/, 'Plus has its own grounded world paint')
          if (homeMaterials.countryFormation) {
            assert.ok(parseFloat(homeMaterials.sectionBorder) >= 1, 'Country Formation separates open stations with a border')
          } else {
            assert.match(homeMaterials.section,/linear-gradient/, 'Plus work stations have a reading surface')
          }
          if(homeMaterials.poster)assert.equal(homeMaterials.poster,'none','Official Plus poster is never recoloured')
        }
        if (route === '/file-folder-preview') {
          assert.equal(state.panels.length, 1, 'Only the selected tier is expanded')
          const materialLayers=await page.evaluate(()=>({
            ground:getComputedStyle(document.querySelector('[data-file-folder-tier-preview]')).backgroundImage,
            reading:getComputedStyle(document.querySelector('[data-file-folder-inspection-copy]')).backgroundImage,
            switcher:getComputedStyle(document.querySelector('#inspect [aria-pressed="true"]')).backgroundImage,
          }))
          assert.match(materialLayers.ground,/limestone\.webp/)
          assert.match(materialLayers.reading,/porcelain\.webp/)
          assert.match(materialLayers.switcher,/champagne-brass\.webp/)
          if(width===390){
            // Use an isolated mobile context with intentionally unsupported WebGL.
            // This tests the real fallback rendering, not the GPU scene.
            const fallbackContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
            try{
              await fallbackContext.addInitScript(()=>{
                const original=HTMLCanvasElement.prototype.getContext
                HTMLCanvasElement.prototype.getContext=function(kind,...args){
                  return /^webgl|^experimental-webgl/.test(kind)?null:original.call(this,kind,...args)
                }
              })
              await fallbackContext.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({
                success:true,active:false,sessionValid:true,items:[],
                runtime:{config:{loading:{bootMinMs:2000,transitMinMs:2000,autoAdvanceMs:1500}}},
              })}))
              const fallbackPage=await fallbackContext.newPage()
              await fallbackPage.goto(origin+'/file-folder-preview',{waitUntil:'networkidle'})
              await fallbackPage.locator('[data-environment-content-state="ready"]').waitFor({state:'visible',timeout:10000})
              await fallbackPage.getByRole('button',{name:'Explore mechanized 3D'}).click()
              const fallback=fallbackPage.locator('[data-file-folder-preview-fallback]')
              await fallback.getByRole('status').filter({hasText:'cannot render the 3D model'}).waitFor({state:'visible',timeout:15000})
              await fallbackPage.waitForFunction(()=>document.querySelector('[data-file-folder-preview-fallback] img')?.naturalWidth>0)
              assert.match(await fallback.locator('img').getAttribute('src'),/standard\.webp/)
              assert.equal(await fallbackPage.locator('[data-file-folder-model-controls]').count(),0)
              await fallbackPage.screenshot({path:path.join(output,'file-folder-no-webgl-390.png')})
            }finally{await fallbackContext.close()}
          }

          await page.getByRole('button', { name: 'Pro', exact: true }).click()
          assert.equal(await page.getByRole('link', { name: 'Ask about a Pro offer' }).getAttribute('href'), '/support')
          await page.getByRole('button', { name: 'Standard', exact: true }).click()
          for (const [action, id] of [['Buy & sell','trade'], ['Offer a service','serve'], ['Create & build','create'], ['Make','make']]) {
            await page.getByRole('button', { name: action, exact: true }).click()
            assert.equal(await page.locator('#opportunity-example').getAttribute('data-preview-opportunity'), id)
          }
          await page.getByRole('button', { name: 'Try sample numbers' }).click()
          await page.getByLabel('Your File Folder budget (USD)').fill('50')
          await page.getByText('$15.00', { exact: true }).waitFor()
          await page.getByLabel('Month 1 paid orders').fill('33')
          await page.getByText('Those orders exceed your capacity', { exact: false }).waitFor()
          await page.getByRole('button', { name: 'Buy and resell' }).click()
          assert.equal(await page.getByLabel('Landed cost per item (USD)').inputValue(), '')
          for (const [action, id] of [['Buy & sell','trade'], ['Offer a service','serve'], ['Create & build','create'], ['Make','make']]) {
            await page.getByRole('button', { name: action, exact: true }).click()
            assert.equal(await page.locator('#opportunity-example').getAttribute('data-preview-opportunity'), id)
          }
          await page.getByRole('button', { name: 'Try sample numbers' }).click()
          await page.getByLabel('Your File Folder budget (USD)').fill('50')
          await page.getByText('$6.00', { exact: true }).waitFor()
          await page.getByRole('button', { name: 'Provide a service' }).click()
          assert.equal(await page.getByLabel('Direct cost per job (USD)').inputValue(), '')
          for (const [action, id] of [['Buy & sell','trade'], ['Offer a service','serve'], ['Create & build','create'], ['Make','make']]) {
            await page.getByRole('button', { name: action, exact: true }).click()
            assert.equal(await page.locator('#opportunity-example').getAttribute('data-preview-opportunity'), id)
          }
          await page.getByRole('button', { name: 'Try sample numbers' }).click()
          await page.getByLabel('Your File Folder budget (USD)').fill('50')
          await page.getByText('$70.00', { exact: true }).waitFor()
          assert.equal(await page.getByRole('link', { name: 'Continue to Standard checkout' }).getAttribute('href'), '/file-folder?tier=standard')
        }
        for (const panel of state.panels) {
          assert.ok(contrast(panel.ink, panel.background) >= 4.5, `${panel.tier} body contrast`)
          assert.ok(contrast(panel.headingInk, panel.background) >= 4.5, `${panel.tier} heading contrast`)
        }
        results.push({ route, width, ...state })
        page.off('pageerror', onError)
      }
      await context.close()
    }
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2))
    console.log('PASS: 24 rendered views, new Company Grounds, preserved services, bundled fonts and contrast')
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
