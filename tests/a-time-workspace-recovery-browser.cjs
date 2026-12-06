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
