import { createServer } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { Resolver } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const DENY=new BlockList()
for(const [address,bits] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
 ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
 ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],
 ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4],
])DENY.addSubnet(address,bits,'ipv4')
export const isPublicAddress=address=>isIP(address)===4&&!DENY.check(address,'ipv4')

function parsePage(raw) {
 if(typeof raw!=='string'||raw.length>1200||/%(?:00|0a|0d)/i.test(raw))throw Error('Invalid public link')
 const url=new URL(raw)
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||
    isIP(url.hostname)||!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname))
  throw Error('Invalid public link')
 return url
}

export function allowedOrigins(env) {
 return new Set((env||'').split(',').map(s=>s.trim()).filter(Boolean).map(raw=>{
  const url=parsePage(raw)
  if(url.pathname!=='/')throw Error('Configure exact public HTTPS origins, not paths.')
  return url.origin
 }))
}

export function approvedPage(raw,origins) {
 let url
 try{url=parsePage(raw)}catch{throw Object.assign(Error('Invalid public link'),{status:400})}
 if(!origins.has(url.origin))throw Object.assign(Error('Origin is not approved'),{status:403})
 return url
}

const MAX_HTML=512*1024
async function fetchPublicHtml(url) {
 const resolver=new Resolver({timeout:1600,tries:2})
 const answers=await resolver.resolve4(url.hostname)
 if(!answers.length||!answers.every(isPublicAddress))throw Error('DNS destination is not public.')
 const address=answers[0]
 return await new Promise((resolve,reject)=>{
  const req=httpsRequest(url,{
   method:'GET',agent:false,family:4,autoSelectFamily:false,
   lookup:(_host,_options,done)=>done(null,address,4),
   // TLS still verifies the original hostname. No cookies, credentials or referrer are forwarded.
   headers:{Accept:'text/html','Accept-Encoding':'identity','Cache-Control':'no-cache','User-Agent':'WeaveFlameBrowser/1.0'},
   signal:AbortSignal.timeout(6000),
  },res=>{
   const contentType=String(res.headers['content-type']||'')
   if(res.statusCode!==200||!/^text\/html(?:\s*;|$)/i.test(contentType)||
      !['','identity'].includes(String(res.headers['content-encoding']||'').toLowerCase())||
      (Number(res.headers['content-length'])||0)>MAX_HTML){
    res.destroy();reject(Error('Only direct public HTML pages are supported.'));return
   }
   let bytes=0
   const chunks=[]
   res.on('data',chunk=>{
    bytes+=chunk.length
    if(bytes>MAX_HTML){res.destroy();reject(Error('Page exceeds the browser limit.'));return}
    chunks.push(chunk)
   })
   res.once('end',()=>resolve({html:Buffer.concat(chunks),contentType}))
   res.once('error',reject)
   res.once('aborted',()=>reject(Error('Public page closed the connection.')))
  })
  req.once('error',reject)
  req.end()
 })
}

export async function renderSnapshot(browser,url,document,observedAt=new Date().toISOString()) {
 const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block',acceptDownloads:false})
 try{
  await context.routeWebSocket('**/*',socket=>socket.close())
  let served=false
  await context.route('**/*',async route=>{
   const req=route.request()
   if(served||req.url()!==url.href||req.method()!=='GET'||req.resourceType()!=='document')return route.abort()
   served=true
   await route.fulfill({status:200,body:document.html,headers:{
    'content-type':document.contentType,
    'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-src 'none'; sandbox",
    'referrer-policy':'no-referrer','x-content-type-options':'nosniff','cache-control':'no-store'
   }})
  })
  const page=await context.newPage()
  page.setDefaultTimeout(2500)
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:3500})
  const snapshot=await page.locator('body').evaluate(body=>{
   for(const node of body.querySelectorAll('script,style,noscript,template,iframe,form,nav,footer,[hidden],[aria-hidden=true]'))node.remove()
   const content=body.querySelector('main,article,[role=main]')||body
   return {title:document.title.replace(/\s+/g,' ').trim().slice(0,180),excerpt:content.innerText.replace(/[\t ]+/g,' ').replace(/\n{3,}/g,'\n\n').trim().slice(0,3000)}
  })
  if(!snapshot.excerpt||page.url()!==url.href)throw Error('No readable public content.')
  return {url:url.href,observedAt,title:snapshot.title||url.hostname,excerpt:snapshot.excerpt}
 }finally{await context.close().catch(()=>{})}
}

export function createWorker({token,origins,snapshot}) {
 if(typeof token!=='string'||token.length<32||!origins.size)throw Error('Set a worker token and approved public origins.')
 const expected=Buffer.from('Bearer '+token)
 let running=0
 const json=(res,status,data)=>{
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(JSON.stringify(data))
 }
 return createServer({maxHeaderSize:4096,headersTimeout:5000,requestTimeout:6000,keepAliveTimeout:1000},async (req,res)=>{
  if(req.method!=='POST'||req.url!=='/v1/snapshot')return json(res,404,{error:'not_found'})
  const supplied=Buffer.from(req.headers.authorization||'')
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return json(res,401,{error:'unauthorized'})
  if(running>=2)return json(res,429,{error:'busy'})
  if(req.headers['content-type']!=='application/json'||Number(req.headers['content-length'])>2048)return json(res,400,{error:'invalid_request'})
  running++
  try{
   let bytes=0
   const chunks=[]
   for await(const chunk of req){
    bytes+=chunk.length
    if(bytes>2048)throw Object.assign(Error('Request too long'),{status:400})
    chunks.push(chunk)
   }
   let parsed
   try{parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Object.assign(Error('Invalid JSON'),{status:400})}
   const url=approvedPage(parsed?.url,origins)
   const result=await snapshot(url)
   json(res,200,result)
  }catch(error){if(!res.destroyed)json(res,error.status||502,{error:'snapshot_not_available'})}
  finally{running--}
 })
}

async function start() {
 const {chromium}=await import('playwright')
 const origins=allowedOrigins(process.env.WEAVE_BROWSER_ALLOWED_ORIGINS)
 const token=process.env.WEAVE_BROWSER_WORKER_TOKEN
 if(!origins.size||!token||token.length<32)throw Error('Set a worker token and approved public origins.')
 const browser=await chromium.launch({headless:true,chromiumSandbox:true,args:['--disable-background-networking','--disable-quic','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']})
 const worker=createWorker({token,origins,snapshot:async url=>renderSnapshot(browser,url,await fetchPublicHtml(url))})
 worker.listen(7348,'0.0.0.0')
 browser.once('disconnected',()=>process.exit(1))
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  worker.close()
  void browser.close().finally(()=>process.exit(0))
 })
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await start()
