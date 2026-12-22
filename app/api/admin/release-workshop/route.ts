import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {assertDeployableMain,inspectWindowsReleasePackage,startWindowsReleasePackage,windowsPackageBuildConfigured} from '@/lib/weave-github-release'
import {getReleaseWorkshopState,requestReleaseJob,cancelQueuedReleaseJob,fullReleaseSha,isWindowsReleaseHost} from '@/lib/weave-release-workshop'
import {approveWindowsRelease,beginWindowsCutover,cancelWindowsApproval,readWindowsReleaseApprovals,recordWindowsRestore,reconcileWindowsLiveApproval,
  verifyWindowsCutover,windowsReleaseLedgerConfigured} from '@/lib/weave-windows-release'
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
  try{
    const state=await getReleaseWorkshopState()
    const windowsLedger=windowsReleaseLedgerConfigured()
    const jobs=windowsLedger?await readWindowsReleaseApprovals():state.jobs
    return NextResponse.json({success:true,windowsPackageBuildConfigured:isWindowsReleaseHost()&&windowsPackageBuildConfigured(),
      ...state,jobs,windowsLedger},{headers:{'Cache-Control':'private, no-store'}})
  }
  catch(error){console.error('[Release Workshop read]',error);return NextResponse.json({error:'Release state unavailable'},{status:500})}
}

export async function POST(request:NextRequest){
  const auth=await authorize(request)
  if(auth.error)return auth.error
  // Only the single active sovereign Administration may authorize
  // a GitHub-to-host production release, matching the GitHub merge workshop.
  const workshop=await requireWorkshopAuthorization(request)
  if(!workshop.authorized)return workshop.response
  if(String(workshop.session.user.id)!==String(auth.user!.id))
    return NextResponse.json({error:'Appointed release operator must match the signed-in account'},{status:403})
  try{
    if(!request.headers.get('content-type')?.includes('application/json'))
      return NextResponse.json({error:'JSON submission required'},{status:415})
    const body=await request.json()
    const action=body?.action
    if(isWindowsReleaseHost()){
      const operator=auth.user!.id
      const input={jobId:body?.jobId,operator,confirmation:body?.confirmation}
      const operation=action==='approve_windows_release'
        ?()=>approveWindowsRelease({sha:body?.targetSha,operator,confirmation:body?.confirmation})
        :action==='begin_windows_cutover'?()=>beginWindowsCutover(input)
        :action==='verify_windows_cutover'?()=>verifyWindowsCutover(input)
        :action==='reconcile_windows_live'?()=>reconcileWindowsLiveApproval({...input,targetSha:body?.targetSha})
        :action==='cancel_windows_approval'?()=>cancelWindowsApproval(input)
        :action==='record_windows_restore'?()=>recordWindowsRestore(input)
        :null
      if(operation){
        const job=await operation()
        return NextResponse.json({success:true,job},{headers:{'Cache-Control':'private, no-store'}})
      }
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
