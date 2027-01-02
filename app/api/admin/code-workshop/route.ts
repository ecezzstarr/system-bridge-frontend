import {NextRequest,NextResponse} from 'next/server'
import {nativeRecipeReview} from '@/lib/eight-native-recipe-review'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {mergeApprovedWorkPull} from '@/lib/weave-github-release'
import {
 CODE_WORKSHOP_POLICY,isCodeWorkshopWritable,readWorkshopSource,workshopActivity,
 createWorkshopBranch,commitWorkshopFile,createWorkshopReview,workshopDraftBranches,
 proposeEightWorkshopEdit,assertEightWorkshopPull,discussEightWorkshop,
 readEightWorkshopConversation,clearEightWorkshopConversation,discoverEightWorkshopSource,
 proposeEightWorkshopBatch,commitEightWorkshopBatch,previewEightNativeVisualDraft,
} from '@/lib/weave-code-workshop'

export const runtime='nodejs'
export const dynamic='force-dynamic'
const noStore={'Cache-Control':'private, no-store'}

export async function GET(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return auth.response
 const userId=String(auth.session.user.id)
 try{
  const params=request.nextUrl.searchParams
  const kind=params.get('mode')||'file'
  if(kind==='eight_conversation'){
   const conversation=await readEightWorkshopConversation(userId)
   return NextResponse.json({success:true,kind,...conversation,writingConfigured:isCodeWorkshopWritable()},{headers:noStore})
  }
  if(kind==='activity'){
   const entries=await workshopActivity(userId)
   return NextResponse.json({success:true,kind,entries,policy:CODE_WORKSHOP_POLICY,
    writingConfigured:isCodeWorkshopWritable()},{headers:noStore})
  }
  if(kind==='drafts'){
   const drafts=await workshopDraftBranches(userId)
   return NextResponse.json({success:true,kind,drafts,policy:CODE_WORKSHOP_POLICY,
    writingConfigured:isCodeWorkshopWritable()},{headers:noStore})
  }
  if(kind!=='file'&&kind!=='directory')
   return NextResponse.json({error:'Unsupported source view'},{status:400,headers:noStore})
  const source=await readWorkshopSource({
   actorId:userId,branch:params.get('branch')||'main',
   ...(kind==='directory'?{directory:params.get('path')||'app'}:{path:params.get('path')||'app/page.tsx'}),
  })
  return NextResponse.json({success:true,...source,policy:CODE_WORKSHOP_POLICY,
   writingConfigured:isCodeWorkshopWritable()},{headers:noStore})
 }catch(error){
  return NextResponse.json({error:error instanceof Error?error.message:'Source could not be read'},
   {status:400,headers:noStore})
 }
}

export async function POST(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return auth.response
 if(!request.headers.get('content-type')?.includes('application/json'))
  return NextResponse.json({error:'JSON submission required'},{status:415,headers:noStore})
 if(Number(request.headers.get('content-length')||0)>150000)
  return NextResponse.json({error:'Source request exceeds maximum length'},{status:413,headers:noStore})
 const body=await request.json().catch(()=>null)
 if(!body||typeof body!=='object'||Array.isArray(body))
  return NextResponse.json({error:'Valid source submission required'},{status:400,headers:noStore})
 if(body.action==='eight_native_visual_draft'){
  if(Object.keys(body).length!==2||typeof body.message!=='string'||body.message.length>160)
   return NextResponse.json({error:'Only an exact bounded visual draft request is accepted'},{status:400,headers:noStore})
  try{return NextResponse.json({success:true,result:await previewEightNativeVisualDraft(String(auth.session.user.id),body.message)},{headers:noStore})}
  catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Native visual draft unavailable'},{status:409,headers:noStore})}
 }
 if(body.action==='eight_native_recipe_review'){
  if(Object.keys(body).length!==2||typeof body.message!=='string'||body.message.length>160)
   return NextResponse.json({error:'Only a bounded native review request is accepted'},{status:400,headers:noStore})
  return NextResponse.json({success:true,result:nativeRecipeReview(body.message)},{headers:noStore})
 }
 if(['eight_discuss','eight_propose','eight_batch_propose'].includes(body.action))
  return NextResponse.json({error:'Weave-owned source generation is not commissioned. Source discovery, manual drafts and protected review remain available.'},{status:503,headers:noStore})
 try{
  const actorId=String(auth.session.user.id)
  let result:unknown
  if(body.action==='create_branch'){
   result=await createWorkshopBranch(actorId,String(body.confirmation||''))
  }else if(body.action==='save_file'){
   result=await commitWorkshopFile({
    actorId,branch:String(body.branch||''),path:String(body.path||''),
    content:body.content,expectedSha:typeof body.expectedSha==='string'?body.expectedSha:null,
    message:String(body.message||''),confirmation:String(body.confirmation||''),
   })
  }else if(body.action==='eight_clear'){
   result=await clearEightWorkshopConversation(actorId,body.revision,body.confirmation)
  }else if(body.action==='eight_discover'){
   result=await discoverEightWorkshopSource({actorId,branch:String(body.branch||'main'),query:body.query})
  }else if(body.action==='eight_discuss'){
   result=await discussEightWorkshop({actorId,branch:String(body.branch||''),path:String(body.path||''),expectedSha:typeof body.expectedSha==='string'?body.expectedSha:null,message:body.message,revision:body.revision,allowProvider:body.allowProvider===true})
  }else if(body.action==='eight_propose'){
   result=await proposeEightWorkshopEdit({actorId,branch:String(body.branch||''),path:String(body.path||''),expectedSha:typeof body.expectedSha==='string'?body.expectedSha:null,instruction:String(body.instruction||''),allowProvider:body.allowProvider===true})
  }else if(body.action==='eight_batch_propose'){
   result=await proposeEightWorkshopBatch({actorId,branch:String(body.branch||''),paths:body.paths,instruction:body.instruction,allowProvider:body.allowProvider===true})
  }else if(body.action==='eight_batch_save'){
   result=await commitEightWorkshopBatch({actorId,branch:String(body.branch||''),head:body.head,files:body.files,reviewProof:body.reviewProof,reviewedPaths:body.reviewedPaths,message:body.message,confirmation:body.confirmation})
  }else if(body.action==='eight_merge_review'){
   const number=Number(body.number),headSha=String(body.headSha||'')
   await assertEightWorkshopPull(actorId,String(body.branch||''),number,headSha)
   result=await mergeApprovedWorkPull({number,headSha,adminId:actorId,confirmation:String(body.confirmation||'')})
  }else if(body.action==='open_review'){
   result=await createWorkshopReview({
    actorId,branch:String(body.branch||''),title:String(body.title||''),
    summary:String(body.summary||''),confirmation:String(body.confirmation||''),
    workArea:body.workArea,
    attestations:Array.isArray(body.attestations)?body.attestations:[],
   })
  }else return NextResponse.json({error:'Unsupported Code Workshop action'},{status:400,headers:noStore})
  return NextResponse.json({success:true,result},{headers:noStore})
 }catch(error){
  console.error('[WEAVE Code Workshop] refused',error instanceof Error?error.message:'unknown')
  return NextResponse.json({error:error instanceof Error?error.message:'Code operation unavailable'},
   {status:409,headers:noStore})
 }
}
