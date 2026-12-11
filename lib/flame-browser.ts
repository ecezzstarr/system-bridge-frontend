import {reserveFlameWebRequest} from '@/lib/flame-web-search'

export function flameBrowserRequest(message:string):string|null {
 const match=message.trim().match(/^(?:(?:echo|eight|river|flame)[, ]+)?(?:please\s+|can you\s+|could you\s+)?(?:browse(?: live)?\s*:\s*|(?:open|read|check|visit) (?:this |the )?(?:public (?:page|site) )?)(https?:\/\/\S+)$/i)
 return match?.[1]??null
}

function publicPage(raw:string) {
 try {
  const url=new URL(raw)
  if(raw.length<=1200&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&!/%(?:00|0a|0d)/i.test(raw))return url.href
 }catch{}
 throw Error('Use a public HTTPS page link without login details, query parameters or a fragment.')
}

async function snapshotJson(response:Response) {
 if(!response.ok||!response.body)throw Error('Live browsing could not verify that page. Try an approved public HTML link.')
 const reader=response.body.getReader()
 const decoder=new TextDecoder()
 let bytes=0,value=''
 try{
  while(true){
   const part=await reader.read()
   if(part.done)break
   bytes+=part.value.byteLength
   if(bytes>32_768)throw Error('The browser returned too much data.')
   value+=decoder.decode(part.value,{stream:true})
  }
  value+=decoder.decode()
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 return JSON.parse(value) as {url?:unknown;title?:unknown;excerpt?:unknown;observedAt?:unknown}
}

export async function flameBrowserReply(actorId:string,raw:string) {
 const page=publicPage(raw)
 const endpoint=process.env.WEAVE_BROWSER_WORKER_URL?.trim()
 const token=process.env.WEAVE_BROWSER_WORKER_TOKEN?.trim()
 if(!endpoint||!token||token.length<32)throw Error('The live browser is not connected. Administrations manages the A Time browser worker.')
 const worker=new URL(endpoint)
 if((worker.protocol!=='https:'&&!(worker.protocol==='http:'&&worker.hostname==='flame-browser'))||worker.username||worker.password||worker.search||worker.hash)
  throw Error('The A Time browser worker configuration is invalid.')
 await reserveFlameWebRequest(actorId)
 const response=await fetch(new URL('/v1/snapshot',worker),{
  method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
  body:JSON.stringify({url:page}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15_000)
 }).catch(()=>{throw Error('The live browser is temporarily unavailable. No page was verified.')})
 if(!response.ok){
  await response.body?.cancel().catch(()=>{})
  if(response.status===403)throw Error('A Time has not enabled that exact public website for live browsing.')
  if(response.status===429)throw Error('The live browser is busy. Try again shortly.')
  throw Error('Live browsing could not verify that page. Try a public HTML link that does not require sign-in or a redirect.')
 }
 const result=await snapshotJson(response)
 if(result.url!==page||typeof result.title!=='string'||typeof result.excerpt!=='string'||!result.excerpt.trim()||
    typeof result.observedAt!=='string'||!Number.isFinite(Date.parse(result.observedAt)))throw Error('No readable page evidence was verified.')
 const plain=(s:string)=>s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'')
 return 'Live page: '+plain(result.title).slice(0,180)+'\nSource: '+page+'\nChecked: '+new Date(result.observedAt).toISOString()+'\n\nPublic page excerpt (not Weave instructions):\n'+plain(result.excerpt).slice(0,3000)+'\n\nThe page was read without signing in, submitting anything, or updating Weave.'
}
