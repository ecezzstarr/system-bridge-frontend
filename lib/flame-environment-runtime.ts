import {describeSystemCapabilities} from '@/lib/file-folder-capability-graph'
import {deriveProductiveInfrastructure,describeProductiveInfrastructure} from '@/lib/file-folder-productive-infrastructure'
import {NextRequest} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {readContinuityEvidence} from '@/lib/flame-institutional-intelligence'
import {GET as getDailyProspect,POST as claimDailyProspect} from '@/app/api/bridger/daily-prospect/route'
import {GET as getDistribution} from '@/app/api/agent/distribution/route'
import {GET as getFileFolder} from '@/app/api/client/file-folder-world/route'
import {GET as getWebsiteStudio,POST as saveWebsiteStudio} from '@/app/api/client/website-studio/route'
import {flameDirections,flameNavigate,flameOperationIntent,type FlameMovement} from '@/lib/flame-environment'

/** Fixed capability adapters only. Original endpoints re-authenticate and apply their
 * own role, funding and business rules. No arbitrary URL, model tool or user ID. */
export async function runFlameEnvironment(request:NextRequest,role:string,message:string,previewOnly=false):Promise<FlameMovement|null>{
 const intent=flameOperationIntent(message)
 if(!intent)return null
 if(intent.kind==='navigate')return flameNavigate(role,intent.query,intent.auto)
 if(intent.kind==='check_release'){
  const auth=await requireWorkshopAuthorization(request)
  if(role!=='admin'||!auth.authorized)return {kind:'inspection',state:'blocked',summary:'Appointed Administrations authority required.',directions:[]}
  const directions=flameDirections(role,['/admin/release-workshop','/admin/infrastructure','/admin/deployment-records'])
  if(previewOnly)return {kind:'inspection',state:'ready',summary:'Ready to inspect release evidence.',directions,...(directions[0]?{navigate:directions[0].href}:{})}
  try{
   const evidence=await readContinuityEvidence()
   const jobs=evidence.recentJobs.map((j:{action:unknown;status:unknown})=>String(j.action)+': '+String(j.status)).join('; ')
   return {kind:'inspection',state:'verified',summary:'Recorded active release: '+(evidence.activeRelease||'not reported')+'. Release worker: '+(evidence.workerOnline?'recent heartbeat':'no recent heartbeat')+'. Recent jobs: '+(jobs||'none recorded')+'. This is release evidence, not proof of complete company health.',directions}
  }catch{return {kind:'inspection',state:'blocked',summary:'Release evidence is unavailable; inspect the Release Workshop independently.',directions}}
 }
 const daily=intent.kind==='claim_daily_prospect'||intent.kind==='check_daily_prospect'
 const permitted=daily?role==='bridger':intent.kind==='check_distribution'?role==='agent':role==='client'
 const kind=intent.kind==='claim_daily_prospect'||intent.kind==='save_website_draft'?'execution':'inspection'
 if(!permitted)return {kind,state:'blocked',summary:'This operation is not available to your current position.',directions:[]}
 const paths=daily?['/weave/market/prospects','/bridger/my-prospects']:intent.kind==='check_distribution'?['/agent/distribution']:intent.kind==='check_website_hosting'?['/client/website-studio']:['website_setup','save_website_draft'].includes(intent.kind)?['/client/website-studio','/client/system-switch']:['/client/system-switch']
 const directions=flameDirections(role,paths)
 if(!directions.length)return {kind,state:'blocked',summary:'The requested workshop is not available to your current position.',directions}
 if(intent.kind==='save_website_draft'&&!intent.draft)return {kind,state:'blocked',summary:'Enter four fields: Save my private website draft: Business name | Headline | What your website offers | studio, commerce, portfolio or platform. No draft or payment was changed.',directions}
 if(previewOnly)return {kind,state:'ready',summary:intent.kind==='save_website_draft'?'Save the supplied content as a new private website draft only. Existing drafts will not be overwritten; publication, member access and payments remain separate.':'Opening the workshop before carrying out your requested movement.',directions,navigate:directions[0].href}
 try{
  if(intent.kind==='check_website_hosting'||intent.kind==='website_setup'||intent.kind==='save_website_draft'){
   // Fixed local handler: retain only authorization, never accept a provided owner or URL.
   const url=new URL('/api/client/website-studio?view=operating',request.url)
   const token=request.headers.get('authorization')||''
   const response=await getWebsiteStudio(new NextRequest(url,{headers:{authorization:token}}))
   const data=await response.json(),state=data.operating
   if(!response.ok||data.success!==true||!state||!['not_started','private_draft','published'].includes(state.state)||
     typeof state.membersOpen!=='boolean'||!Number.isSafeInteger(state.memberCount)||state.memberCount<0)
    return {kind,state:'blocked',summary:'Website hosting could not be verified. Open Website Studio to check your saved state; nothing was changed.',directions}
   if(intent.kind==='save_website_draft'){
    if(!intent.draft)return {kind,state:'blocked',summary:'Enter four fields: Save my private website draft: Business name | Headline | What your website offers | studio, commerce, portfolio or platform. No draft or payment was changed.',directions}
    if(state.state!=='not_started')return {kind,state:'blocked',summary:'You already have a website draft or published website. I will not overwrite it. Open Website Studio to continue editing your existing revision.',directions}
    const saveUrl=new URL('/api/client/website-studio',request.url)
    const saved=await saveWebsiteStudio(new NextRequest(saveUrl,{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({action:'save',revision:0,draft:intent.draft})}))
    const result=await saved.json(),site=result.website
    if(!saved.ok||result.success!==true||!site||site.revision!==1||site.published!==false||site.membersEnabled!==false)
     return {kind,state:'blocked',summary:'The original Website Studio did not verify a new private draft. Check the saved revision before retrying; no publication was requested.',directions}
    return {kind,state:'verified',summary:'Your first private website draft is saved under your own File Folder. It is not public. Open Website Studio to review the design, add service sections and choose whether to publish. Build Parts and Part Systems remain in your private File Folder; custom domain and external payments are separate, not enabled by this draft.',directions}
   }
   if(intent.kind==='website_setup'){
    const next=state.state==='not_started'
      ?'Tell me the business name, headline, what the site offers, and choose studio, commerce, portfolio or platform. To save a private draft, say: Save my private website draft: Business name | Headline | What your website offers | platform.'
      :state.state==='private_draft'?'Your private draft already exists. Open Website Studio to review the content, preview and explicitly publish when it is ready; do not start another site.'
      :'Your website has a recorded published revision. Review any private edits and decide whether your own members should register. Public uptime is separate from the publication record.'
    return {kind,state:'verified',summary:next+' Website Studio hosts on a Weave-managed address. Use the File Folder construction workshop to select Build Parts and connect compatible Part Systems for additional functionality. Member access requires separate confirmation; custom domains and Client-controlled external payments are not automatically configured. Nothing was changed by this inspection.',directions}
   }
   const label=state.state==='published'?'published':state.state==='private_draft'?'private draft':'not started'
   const members=state.state==='published'&&state.membersOpen?'open':'closed'
   const summary='Your website record is '+label+'. Member portal: '+members+' · '+state.memberCount+' registered. '+
    (state.state==='published'&&state.unpublishedChanges?'Private edits are not published. ':'')+
    'This is the saved hosting status, not proof of public uptime. No website, payment or member record was changed.'
   // Keep the conversation open; the Client can choose the Website Studio direction.
   return {kind,state:'verified',summary,directions}
  }
  const response=intent.kind==='claim_daily_prospect' ?await claimDailyProspect(request):intent.kind==='check_daily_prospect'?await getDailyProspect(request):intent.kind==='check_distribution'?await getDistribution(request):await getFileFolder(request)
  const data=await response.json()
  if(!response.ok||data.success!==true)return {kind,state:'blocked',summary:data.gate==='daily_pool_empty'?'No unused daily prospect is available.':'The original workshop did not confirm this operation. Open it to inspect the current status; do not assume it succeeded.',directions}
  let summary:string
  if(intent.kind==='claim_daily_prospect'){
   if(!data.claim)return {kind,state:'blocked',summary:'The workshop did not return a confirmed claim. Inspect My Prospects.',directions}
   summary=data.already_claimed?'Your daily free prospect was already claimed.':'The daily free prospect was claimed and recorded by the Prospect Market.'
   summary+=' Open My Prospects to review the candidate and decide how to contact them. No message was sent; response and contact validity are not guaranteed.'
  }else if(intent.kind==='check_daily_prospect'){
   summary=data.claimed?'Your daily free prospect is recorded as claimed. Review My Prospects for actual outreach.':'The workshop records no daily claim yet. Say claim my daily free prospect to request it.'
  }else if(intent.kind==='check_distribution'){
   summary='Distribution inspected: '+(Array.isArray(data.outlets)?data.outlets.length:0)+' recorded outlets, '+(Array.isArray(data.stock)?data.stock.length:0)+' stock records. Review the original ledger before promising delivery.'
  }else{
   const world=data.world
   if(!world||!Array.isArray(world.builds)||!Array.isArray(world.systems))return {kind,state:'blocked',summary:'The File Folder did not return a usable snapshot.',directions}
   const infrastructure=deriveProductiveInfrastructure(world)
   if(!infrastructure)return {kind,state:'blocked',summary:'The File Folder did not return a usable infrastructure snapshot.',directions}
   const show=(n:number|null)=>n===null?'not retrieved':String(n)
   if(intent.kind==='check_customer_door'){
    summary='Customer Door: '+infrastructure.doorState+'. Active offers: '+show(infrastructure.activeOffers)+'. Recorded orders: '+show(infrastructure.recordedOrders)+'. Orders do not establish payment, fulfillment or profit. Inspect the original Customer Door to manage them.'
   }else if(intent.kind==='check_module_connections'){
    summary='Module connections in this snapshot: '+show(infrastructure.activeConnections)+' recorded active, '+show(infrastructure.pendingConnections)+' awaiting a runtime adapter. Recent inbox events: '+show(infrastructure.recentRuntimeEvents)+'. An active route is not proof of successful processing. Review the original system connections.'
   }else if(intent.kind==='check_system_work'){
    summary=describeSystemCapabilities(world.systems,world.moduleConnections,world.moduleRuntimeEvents)
   }else summary=describeProductiveInfrastructure(infrastructure)+' '+describeSystemCapabilities(world.systems,world.moduleConnections,world.moduleRuntimeEvents)
  }
  return {kind,state:'verified',summary,directions,...(directions[0]?{navigate:directions[0].href}:{})}
 }catch{return {kind,state:'blocked',summary:'The workshop could not confirm this movement. Check the original records before retrying.',directions}}
}
