// Optional Cloudflare Worker. Commission on a separate test hostname first.
// Preserve the existing public redirects. For failed app navigation, render a static notice at the edge.
const FALLBACK='https://weave-of-presence-public.pages.dev/'
const publicPages=new Map([
 ['/',FALLBACK],
 ['/file-folder-preview',FALLBACK+'#file-folders'],
])
const unavailable=new Set([502,503,504,521,522,523,524,530])
const fallback=(location)=>new Response(null,{status:307,headers:{
 'Location':location,'Cache-Control':'no-store, max-age=0','Referrer-Policy':'no-referrer',
 'X-Weave-Continuity':'public-information-only',
}})
const failed=()=>new Response('Weave is temporarily unavailable.',{
 status:503,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'},
})

const appPages=new Set(['/','/file-folder-preview','/login','/register','/event','/system-store'])
const appSections=['/client','/admin','/weave','/system-switch','/file-folder','/bridger','/agent']
const isSection=(path,section)=>path===section||path.startsWith(section+'/')

function wantsMaintenance(request,url){
 if(request.method!=='GET'&&request.method!=='HEAD')return false
 if(request.headers.has('authorization')||request.headers.has('rsc')||
    request.headers.has('next-router-prefetch')||url.searchParams.has('_rsc'))return false
 const {pathname:path}=url
 // Do not intercept provider callbacks or file requests, even as browser documents.
 if(/(?:^|\/)(?:api|callback|callbacks|webhook|webhooks)(?:\/|$)/i.test(path)||
    /\.[a-z0-9]{1,10}$/i.test(path))return false
 if(!appPages.has(path)&&!appSections.some(section=>isSection(path,section)))return false
 const mode=request.headers.get('sec-fetch-mode')
 const dest=request.headers.get('sec-fetch-dest')
 if((mode&&mode!=='navigate')||(dest&&dest!=='document'))return false
 return mode==='navigate'||/\btext\/html\b/i.test(request.headers.get('accept')||'')
}

const notice='<!doctype html><html lang="en"><head><meta charset="utf-8">'+
 '<meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<meta name="robots" content="noindex,nofollow"><title>System in maintenance | Weave</title>'+
 '<style>body{margin:0;padding:2rem;color:#17201a;background:#faf9f4;font:1rem system-ui,sans-serif;line-height:1.5}'+
 'main{max-width:32rem;margin:12vh auto}strong{color:#435a4a;letter-spacing:.12em;font-size:.9rem}'+
 'h1{font-size:clamp(1.8rem,6vw,2.5rem);line-height:1.15}a{color:#25523d}</style></head>'+
 '<body><main><strong>WEAVE OF PRESENCE LTD</strong><h1>System in maintenance</h1>'+
 '<p>Please try again later.</p><a href="'+FALLBACK+'">Browse public Weave information</a></main></body></html>'

function maintenance(request){
 return new Response(request.method==='HEAD'?null:notice,{status:503,headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0','Retry-After':'300',
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Weave-Continuity':'maintenance',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 }})
}

export async function continueRequest(request,originFetch=fetch){
 const url=new URL(request.url)
 const destination=publicPages.get(url.pathname)
 const anonymousPublic=(request.method==='GET'||request.method==='HEAD')
  &&Boolean(destination)&&url.search===''&&!request.headers.has('authorization')
  &&!request.headers.has('cookie')
 try{
  // Prevent redirect-following from forwarding application credentials.
  const response=await originFetch(request,{redirect:'manual'})
  if(!unavailable.has(response.status))return response
  if(anonymousPublic)return fallback(destination)
  return wantsMaintenance(request,url)?maintenance(request):response
 }catch{
  if(anonymousPublic)return fallback(destination)
  return wantsMaintenance(request,url)?maintenance(request):failed()
 }
}

export default {fetch(request){return continueRequest(request)}}
