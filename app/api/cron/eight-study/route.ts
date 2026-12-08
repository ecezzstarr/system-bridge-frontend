import {NextRequest,NextResponse} from 'next/server'
import {hasWeaveSchedulerAuthority} from '@/lib/weave-scheduler-auth'
import {runEightStudy} from '@/lib/eight-study'

export const dynamic='force-dynamic'
export const maxDuration=60
const headers={'Cache-Control':'private, no-store'}

export async function GET(request:NextRequest){
  if(!await hasWeaveSchedulerAuthority(request,{
    workflowPath:'.github/workflows/weave-eight-study.yml', allowSharedSecret:false,
  }))return NextResponse.json({error:'Unauthorized Eight study scheduler'},{status:401,headers})
  try{
    return NextResponse.json(await runEightStudy(),{headers})
  }catch(error){
    console.error('[Eight Study] Could not record scheduled brief', error)
    return NextResponse.json({error:'Eight could not record this study.'},{status:503,headers})
  }
}
