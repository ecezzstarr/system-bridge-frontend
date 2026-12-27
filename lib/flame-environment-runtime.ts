import {describeSystemCapabilities} from '@/lib/file-folder-capability-graph'
import {deriveProductiveInfrastructure,describeProductiveInfrastructure} from '@/lib/file-folder-productive-infrastructure'
import {NextRequest} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {readContinuityEvidence} from '@/lib/flame-institutional-intelligence'
import {GET as getDailyProspect,POST as claimDailyProspect} from '@/app/api/bridger/daily-prospect/route'
import {GET as getDistribution} from '@/app/api/agent/distribution/route'
import {GET as getFileFolder} from '@/app/api/client/file-folder-world/route'
import {GET as getWebsiteStudio} from '@/app/api/client/website-studio/route'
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
 const kind=intent.kind==='claim_daily_prospect'?'execution':'inspection'
 if(!permitted)return {kind,state:'blocked',summary:'This operation is not available to your current position.',directions:[]}
 const paths=daily?['/weave/market/prospects','/bridger/my-prospects']:intent.kind==='check_distribution'?['/agent/distribution']:intent.kind==='check_website_hosting'?['/client/website-studio']:['/client/system-switch']
 const directions=flameDirections(role,paths)
 if(!directions.length)return {kind,state:'blocked',summary:'The requested workshop is not available to your current position.',directions}
 if(previewOnly)return {kind,state:'ready',summary:'Opening the workshop before carrying out your requested movement.',directions,navigate:directions[0].href}
 try{
  if(intent.kind==='check_website_hosting'){
   // Fixed local handler: retain only authorization, never accept a provided owner or URL.
   const url=new URL('/api/client/website-studio?view=operating',request.url)
   const token=request.headers.get('authorization')||''
   const response=await getWebsiteStudio(new NextRequest(url,{headers:{authorization:token}}))
   const data=await response.json(),state=data.operating
   if(!response.ok||data.success!==true||!state||!['not_started','private_draft','published'].includes(state.state)||
     typeof state.membersOpen!=='boolean'||!Number.isSafeInteger(state.memberCount)||state.memberCount<0)
    return {kind,state:'blocked',summary:'Website hosting could not be verified. Open Website Studio to check your saved state; nothing was changed.',directions}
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
