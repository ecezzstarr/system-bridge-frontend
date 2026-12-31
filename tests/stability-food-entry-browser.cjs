// Run against a local production build. All API traffic is intercepted.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const cakes = require('../lib/cake-catalog.ts')
const origin = process.env.WEAVE_PRESENTATION_ORIGIN || 'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const out = process.env.FOOD_EVIDENCE
async function run(browser,width,role='agent',legion=false){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'})
  await context.addInitScript(role=>{
    localStorage.setItem('ssb_auth_token','presentation-fixture')
    localStorage.setItem('ssb_auth_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111111',name:'Stability fixture',role}))
  },role)
  let failure=0
  const writes=[], reads=[]
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname
    if(url.origin!==origin)return route.abort()
    if(!path.startsWith('/api/'))return route.continue()
    if(request.method()!=='GET'){
      writes.push(path)
      return route.fulfill({status:403,json:{success:false}})
    }
    const food=/^\/api\/(agent\/(cakes|distribution)|(agility|electrolyte|ember)\/stock)$/.test(path)
    if(food)reads.push(path)
    if(food&&failure)return route.fulfill({status:failure,json:{error:'Fixture read failed '+failure}})
    return route.fulfill({json:{success:true,active:false,employment:{active:legion},items:[],orders:[],stock:[],placements:[],outlets:[],summary:{outlet_count:0},
      ...(path==='/api/agent/cakes'?{cakeTypes:cakes.WEAVE_CAKE_TYPES,sizes:cakes.WEAVE_CAKE_SIZES,flavors:cakes.WEAVE_CAKE_FLAVORS}:{})}})
  })
  const page=await context.newPage()
  page.setDefaultTimeout(9000)
  const go=path=>page.goto(origin+path,{waitUntil:'domcontentloaded'})
  const shot=async name=>{
    if(out)await page.screenshot({path:out+'/'+width+'-'+name+'.png'})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' horizontal overflow')
  }
  try{
    if(legion){
      await go('/agent/dashboard')
      await page.waitForURL('**/weave/lifestyles/legion')
      assert.equal(await page.locator('a[href="/agent/work#food"]').count(),0)
      assert.deepEqual(reads,[])
    }else if(role!=='agent'){
      await go('/electrolyte')
      await page.getByText('Agent account required.',{exact:true}).waitFor()
      assert.deepEqual(reads,[])
    }else{
      const food=page.locator('a[href="/agent/work#food"]').first()
      const menu=page.locator('nav#food')
      for(const [href,api] of [['/electrolyte','electrolyte/stock'],['/ember','ember/stock'],['/agility','agility/stock'],['/agent/cakes','agent/cakes'],['/agent/distribution','agent/distribution']]){
        await go('/agent/dashboard')
        await food.waitFor()
        if(href==='/electrolyte'){
          await shot('dashboard')
          await page.getByRole('button',{name:'Other workshop tools'}).click()
          const shortcuts=page.getByRole('navigation',{name:'Direct food access'})
          await shortcuts.waitFor()
          for(const route of ['/agility','/electrolyte','/ember','/agent/cakes','/agent/distribution'])
            assert(await shortcuts.locator('a[href="'+route+'"]').isVisible())
          await page.getByRole('button',{name:'Hide workshop tools'}).click()
        }
        await food.click()
        await menu.waitFor()
        if(href==='/electrolyte')await shot('food')
        reads.length=0
        await menu.locator('a[href="'+href+'"]').click()
        const field=href==='/agent/cakes'?page.getByPlaceholder('Your name / customer name'):href==='/agent/distribution'?page.getByText('No outlet added yet.',{exact:true}):page.getByPlaceholder('Receiving location / address')
        await field.first().waitFor()
        assert(reads.includes('/api/'+api),api)
        const muted=page.locator('[data-weave-world-interior] .max-w-7xl :is(.text-slate-500,.text-slate-600)')
        const colors=await muted.evaluateAll(nodes=>[...new Set(nodes.filter(el=>el.getClientRects().length).map(el=>getComputedStyle(el).color))])
        assert(colors.length,href+' should expose readable status labels')
        assert.deepEqual(colors,['rgb(48, 73, 90)'],href+' muted labels on light panels')
        if(api.endsWith('/stock')){
          const order=page.getByRole('button',{name:/ORDER FROM WEAVE|ORDER \/ RESTOCK/}).first()
          await order.waitFor()
          assert(await order.isEnabled())
          assert(await order.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'clipped order button')
          await order.scrollIntoViewIfNeeded()
          await shot(href.split('/').pop()+'-order')
        }
        if(href==='/agent/distribution')await page.getByText(/No paid and received stock is available yet/).waitFor()
        await field.first().scrollIntoViewIfNeeded()
        await shot(href.split('/').pop())
        if(href!=='/agent/distribution')await field.first().fill('Local test only')
      }
      if(width===390)for(const [path,status] of [['/electrolyte',403],['/agent/cakes',500]]){
        failure=status
        await go(path)
        await page.getByText('Fixture read failed '+status).waitFor()
        assert.equal(await page.locator('main input').count(),0)
        await shot('error-'+status)
        failure=0
        await page.getByRole('button',{name:/Retry (order history|Daisy orders)/}).click()
        await page.locator('main input').first().waitFor()
      }
    }
    assert.deepEqual(writes.filter(p=>/food|agility|electrolyte|ember|cakes|distribution/.test(p)),[])
    console.log('PASS',width,role,legion?'active Legion':'regular','blocked non-GETs',Array.from(new Set(writes)))
  }catch(e){
    console.error(page.url(),(await page.locator('body').innerText()).slice(0,450))
    if(out)await page.screenshot({path:out+'/debug.png'})
    throw e
  }finally{await context.close()}
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.WEAVE_BROWSER_EXECUTABLE})
 try{for(const width of [320,390,1280])await run(browser,width)
 for(const role of ['bridger','admin','client'])await run(browser,390,role)
 await run(browser,390,'agent',true)}finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
