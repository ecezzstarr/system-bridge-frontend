import { NextRequest, NextResponse } from 'next/server'
import {createHash} from 'node:crypto'
import {readStabilityOutreach,normalizeStabilityOutreachDraft,mutateStabilityOutreach,OutreachError} from '@/lib/stability-company-outreach'
import { getAuthUser } from '@/lib/auth-api'
import { requireWorkshopAuthorization } from '@/lib/workshop-auth'
import { BridgingError, mutateBridging, normalizeBridgingPublication } from '@/lib/hope-bridging'
import { REACH_UUID, reachJobPublication } from '@/lib/reach-physical-jobs'
import { issueJobReview, recoverJobReview } from '@/lib/eight-job-review'
import { GET as loadReachJobs, POST as postReachJob } from '@/app/api/reach-delivery/requests/route'

export const dynamic='force-dynamic'
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status:number)=>reply({error},status)
async function operator(request:NextRequest){
  const actor=await getAuthUser(request)
  if(actor?.role!=='admin')return null
  const workshop=await requireWorkshopAuthorization(request)
  return workshop.authorized&&String(workshop.session.user.id)===String(actor.id)?actor:null
}
function reachRequest(request:NextRequest, publication?:object){
  const url=new URL(request.url)
  url.pathname='/api/reach-delivery/requests'
  url.search='?view=admin_jobs'
  return new NextRequest(url,{
    method:publication?'POST':'GET', headers:request.headers,
    ...(publication?{body:JSON.stringify(publication)}:{}),
  })
}
type ReachJob={id:string;public_reference:string;regional_manager_id:string|null;agent_compensation_ngn:string;travel_cost_ngn:string}
type Manager={id:string;name:string}
type ReachQueue={jobs:ReachJob[];managers:Manager[]}
type ReachDraft={requestId:string;managerId:string;jobLabel:string;serviceArea:string}
function reachReview(queue:ReachQueue,draft:ReachDraft){
  const job=queue.jobs.find(row=>row.id===draft.requestId)
  const manager=queue.managers.find(row=>row.id===draft.managerId)
  if(!job||!manager||(job.regional_manager_id&&job.regional_manager_id!==draft.managerId))return null
  return {reference:job.public_reference,manager:manager.name,fee:job.agent_compensation_ngn,travel:job.travel_cost_ngn}
}
export async function GET(request:NextRequest){
  const actor=await operator(request)
  if(!actor)return fail('An appointed Eight Workshop Administrator is required.',403)
  if(request.nextUrl.searchParams.get('kind')==='outreach'){try{const result=await readStabilityOutreach(actor,[]);return reply({success:true,jobs:[],managers:result.managers})}catch{return fail('Company visit records are unavailable.',503)}}
  return loadReachJobs(reachRequest(request))
}
export async function POST(request:NextRequest){
  try{
    const actor=await operator(request)
    if(!actor)return fail('An appointed Eight Workshop Administrator is required.',403)
    const secret=process.env.NEXTAUTH_SECRET
    if(!secret)return fail('Eight’s job-review signing is unavailable. Use Job Publishing in A Time.',503)
    const body=await request.json().catch(()=>null)
    if(!body||typeof body!=='object'||Array.isArray(body))return fail('Enter a valid job draft.',400)
    if(body.action==='prepare'){
      if(body.kind==='outreach'){
        const publication=normalizeStabilityOutreachDraft(body)
        const queue=await readStabilityOutreach(actor,[]),manager=queue.managers.find(m=>m.id===publication.managerId)
        if(!manager)return fail('Choose an active Regional Manager.',409)
        return reply({details:{...publication,manager:manager.name},review:issueJobReview(actor.id,{kind:'outreach',publication,manager:manager.name},secret)})
      }
      if(body.kind==='bridger'){
        const publication=normalizeBridgingPublication(body)
        return reply({details:publication,review:issueJobReview(actor.id,{kind:'bridger',publication},secret)})
      }
      if(body.kind==='agent'){
        const detail=reachJobPublication(body.jobLabel,body.serviceArea)
        if(!detail||typeof body.requestId!=='string'||typeof body.managerId!=='string'||!REACH_UUID.test(body.requestId)||!REACH_UUID.test(body.managerId))
          return fail('Select a released job, an active Regional Manager, a job type and an area.',400)
        const publication={requestId:body.requestId,managerId:body.managerId,...detail}
        const result=await loadReachJobs(reachRequest(request))
        if(!result.ok)return result
        const summary=reachReview(await result.json(),publication)
        if(!summary)return fail('The released job or Regional Manager is no longer available. Refresh the list.',409)
        return reply({details:{...detail,...summary},review:issueJobReview(actor.id,{kind:'agent',publication,summary},secret)})
      }
      return fail('Choose Hope Bridger or Stability Agent.',400)
    }
    if(body.action!=='publish'||body.confirm!==true)return fail('Review and confirm the exact job before posting.',400)
    const reviewed=recoverJobReview(actor.id,body.review,secret) as
      | {kind:'bridger';publication:ReturnType<typeof normalizeBridgingPublication>}
      | {kind:'agent';publication:ReachDraft;summary:NonNullable<ReturnType<typeof reachReview>>}
      | {kind:'outreach';publication:ReturnType<typeof normalizeStabilityOutreachDraft>;manager:string}
      | null
    if(!reviewed)return fail('The review is invalid or expired. Prepare and review the job again.',409)
    if(reviewed.kind==='outreach'){
      const queue=await readStabilityOutreach(actor,[])
      if(!queue.managers.some(m=>m.id===reviewed.publication.managerId&&m.name===reviewed.manager))return fail('Regional Manager changed; prepare a new review.',409)
      const result=await mutateStabilityOutreach(actor,[],{...reviewed.publication,action:'create',draftKey:createHash('sha256').update(body.review).digest('hex')})
      return reply({message:result.replayed?'Original reviewed company visit recovered. No second draft created.':'Eight prepared the company visit draft. No funds were committed; independent Forensics must verify provision before publication.',...result})
    }
    if(reviewed.kind==='bridger'){
      const result=await mutateBridging(actor,{...reviewed.publication,action:'publish'})
      return reply({message:'Hope job posted to Prospect Market.',...result})
    }
    const latest=await loadReachJobs(reachRequest(request))
    if(!latest.ok)return latest
    const current=reachReview(await latest.json(),reviewed.publication)
    if(!current||JSON.stringify(current)!==JSON.stringify(reviewed.summary))return fail('The job terms or Regional Manager changed. Prepare and review the current details again.',409)
    return postReachJob(reachRequest(request,{...reviewed.publication,action:'publish_job'}))
  }catch(error){
    if(error instanceof BridgingError||error instanceof OutreachError)return fail(error.message,error.status)
    if((error as {code?:string}).code==='23505')return fail('A matching job is already published.',409)
    console.error('[Eight job publishing]',error)
    return fail('Eight could not verify that the job was posted.',503)
  }
}
