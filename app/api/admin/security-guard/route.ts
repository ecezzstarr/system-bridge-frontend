import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {readSecurityGuard} from '@/lib/security-guard-server'
import {readSecurityGuardWatchStatus} from '@/lib/security-guard-monitor'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization, Cookie'}
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers})

export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Sign in required.'},401)
 if(user.role!=='admin')return reply({error:'Administrations access required.'},403)
 const checks=await readSecurityGuard()
 const watch=await readSecurityGuardWatchStatus()
 return reply({observedAt:new Date().toISOString(),checks,watch})
}
