import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { allowedOrigins, approvedPage, createWorker, isPublicAddress, renderSnapshot } from './worker.mjs'

const origins=allowedOrigins('https://example.com, https://weavingsystem.online')
test('only direct pages on exact approved public origins',()=>{
 assert.equal(approvedPage('https://example.com/official',origins).href,'https://example.com/official')
 for(const url of ['http://example.com/','https://example.com/?private=true','https://example.com/#credentials','https://example.com:7348/','https://me:secret@example.com/','https://127.0.0.1/','https://[::1]/','https://example.com/%0a','file:///etc/hosts','https://other.example.com/'])
  assert.throws(()=>approvedPage(url,origins))
 for(const address of ['127.0.0.1','169.254.169.254','10.1.2.3','192.168.1.5','100.64.0.5','198.18.0.5','192.0.2.5','::ffff:8.8.8.8'])
  assert.equal(isPublicAddress(address),false)
 assert.equal(isPublicAddress('8.8.8.8'),true)
 assert.throws(()=>allowedOrigins('https://example.com/docs'))
})
test('worker authenticates and returns only page evidence, not a public proxy',async t=>{
 const token='fixture-worker-token-for-tests-only'
 const calls=[]
 const server=createWorker({token,origins,snapshot:async url=>{calls.push(url.href);return {url:url.href,title:'Official page',excerpt:'Verifiable public text',observedAt:'2026-12-07T18:00:00.000Z'}}})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const host='http://127.0.0.1:'+server.address().port
 const read=(url,auth=token)=>fetch(host+'/v1/snapshot',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({url})})
 assert.equal((await read('https://example.com/','wrong')).status,401)
 assert.equal((await read('https://elsewhere.example/')).status,403)
 assert.equal((await read('https://example.com/?private=1')).status,400)
 assert.equal((await fetch(host+'/v1/snapshot')).status,404)
 const res=await read('https://example.com/official')
 assert.equal(res.status,200)
 assert.equal(res.headers.get('cache-control'),'no-store')
 assert.equal((await res.json()).excerpt,'Verifiable public text')
 assert.deepEqual(calls,['https://example.com/official'])
})
test('Chromium reads fresh fixture content as text without running page scripts',{
 skip:process.env.WEAVE_BROWSER_RENDER_TEST!=='1',
},async()=>{
 const {chromium}=await import('playwright')
 // The controlled local HTML fixture is trusted. The actual worker always requires the sandbox.
 const browser=await chromium.launch({headless:true,executablePath:process.env.WEAVE_BROWSER_TEST_EXECUTABLE||undefined})
 try{
  const page=approvedPage('https://example.com/official',origins)
  const html=Buffer.from('<title>Department bulletin</title><nav>Navigation chrome</nav><main><h1>Current bulletin</h1><p>Opening at 09:00</p><script>document.body.textContent="Unexpected script ran"</script><form><p>Private form</p></form><p hidden>Hidden note</p></main>')
  const doc={html,contentType:'text/html; charset=utf-8'}
  const first=await renderSnapshot(browser,page,doc)
  assert.match(first.excerpt,/Current bulletin\s+Opening at 09:00/)
  assert.doesNotMatch(first.excerpt,/Unexpected|Private form|Hidden note|Navigation chrome/)
  assert.equal(first.title,'Department bulletin')
  assert.equal(first.url,page.href)
  const second=await renderSnapshot(browser,page,{...doc,html:Buffer.from(html.toString().replace('09:00','10:00'))})
  assert.match(second.excerpt,/10:00/)
 }finally{await browser.close()}
})
