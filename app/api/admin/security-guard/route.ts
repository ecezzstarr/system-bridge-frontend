import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {inspectSecurityGuard} from '@/lib/security-guard'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization, Cookie'}
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers})

export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Sign in required.'},401)
 if(user.role!=='admin')return reply({error:'Administrations access required.'},403)
 // Existing pooled role only; use a single read-only transaction, per-query
 // PostgreSQL deadlines and rollback in all cases. No scope supplied by caller.
 const checks=await inspectSecurityGuard(async text=>{
  const client=await getPool().connect()
  let discard=false
  try{
   await client.query('BEGIN READ ONLY')
   await client.query("SET LOCAL statement_timeout = '1500ms'")
   await client.query("SET LOCAL lock_timeout = '500ms'")
   const config={text,query_timeout:2500}
   const result=await client.query(config)
   await client.query('ROLLBACK')
   return result
  }catch(error){
   try{await client.query('ROLLBACK')}catch{discard=true}
   throw error
  }finally{
   client.release(discard)
  }
 })
 return reply({observedAt:new Date().toISOString(),checks})
}
