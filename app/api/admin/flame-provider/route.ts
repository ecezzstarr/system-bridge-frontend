import {NextRequest,NextResponse} from 'next/server'
import {flameTreasuryState} from '@/lib/flame-treasury'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {readFlameProviderRevenue,readFlameProviderActivities} from '@/lib/flame-provider-report'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization'}
const days=14
const recent=`NOW()-($1::int*INTERVAL '1 day')`

// Aggregates only, never personal Flame history, notes, prompts, user IDs,
// notifications from other inboxes, wallet balances or payment references.
export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers})
  if(user.role!=='admin')return NextResponse.json({error:'Administrations access required.'},{status:403,headers})
  const pool=getPool()
  async function aggregate(name:string,query:string,args:unknown[]){
    try{return (await pool.query(query,args)).rows[0]??null}
    catch(error){console.error('[Flame Provider overview]',name,(error as {code?:string})?.code??'unavailable');return null}
  }
  const observed=new Date()
  const [usage,prepaid,inbox,revenue,activities,settlement]=await Promise.all([
    aggregate('usage',`SELECT COUNT(*) FILTER (WHERE status='used' AND completed_at BETWEEN ${recent} AND NOW())::text AS completed,
      COALESCE(SUM(units) FILTER (WHERE status='used' AND completed_at BETWEEN ${recent} AND NOW()),0)::text AS used_units,
      COALESCE(SUM(units) FILTER (WHERE status='released' AND completed_at BETWEEN ${recent} AND NOW()),0)::text AS released_units,
      COALESCE(SUM(units) FILTER (WHERE status='reserved'),0)::text AS reserved_units
      FROM weave_flame_usage_movements`,[days]),
    aggregate('prepaid',`SELECT COUNT(*)::text AS purchases,
      COALESCE(SUM(units),0)::text AS purchased_units FROM weave_flame_usage_purchases
      WHERE created_at BETWEEN ${recent} AND NOW()`,[days]),
    aggregate('inbox',`SELECT COUNT(*)::text AS unread FROM notifications WHERE user_id=$1::uuid AND is_read=false`,[user.id]),
    readFlameProviderRevenue(pool,days,observed).catch(()=>null),
    readFlameProviderActivities(pool,days,observed).catch(()=>null),
    flameTreasuryState(pool),
  ])
  return NextResponse.json({days,usage,prepaid,inbox,revenue,activities,settlement},{headers})
}
