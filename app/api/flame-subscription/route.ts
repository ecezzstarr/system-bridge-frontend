import {NextRequest,NextResponse} from 'next/server'
import {getPool} from '@/lib/db'
import {flameTreasuryState} from '@/lib/flame-treasury'
import {getAuthUser} from '@/lib/auth-api'
import {buyFlamePack,flamePlanQuotes,flameUsageStatus,readFlamePurchase,readRecentFlamePurchases,flameWalletBalance} from '@/lib/flame-usage'
import {notifyFlameProviderPurchase} from '@/lib/flame-provider-notifications'
export const dynamic='force-dynamic'
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Active WEAVE login required'},401)
 try{
  const subscription=await flameUsageStatus(user.id,user.role)
  const requestId=request.nextUrl.searchParams.get('requestId')
  if(requestId){
   const purchase=await readFlamePurchase(user.id,requestId)
   if(purchase&&user.role!=='admin')await notifyFlameProviderPurchase(purchase.id,user.id)
   return reply({purchase,subscription})
  }
  const [walletBalance,purchases]=await Promise.all([flameWalletBalance(user.id).catch(()=>null),readRecentFlamePurchases(user.id).catch(()=>null)])
  let quoteError:string|null=null
  const settlementReady=user.role==='admin'||await flameTreasuryState(getPool())==='ready'
  const quotes=user.role==='admin'||!settlementReady?[]:await flamePlanQuotes().catch(()=>{quoteError='Live USD valuation unavailable. Your usage balance is available; refresh to retry checkout.';return []})
  return reply({subscription,quotes,quoteError,walletBalance,settlementReady,purchases})
 }catch{return reply({error:'Flame subscription is unavailable'},503)}
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Active WEAVE login required'},401)
 if(user.role==='admin')return reply({error:'Administrations is exempt'},403)
 const body=await request.json().catch(()=>null)
 if(body?.confirmation!=='BUY FLAME USAGE')return reply({error:'Explicit purchase confirmation required'},400)
 try{
  const result=await buyFlamePack(user.id,user.role,String(body.requestId||''),String(body.planId||''),Number(body.expectedUsdCents),Number(body.maxAmountTrx))
  await notifyFlameProviderPurchase(result.purchase.id,user.id)
  return reply({...result,purchase:await readFlamePurchase(user.id,String(body.requestId||''))||result.purchase,subscription:await flameUsageStatus(user.id,user.role),walletBalance:await flameWalletBalance(user.id).catch(()=>null)})
 }catch(e){const message=e instanceof Error?e.message:'';const known=/^(Price or exchange|Insufficient|Subscription settlement|Company settlement|Live USD|Valid purchase|Invalid Flame plan|Purchase reference)/.test(message);if(!known)console.error('[Flame subscription] purchase failed',e);return reply({error:known?message:'Purchase not confirmed. Retry the same purchase reference.',code:known?'PURCHASE_REJECTED':'PURCHASE_UNCONFIRMED'},known?409:503)}
}
