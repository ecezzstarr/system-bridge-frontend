// Read-only fixtures: no production accounts, changes, payments or deployments.
const assert = require('node:assert/strict')
const { chromium, devices } = require('playwright')
const origin = process.env.WEAVE_PRESENTATION_ORIGIN || 'http://127.0.0.1:3100'

async function withAdmin(browser, routeHandler, work) {
  const context = await browser.newContext({...devices['Pixel 7'], reducedMotion:'reduce'})
  await context.addInitScript(()=>{
    localStorage.setItem('ssb_auth_token','presentation-fixture')
    localStorage.setItem('ssb_auth_user',JSON.stringify({
      id:'11111111-1111-4111-8111-111111111111',name:'Administrator fixture',role:'admin',
    }))
  })
  await context.route('**/api/**',route=>{
    const path=new URL(route.request().url())
    const target=routeHandler(route,path)
    if(target)return target
    if(path.pathname==='/api/eight/execute'){
      return route.fulfill({json:{success:true,stats:{totalUsers:0,platformVaultTrx:0,escrowPoolTrx:0}}})
    }
    if(path.pathname==='/api/admin/work-github-release'){
      return route.fulfill({json:{success:true}}) // Deliberately malformed GitHub report.
    }
    return route.fulfill({json:{success:true,active:false,sessionValid:true,items:[],users:[]}})
  })
  try {await work(await context.newPage())}
  finally {await context.close()}
}

async function main(){
  const browser=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE}:{})
  try{
    let usersReady=false, userCalls=0, releaseUsers
    const holdUsers=new Promise(resolve=>{releaseUsers=resolve})
    try{await withAdmin(browser,(route,url)=>{
      if(url.pathname!=='/api/admin/users')return
      userCalls++
      const complete=()=>route.fulfill({json:{success:true,total:1,users:[{
        id:'fixture',name:'Role-only fixture',email:'fixture@example.invalid',role:'agent',is_active:true,departmental_code:'STABILITY',
      }]}}).catch(()=>{})
      return usersReady?complete():holdUsers.then(complete)
    },async page=>{
      await page.goto(origin+'/admin/control-center',{waitUntil:'domcontentloaded'})
      await page.getByText('Loading registered accounts…').waitFor({timeout:8000})
      const retry=page.getByRole('button',{name:'Retry user directory'})
      await retry.waitFor({timeout:15000})
      assert.equal(userCalls,1)
      usersReady=true
      await retry.tap()
      await page.getByText('Role-only fixture').waitFor()
    })}finally{releaseUsers()}

    let releaseReady=false, calls=0, finishWorkshop
    const holdWorkshop=new Promise(resolve=>{finishWorkshop=resolve})
    try{await withAdmin(browser,(route,url)=>{
      if(url.pathname!=='/api/admin/release-workshop')return
      assert.equal(route.request().method(),'GET')
      calls++
      const complete=()=>route.fulfill({json:{success:true,workerOnline:false,healthyReleases:[],healthyReleaseCount:0,jobs:[]}}).catch(()=>{})
      return releaseReady?complete():holdWorkshop.then(complete)
    },async page=>{
      await page.goto(origin+'/admin/release-workshop',{waitUntil:'domcontentloaded'})
      await page.getByText('Reading the current release authority…').waitFor({timeout:8000})
      const retry=page.getByRole('button',{name:'Retry release status'})
      await retry.waitFor({timeout:15000})
      assert.equal(calls,1,'Slow release status must not overlap')
      releaseReady=true
      await retry.tap()
      await page.getByText('Active reported release').waitFor()
      await page.getByText(/GitHub returned an incomplete release report/).waitFor()
      assert.equal(await page.getByRole('button',{name:'Request verified deployment'}).isEnabled(),false)
    })}finally{finishWorkshop()}
    // The observed live SHA can be verified without claiming a missing handoff.
    const target='a'.repeat(40),previous='b'.repeat(40),jobId='22222222-2222-4222-8222-222222222222'
    let ledgerStatus='queued',reconcileCalls=0
    await withAdmin(browser,(route,url)=>{
      if(url.pathname!=='/api/admin/release-workshop')return
      if(route.request().method()==='POST'){
        const body=route.request().postDataJSON();reconcileCalls++
        assert.deepEqual(body,{action:'reconcile_windows_live',confirmation:'RECONCILE LIVE',targetSha:target,jobId})
        if(reconcileCalls===1)return route.fulfill({status:400,json:{error:'Exact public readiness not verified'}})
        ledgerStatus='healthy';return route.fulfill({json:{success:true,job:{id:jobId,status:ledgerStatus,resolved_sha:target}}})
      }
      return route.fulfill({json:{success:true,executionMode:'windows_manual',windowsLedger:true,activeRelease:target,
        healthyReleases:[],healthyReleaseCount:0,hostProvider:'Weave-owned Windows laptop',jobs:[{id:jobId,status:ledgerStatus,target_sha:target,previous_sha:previous,details:{artifactName:'weave-windows-candidate-'+target}}]}})
    },async page=>{
      await page.goto(origin+'/admin/release-workshop',{waitUntil:'domcontentloaded'})
      const record=page.getByRole('button',{name:'Record verified live release'})
      await record.waitFor()
      assert.equal(await page.getByRole('button',{name:'Confirm laptop is ready'}).count(),0)
      await page.getByText('Technical details and recovery').click()
      assert.equal(await page.getByRole('button',{name:'Cancel approval'}).count(),0)
      page.once('dialog',dialog=>dialog.dismiss())
      await record.tap();assert.equal(reconcileCalls,0)
      page.once('dialog',dialog=>dialog.accept())
      await record.tap();await page.getByText('Exact public readiness not verified',{exact:true}).first().waitFor()
      page.once('dialog',dialog=>dialog.accept())
      await record.tap();await record.waitFor({state:'detached'})
      await page.getByText('Windows release history',{exact:true}).click()
      await page.getByText('Verified healthy',{exact:true}).waitFor()
      assert.equal(reconcileCalls,2)
    })
    await withAdmin(browser,(route,url)=>{
      if(url.pathname!=='/api/admin/release-workshop')return
      assert.equal(route.request().method(),'GET')
      return route.fulfill({json:{success:true,executionMode:'windows_manual',windowsLedger:true,activeRelease:'c'.repeat(40),
        healthyReleases:[],healthyReleaseCount:0,hostProvider:'Weave-owned Windows laptop',jobs:[{id:jobId,status:'queued',target_sha:target,previous_sha:previous}]}})
    },async page=>{
      await page.goto(origin+'/admin/release-workshop',{waitUntil:'domcontentloaded'})
      await page.getByText('Release mismatch — operator review required',{exact:true}).waitFor()
      assert.equal(await page.getByRole('button',{name:'Record verified live release'}).count(),0)
      assert.equal(await page.getByRole('button',{name:'Confirm laptop is ready'}).count(),0)
    })
    let regionalReady=false
    await withAdmin(browser,(route,url)=>{
      if(url.pathname!=='/api/admin/regional-operations')return
      if(!regionalReady)return route.fulfill({status:503,json:{error:'No verified regional report'}})
      return route.fulfill({json:{
        managers:[],team:[],foodAssignments:[],supportAvailable:true,candidates:{
          agents:[],bridgers:[],distributionManagers:[],foodDistributionManagers:[],
        },generatedAt:'2026-12-06T12:00:00Z',
      }})
    },async page=>{
      await page.goto(origin+'/admin/regional-operations',{waitUntil:'domcontentloaded'})
      const retry=page.getByRole('button',{name:'Retry regional records'})
      await retry.waitFor()
      regionalReady=true
      await retry.tap()
      await page.getByRole('heading',{name:'Regional Workforce Control'}).waitFor()
    })
    console.log('PASS: A Time directory, Release Workshop, and Regional Workforce recover on mobile without changing access gates')
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
