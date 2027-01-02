'use strict'

// Independent of Next.js and database authentication. Run on the Windows origin
// with the retained release's node.exe. No credentials, redirects, or host writes.
const localUrl='http://127.0.0.1:31920/api/health/ready'
const publicUrl='https://weavingsystem.online/api/health/ready'
const sha=/^[a-f0-9]{40}$/i
const keys=['database','accounts','media','fileFolders']
const unknown=(status,httpStatus=null)=>({status,httpStatus,release:null,checks:null})

async function boundedBody(response,maxBytes){
 if(!response.body)return null
 let n=0;const chunks=[]
 for await(const value of response.body){
  n+=value.length
  if(n>maxBytes)return null
  chunks.push(Buffer.from(value))
 }
 return Buffer.concat(chunks).toString('utf8')
}
async function observe(url,request){
 let response
 try{response=await request(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)})}
 catch{return unknown('unreachable')}
 const httpStatus=response.status
 // Cloudflare's public 1033 response is a tunnel availability report, not
 // proof of the failure's cause. Require the expected fixed HTTPS endpoint,
 // status, provider header and bounded explicit body; do not retain the body.
 if(url===publicUrl&&httpStatus===530&&response.headers.get('cf-ray')&&/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type')||'')){
  try{
   const body=await boundedBody(response,32768)
   const plain=body?.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')
   if(plain&&/\berror(?: code)?\s+1033\b/i.test(plain)&&/\bcloudflare tunnel error\b/i.test(plain))return unknown('tunnel_1033',httpStatus)
  }catch{}
  return unknown('unverified',httpStatus)
 }
 if((httpStatus!==200&&httpStatus!==503)||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||'')){
  await response.body?.cancel().catch(()=>{})
  return unknown('unverified',httpStatus)
 }
 try{
  const body=await boundedBody(response,8192)
  if(body===null)return unknown('unverified',httpStatus)
  const b=JSON.parse(body)
  if(typeof b?.releaseSha!=='string'||!sha.test(b.releaseSha)||!keys.every(key=>typeof b?.checks?.[key]==='boolean'))
   return unknown('unverified',httpStatus)
  const checks=Object.fromEntries(keys.map(k=>[k,b.checks[k]]))
  const ready=keys.every(k=>checks[k])
  if(b.status!==(ready?'ready':'blocked')||httpStatus!==(ready?200:503))return unknown('unverified',httpStatus)
  return {status:ready?'ready':'blocked',httpStatus,release:b.releaseSha.toLowerCase(),checks}
 }catch{return unknown('unverified',httpStatus)}
}

function separate(loopback,canonical){
 if(loopback.status==='unreachable'||loopback.status==='unverified')
  return ['laptop_app_unverified','Check the existing Windows Weave launcher on the laptop. Do not diagnose this from the public page alone.']
 if(loopback.status==='blocked'){
  const failed=keys.filter(key=>!loopback.checks[key]).join(', ')
  return ['laptop_dependency_blocked','The app responds locally, but readiness failed for: '+failed+'. Preserve the current package and use the owner rehearsal before a schema change.']
 }
 if(canonical.status==='tunnel_1033')
  return ['public_tunnel_reported_unavailable','The laptop app is ready; canonical HTTPS reports Cloudflare Tunnel error 1033. Inspect the existing connector and network route. This is not proof of a carrier or connector failure, and does not authorize restarting the app.']
 if(canonical.status==='unverified'||canonical.status==='unreachable')
  return ['public_route_unverified','The laptop app is ready. Check the canonical HTTPS and tunnel routing before restarting the app.']
 if(loopback.release!==canonical.release)
  return ['release_mismatch','The laptop and public site report different releases. Check routing and the approved package before a cutover.']
 if(canonical.status==='blocked')
  return ['public_dependency_blocked','The public app is not ready despite local success. Check the canonical route and repeat the readiness comparison.']
 return ['paths_ready','The same release is ready locally and on HTTPS. Check A Time database compatibility separately; this probe does not certify the schema or release approval.']
}

async function recoveryStatus(request=fetch,now=new Date()){
 const [loopback,canonical]=await Promise.all([observe(localUrl,request),observe(publicUrl,request)])
 const [status,next]=separate(loopback,canonical)
 return {status,observedAt:now.toISOString(),loopback,canonical,next}
}

if(require.main===module)recoveryStatus().then(result=>{
 process.stdout.write(JSON.stringify(result,null,2)+'\n')
 if(result.status!=='paths_ready')process.exitCode=1
}).catch(()=>{
 process.stdout.write('{"status":"probe_unavailable"}\n')
 process.exitCode=1
})
module.exports={recoveryStatus}
