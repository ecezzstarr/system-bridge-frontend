import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {assertDeployableMain,inspectWindowsReleasePackage,startWindowsReleasePackage,windowsPackageBuildConfigured} from '@/lib/weave-github-release'
import {getReleaseWorkshopState,requestReleaseJob,cancelQueuedReleaseJob,fullReleaseSha,isWindowsReleaseHost} from '@/lib/weave-release-workshop'
export const dynamic='force-dynamic'

async function authorize(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return {error:NextResponse.json({error:'Login required'},{status:401})}
  if(user.role!=='admin')return {error:NextResponse.json({error:'Administrations only'},{status:403})}
  return {user}
}

export async function GET(request:NextRequest){
  const auth=await authorize(request)
  if(auth.error)return auth.error
  try{return NextResponse.json({success:true,windowsPackageBuildConfigured:isWindowsReleaseHost()&&windowsPackageBuildConfigured(),...await getReleaseWorkshopState()},{headers:{'Cache-Control':'private, no-store'}})}
  catch(error){console.error('[Release Workshop read]',error);return NextResponse.json({error:'Release state unavailable'},{status:500})}
}

export async function POST(request:NextRequest){
  const auth=await authorize(request)
  if(auth.error)return auth.error
  // Only the single active sovereign Administration may authorize
  // a GitHub-to-host production release, matching the GitHub merge workshop.
  const workshop=await requireWorkshopAuthorization(request)
  if(!workshop.authorized)return workshop.response
  try{
    if(!request.headers.get('content-type')?.includes('application/json'))
      return NextResponse.json({error:'JSON submission required'},{status:415})
    const body=await request.json()
    const action=body?.action
    if(isWindowsReleaseHost()){
      if(action!=='inspect_windows_package'&&action!=='build_windows_package')return NextResponse.json({error:'This Windows target uses a verified package handoff, not the Linux deploy queue.'},{status:409})
      if(!fullReleaseSha(body?.targetSha))return NextResponse.json({error:'Select an exact verified GitHub main SHA.'},{status:400})
      const target=body.targetSha.toLowerCase()
      const candidate=action==='build_windows_package'
        ?await startWindowsReleasePackage(target,body.confirmation)
        :await inspectWindowsReleasePackage(target)
      return NextResponse.json({success:true,candidate},{headers:{'Cache-Control':'private, no-store'}})
    }
    if(action==='cancel_queued'){
      if(body?.confirmation!=='CANCEL')
        return NextResponse.json({error:'Type CANCEL to abandon an unclaimed request'},{status:400})
      const job=await cancelQueuedReleaseJob(String(body?.jobId||''),auth.user!.id)
      return NextResponse.json({success:true,job},{headers:{'Cache-Control':'private, no-store'}})
    }
    if(action!=='deploy_latest'&&action!=='rollback')
      return NextResponse.json({error:'Only verified deployment or historical rollback is allowed'},{status:400})
    if(!fullReleaseSha(body?.targetSha))
      return NextResponse.json({error:'Select an exact 40-character release SHA from GitHub'},{status:400})
    if(action==='deploy_latest')await assertDeployableMain(String(body.targetSha).toLowerCase())
    const job=await requestReleaseJob({
      action,targetSha:String(body?.targetSha||'').toLowerCase(),userId:auth.user!.id,
      confirmation:String(body?.confirmation||''),
    })
    return NextResponse.json({success:true,job},{status:202,headers:{'Cache-Control':'private, no-store'}})
  }catch(error:any){
    console.error('[Release Workshop request]',error)
    return NextResponse.json({error:error?.message||'Release request rejected'},{status:400})
  }
}
