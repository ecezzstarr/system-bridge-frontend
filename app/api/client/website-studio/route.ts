import { NextRequest,NextResponse } from 'next/server'
import { getFileFolderDb } from '@/lib/client-file-folder'
import { resolveClientToken } from '@/lib/client-vault'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { HOSTED_WEBSITE_MAX_BYTES, validateHostedWebsite } from '@/lib/file-folder-hosted-website'
import { resolveWebsiteOwner,getWebsiteDraft,saveWebsiteDraft,changeWebsitePublication,changeWebsiteMembers,websiteMemberDirectory,getWebsiteOperatingStatus,getWebsiteProjectBrief } from '@/lib/file-folder-website-store'

const headers={'Cache-Control':'private, no-store'}
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers})
async function authorize(request:NextRequest){
  const sql=getFileFolderDb()
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null
  const clientId=await resolveClientToken(token,sql)
  if(!clientId)return {error:reply({error:'Client login required.'},401)}
  const shield=await getDivineShieldState()
  if(shield.active)return {error:reply({error:'Website Studio is temporarily paused for maintenance.'},423)}
  const owner=await resolveWebsiteOwner(sql,clientId)
  if(!owner)return {error:reply({error:'An active Client-owned File Folder is required.'},403)}
  return {sql,owner}
}

export async function GET(request:NextRequest){
  try{
    const ctx=await authorize(request)
    if(ctx.error)return ctx.error
    const params=new URL(request.url).searchParams
    if(params.get('view')==='operating')return reply({success:true,operating:await getWebsiteOperatingStatus(ctx.sql!,ctx.owner!)})
    const website=await getWebsiteDraft(ctx.sql!,ctx.owner!)
    const projectId=params.get('project')
    // Project lookup is optional. A missing or unowned brief must not block an existing website.
    const project=projectId?await getWebsiteProjectBrief(ctx.sql!,ctx.owner!,projectId).catch(()=>null):null
    return reply({success:true,website,members:website?await websiteMemberDirectory(ctx.sql!,ctx.owner!):[],project})
  }catch(error){
    console.error('[website studio read]',error instanceof Error?error.name:'unavailable')
    return reply({error:'Website Studio is not available. Please try again after Administrations checks hosting.'},503)
  }
}
export async function POST(request:NextRequest){
  try{
    const ctx=await authorize(request)
    if(ctx.error)return ctx.error
    const length=Number(request.headers.get('content-length')||0)
    if(length>HOSTED_WEBSITE_MAX_BYTES)return reply({error:'Website content is too large.'},413)
    // Bounded streaming read, including chunked bodies; no arbitrary uploads.
    if(!request.body)return reply({error:'Website action required.'},400)
    const reader=request.body.getReader()
    const decoder=new TextDecoder()
    let raw='',size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>HOSTED_WEBSITE_MAX_BYTES){await reader.cancel();return reply({error:'Website content is too large.'},413)}
      raw+=decoder.decode(value,{stream:true})
    }
    raw+=decoder.decode()
    let body:any
    try{body=JSON.parse(raw)}catch{return reply({error:'Invalid website request.'},400)}
    if(!body||!Number.isSafeInteger(body.revision)||body.revision<0)return reply({error:'Reload the current website revision.'},400)
    let website
    if(body.action==='save'){
      const result=validateHostedWebsite(body.draft)
      if(!result.ok)return reply({error:result.error},400)
      website=await saveWebsiteDraft(ctx.sql!,ctx.owner!,result.draft,body.revision)
    }else if(body.action==='publish'||body.action==='unpublish'){
      if(body.revision<1||body.confirm!==true)return reply({error:'Review and explicitly confirm the publication change.'},400)
      website=await changeWebsitePublication(ctx.sql!,ctx.owner!,body.revision,body.action==='publish')
    }else if(body.action==='membership'){
      if(body.revision<1||body.confirm!==true||typeof body.enabled!=='boolean')return reply({error:'Explicitly confirm the member portal change.'},400)
      website=await changeWebsiteMembers(ctx.sql!,ctx.owner!,body.revision,body.enabled)
    }else return reply({error:'Unknown website action.'},400)
    if(!website)return reply({error:'Your website or ownership state changed. Reload before continuing.'},409)
    return reply({success:true,website,members:website?await websiteMemberDirectory(ctx.sql!,ctx.owner!):[]})
  }catch(error){
    console.error('[website studio mutation]',error instanceof Error?error.name:'unavailable')
    return reply({error:'Unable to confirm the website change. Reload the saved state before retrying.'},503)
  }
}
