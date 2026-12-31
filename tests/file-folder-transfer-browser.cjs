// node tests/file-folder-transfer-browser.cjs (Playwright, Chromium and esbuild).
// Mount actual checkout components in isolation. All endpoint responses are synthetic.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const {build} = require('esbuild')
const wallet = 'T'+'A'.repeat(33)
const catalog = {success:true, fundingAsset:'TRX', depositMethods:['TRX','USDT'], companyTrxWallet:wallet,
  standard:{minimumTrx:180,maximumTrx:3000}, premium:{requiredTrx:35800},
  pro:{negotiatedMinimumTrx:3000,maximumExclusiveTrx:35800},plus:{checkoutEnabled:false,quoteRequired:true}}
async function bundle() {
  const result = await build({bundle:true,write:false,outfile:'fixture.js',external:['/weave/*'],jsx:'automatic',define:{'process.env':'{}'},
    stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
      import {createRoot} from 'react-dom/client'
      import Public from './app/file-folder/page'
      import Bridge from './components/bridge/file-folder-purchase'
      import Preview from './app/file-folder-preview/page'
      createRoot(document.querySelector('main')).render(location.pathname==='/bridge-test' ? <Bridge/> :
        location.pathname==='/file-folder-preview' ? <Preview/> : <Public/>)`},
    plugins:[{name:'isolated-shell',setup(b){
      b.onResolve({filter:/^(next\/(link|navigation|dynamic)|@\/components\/(weave-logo|public\/.*|usd-value))$/},args=>({path:args.path,namespace:'shell'}))
      b.onLoad({filter:/.*/,namespace:'shell'},args=>({resolveDir:process.cwd(),loader:'tsx',contents:`
        export const WeaveLogo=()=>null, FileFolderBusinessPlanner=()=>null, UsdValue=()=>null, useRouter=()=>({})
        export default ${args.path==='next/link'?'(props)=><a {...props}/>':args.path==='next/dynamic'?'()=>()=>null':'()=>null'}`}))
    }}]})
  const outputs = new Map(result.outputFiles.map(file=>[require('node:path').basename(file.path),file.contents]))
  assert.ok(outputs.has('fixture.js'))
  assert.ok(outputs.has('fixture.css'))
  return outputs
}
async function run() {
  const outputs = await bundle()
  const server = require('node:http').createServer((req,res)=>{
    if(req.url==='/fixture.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(outputs.get('fixture.js'))
    if(req.url==='/fixture.css')return res.writeHead(200,{'Content-Type':'text/css'}).end(outputs.get('fixture.css'))
    if(req.url.startsWith('/api/'))return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<link rel="stylesheet" href="/fixture.css"><main></main><script src="/fixture.js"></script>')
  })
  server.listen(0,'127.0.0.1')
  await require('node:events').once(server,'listening')
  const origin = 'http://127.0.0.1:'+server.address().port
  let browser
  try {
    browser=await chromium.launch({executablePath:process.env.WEAVE_BROWSER_EXECUTABLE})
    for(const pub of [true,false]){
      const page=await browser.newPage({viewport:{width:360,height:760},serviceWorkers:'block'})
      page.setDefaultTimeout(6000)
      page.on('pageerror',e=>console.error(e.message))
      const posted=[]
      let response=catalog
      await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
      await page.route('**/*',r=>{
        const u=new URL(r.request().url())
        if(u.origin!==origin)return r.abort()
        if(u.pathname==='/api/bridge/file-folder')return r.fulfill({json:response})
        if(u.pathname.endsWith('/purchase') && r.request().method()==='POST'){
          const body=r.request().postDataJSON()
          posted.push(body)
          return r.fulfill({json:{success:true,message:'Synthetic pending verification',accessToken:'Q'.repeat(43),
            purchase:{id:'11111111-1111-4111-8111-111111111111',status:'pending_admin_confirmation'}}})
        }
        return r.continue()
      })
      await page.goto(origin+(pub?'/file-folder':'/bridge-test'))
      const address=page.getByText(wallet,{exact:true})
      const copy=page.getByRole('button',{name:/^Cop(y|ied)$/})
      const submit=page.getByRole('button',{name:pub?'Submit File Folder purchase':'Submit TRX purchase'})
      const amount=page.locator('input[type=number]').first()
      const proof=page.getByPlaceholder(/TxID or TRONSCAN link/)
      await address.waitFor()
      for(const value of (pub?['','179.999999','3000.000001','180.0000001']:['','2999.999999','35800','6500.0000001'])){
        await amount.fill(value)
        assert.equal(await address.count(),0)
        assert.equal(await page.getByText(/Send exactly/).count(),0)
        if(pub)assert.ok(await copy.isDisabled())
        await proof.fill('a'.repeat(64))
        assert.ok(await submit.isDisabled())
        await proof.fill('')
      }
      for(const value of (pub?['180','3000','180.000001']:['3000','35799.999999','6500.000001'])){
        await amount.fill(value)
        await address.waitFor()
        if(pub)assert.ok(await copy.isEnabled())
      }
      assert.match(await page.locator('body').innerText(),/\.000001 TRX/)
      if(pub){await copy.click();assert.equal(await page.evaluate(()=>window.copied),wallet)}
      for(const bad of [{companyTrxWallet:'invalid'},{depositWallet:'different'},{fundingAsset:'OTHER'},{depositMethods:[]}]){
        response={...catalog,...bad}
        await page.reload()
        await proof.waitFor()
        await proof.fill('a'.repeat(64))
        assert.ok(await submit.isDisabled())
        await proof.fill('')
        assert.equal(await address.count(),0)
        if(pub)assert.ok(await copy.isDisabled())
      }
      response=catalog
      if(pub){
        await page.goto(origin+'/file-folder?tier=plus')
        await page.getByText(/No verified receiving address/).first().waitFor()
        assert.equal(await address.count(),0)
        assert.ok(await copy.isDisabled())
        await page.goto(origin+'/file-folder?tier=premium')
        await address.waitFor()
        assert.match(await page.locator('body').innerText(),/35,800 TRX/)
        await page.goto(origin+'/file-folder')
      }
      await page.reload()
      await address.waitFor()
      await page.getByPlaceholder('Your name').fill('Synthetic buyer')
      await page.getByPlaceholder(pub?'International phone number':'Phone number').fill('00000000000')
      await proof.fill('invalid')
      assert.ok(await submit.isDisabled())
      assert.equal(posted.length,0)
      await proof.fill('a'.repeat(64))
      await submit.click()
      await page.getByText('Synthetic pending verification').waitFor()
      assert.equal(posted.length,1)
      assert.equal(posted[0].paymentReference,'a'.repeat(64))
      assert.equal(await address.count(),0)
      if(pub){
        // A customer who paid using previously displayed instructions can
        // still submit manual evidence without opening a disabled checkout.
        await page.evaluate(()=>localStorage.clear())
        await page.goto(origin+'/file-folder?tier=plus')
        const existing=page.getByLabel(/I already paid using the original Weave/)
        await existing.waitFor()
        assert.equal(await address.count(),0)
        assert.ok(await copy.isDisabled())
        await page.getByPlaceholder('Your name').fill('Synthetic prior buyer')
        await page.getByPlaceholder('International phone number').fill('00000000000')
        await proof.fill('b'.repeat(64))
        assert.ok(await submit.isDisabled())
        await existing.check()
        await submit.click()
        await page.getByText('Synthetic pending verification').waitFor()
        assert.equal(posted.length,2)
        assert.equal(posted[1].amountTrx,59602)
        assert.equal(posted[1].fileFolderTier,'plus')
        assert.equal(await address.count(),0)
        await page.evaluate(()=>localStorage.clear())
        await page.goto(origin+'/file-folder?bridgeCode=invalid')
        await page.getByText(/This referral is invalid/).waitFor()
        await proof.fill('c'.repeat(64))
        assert.equal(await existing.count(),0)
        assert.ok(await submit.isDisabled())
      }
      console.log('PASS',pub?'public':'bridge')
      await page.close()
    }
    await browser.close()
    for(const file of (process.env.WEAVE_TRANSFER_CHAIN_TESTS==='1'?['manual-submit','usdt']:[])){
      const path='tests/file-folder-'+file+'-browser.cjs'
      if(!require('node:fs').existsSync(path))continue
      const child=require('node:child_process').spawn(process.execPath,[path],{stdio:'inherit',timeout:90000,
        env:{...process.env,WEAVE_PRESENTATION_ORIGIN:origin}})
      assert.equal((await require('node:events').once(child,'exit'))[0],0)
    }
  } finally { await browser?.close();server.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1})
