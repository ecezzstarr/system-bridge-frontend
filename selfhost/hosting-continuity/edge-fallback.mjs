// Optional Cloudflare Worker. Commission on a separate test hostname first.
// Never proxy requests to fallback; only redirect safe anonymous navigation.
const FALLBACK='https://weave-of-presence-public.pages.dev/'
const unavailable=new Set([502,503,504,521,522,523,524,530])
const fallback=()=>new Response(null,{status:307,headers:{
 'Location':FALLBACK,'Cache-Control':'no-store, max-age=0','Referrer-Policy':'no-referrer',
 'X-Weave-Continuity':'public-information-only',
}})
const failed=()=>new Response('Weave is temporarily unavailable.',{
 status:503,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'},
})

export async function continueRequest(request,originFetch=fetch){
 const url=new URL(request.url)
 const anonymousRoot=(request.method==='GET'||request.method==='HEAD')
  &&url.pathname==='/'&&url.search===''&&!request.headers.has('authorization')
  &&!request.headers.has('cookie')
 try{
  // Prevent redirect-following from forwarding application credentials.
  const response=await originFetch(request,{redirect:'manual'})
  return anonymousRoot&&unavailable.has(response.status)?fallback():response
 }catch{
  return anonymousRoot?fallback():failed()
 }
}

export default {fetch(request){return continueRequest(request)}}
