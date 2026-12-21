import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {inspectRecoveryDatabase,type RecoveryCheck} from '@/lib/recovery-cockpit'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization'}
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers})

export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Sign in required.'},401)
 if(user.role!=='admin')return reply({error:'Administrations access required.'},403)
 const release=process.env.WEAVE_RELEASE_SHA
 const app:RecoveryCheck={id:'app',label:'Application response',status:'passed',
  detail:'This authenticated application route responded. This does not verify public HTTPS, the Windows host, or any background worker.'}
 const checks=await inspectRecoveryDatabase((text,values)=>{
  const query={text,values,query_timeout:2500}
  return getPool().query(query)
 })
 return reply({observedAt:new Date().toISOString(),...(/^[a-f0-9]{40}$/i.test(release||'')?{activeRelease:release}:{}),checks:[app,...checks]})
}
