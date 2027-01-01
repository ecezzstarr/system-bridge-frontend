// Render the production public directory and Customer Door components with
// synthetic public-only records. No payment, order, private account or live request.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react')
const {renderToStaticMarkup}=require('react-dom/server'),{chromium}=require('playwright')
const origin=process.env.WEAVE_PRESENTATION_ORIGIN||'http://127.0.0.1:3100'
assert.equal(new URL(origin).hostname,'127.0.0.1')
const fixturePath='/__public_file_folder_fixture'
const link=({href,children,prefetch,...props})=>React.createElement('a',{href,...props},children)
const load=(file,deps={})=>{const m={exports:{}};const compiled=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,jsx:4,esModuleInterop:true}}).outputText;new Function('module','exports','require',compiled)(m,m.exports,n=>Object.hasOwn(deps,n)?deps[n]:n.endsWith('.css')?{}:n==='next/link'?link:require(n));return m.exports}
const config={platformName:'Fixture Riverside',logoUrl:'',marketSection:'Services',tagline:'Independent studio services',featuredMessage:'Choose a service and tell us when you prefer to visit.',sign:'Studio',preset:'radiant_arcade',story:null}
const catalog=[{public_slug:'fixture-riverside',name:'Fixture Riverside',description:'Photo and creative studio services.',environment_config:config,offer_count:2,has_storefront:false,has_market_hall:false,has_products:false,has_services:true}]
const websites=[{slug:'fixture-lumen',name:'Fixture Lumen',headline:'Handcrafted ceramics for daily living',theme:'commerce',membersEnabled:false,hasHeroImage:true},{slug:'fixture-inner',name:'Fixture Inner Circle',headline:'Independent learning platform',theme:'platform',membersEnabled:true}]
const sql=async(strings)=>strings.join('').includes('GROUP BY s.public_slug')?[]:catalog
const helper=load('lib/public-file-folder-directory.ts')
const market=load('app/market/page.tsx',{'@/lib/client-business-store':{getBusinessDb:()=>sql,ensureClientBusinessStoreSchema:async()=>{},normalizeStoreEnvironmentConfig:c=>c},'@/lib/file-folder-website-store':{listPublishedWebsiteDirectory:async()=>websites},'@/lib/public-file-folder-directory':helper}).default
const art=load('lib/customer-door-art-direction.ts')
const story=load('lib/customer-door-story.ts',{'@/lib/customer-door-art-direction':art})
const coin=load('lib/flame-coin.ts')
const service=load('components/public/client-market-environment.tsx',{'./customer-door-story':{CustomerDoorStory:()=>null},'@/lib/customer-door-story':story,'@/lib/flame-coin':coin}).ClientMarketEnvironment
const offers=[{id:'11111111-1111-4111-8111-111111111111',name:'Product photography',description:'Studio product session.',price:30,currency:'System Switch',offer_type:'service'},{id:'22222222-2222-4222-8222-222222222222',name:'Portrait session',description:'Private portrait service.',price:45,currency:'USD',offer_type:'service'}]
function routeCss(route){
 const context={globalThis:{}}
 vm.runInNewContext(fs.readFileSync('.next/server/app/'+route+'/page_client-reference-manifest.js','utf8'),context)
 const manifest=Object.values(context.globalThis.__RSC_MANIFEST)[0]
 const cssPaths=[...new Set(Object.values(manifest.entryCSSFiles).flat().filter(f=>!f.inlined&&f.path.endsWith('.css')).map(f=>f.path))]
 assert.ok(cssPaths.length>0)
 return cssPaths.map(n=>'<link rel="stylesheet" href="/_next/'+n+'">').join('')
}
const html=(markup,route)=>'<!doctype html><html lang="en" class="overflow-x-hidden" data-weave-theme="dark-blue" data-weave-shell-theme="plus-white-gold"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+routeCss(route)+'</head><body class="bg-background text-foreground overflow-x-hidden antialiased"><p style="margin:0;padding:6px;text-align:center;background:#123c44;color:white;font:12px system-ui">Synthetic browser fixture · no live business or booking</p>'+markup+'</body></html>'
;(async()=>{
 const directory=renderToStaticMarkup(await market({searchParams:Promise.resolve({})}))
 const filtered=renderToStaticMarkup(await market({searchParams:Promise.resolve({category:'services'})}))
 assert.match(filtered,/Fixture Riverside/);assert.doesNotMatch(filtered,/Fixture Lumen|Fixture Inner Circle/)
 const booking=renderToStaticMarkup(React.createElement(service,{slug:'fixture-riverside',store:{name:'Fixture Riverside',description:'Independent photo and creative studio.'},offers,connectedSystems:[],payments:{enabled:false},config,level:'door'}))
 for(const width of (process.env.WEAVE_PUBLIC_WIDTHS||"320,360,393").split(",").map(Number)){
  const b=await chromium.launch(process.env.WEAVE_BROWSER_EXECUTABLE?{executablePath:process.env.WEAVE_BROWSER_EXECUTABLE,args:process.env.WEAVE_BROWSER_EXTRA_ARGS==='serverless'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']:[]}: {})
  try{
   const context=await b.newContext({viewport:{width,height:800},reducedMotion:'reduce',serviceWorkers:'block',isMobile:true,hasTouch:true})
   await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname===fixturePath)return r.fulfill({contentType:'text/html',body:html(u.searchParams.has('service')?booking:u.searchParams.has('filtered')?filtered:directory,u.searchParams.has('service')?'market/[slug]':'market')});if(u.pathname==='/web/fixture-lumen/image')return r.fulfill({contentType:'image/webp',body:fs.readFileSync('public/weave/file-folder/assets/website-hosting-instrument.webp')});if(u.pathname.startsWith('/api/'))return r.abort();return r.continue()})
   const page=await context.newPage()
   await page.goto(origin+fixturePath);await page.getByRole('heading',{name:'Discover Client enterprises'}).waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   assert.equal(await page.getByRole('link',{name:/Fixture Lumen/}).count(),1)
   assert.equal(await page.locator('img.public-directory-site-photo').count(),1)
   if(process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR){fs.mkdirSync(process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR+'/public-directory-'+width+'.png'});await page.locator('#hosted-sites').screenshot({path:process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR+'/public-listings-'+width+'.png'})}
   await page.goto(origin+fixturePath+'?filtered=1')
   assert.equal(await page.getByRole('link',{name:'Services',exact:true}).getAttribute('aria-current'),'page')
   assert.equal(await page.getByText('Fixture Lumen',{exact:true}).count(),0)
   await page.goto(origin+fixturePath+'?service=1')
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   assert.match(await page.locator('body').innerText(),/30\s+TRX/)
   assert.match(await page.locator('body').innerText(),/45\s+USD/)
   assert.doesNotMatch(await page.locator('body').innerText(),/30\s+System Switch/)
   if(process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR){await page.screenshot({path:process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR+'/service-entrance-'+width+'.png'})}
   const first=page.locator('[data-public-service-booking=true]').first()
   await first.getByLabel('Preferred service date').fill('2027-01-15')
   await first.getByLabel('Preferred service time').fill('14:00')
   await first.getByLabel('Service time zone').fill('WAT')
   assert.equal(await first.getAttribute('action'),'/api/public/store/fixture-riverside/orders')
   assert.match(await first.innerText(),/not a reserved time/)
   assert.equal(await first.getByRole('button',{name:'Request service'}).count(),1)
   if(process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR){await first.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.WEAVE_PUBLIC_PHONE_SCREENSHOT_DIR+'/service-request-'+width+'.png'})}
   console.log(width+'px public directory, category, service request date/time and viewport passed')
   await context.close()
  }finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
