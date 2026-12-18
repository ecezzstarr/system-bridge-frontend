// Optional Cloudflare Worker. Commission on a separate test hostname first.
// Never proxy requests to fallback; redirect only explicitly listed anonymous public navigation.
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

export async function continueRequest(request,originFetch=fetch){
 const url=new URL(request.url)
 const destination=publicPages.get(url.pathname)
 const anonymousPublic=(request.method==='GET'||request.method==='HEAD')
  &&Boolean(destination)&&url.search===''&&!request.headers.has('authorization')
  &&!request.headers.has('cookie')
 try{
  // Prevent redirect-following from forwarding application credentials.
  const response=await originFetch(request,{redirect:'manual'})
  return anonymousPublic&&unavailable.has(response.status)?fallback(destination):response
 }catch{
  return anonymousPublic?fallback(destination):failed()
 }
}

export default {fetch(request){return continueRequest(request)}}
