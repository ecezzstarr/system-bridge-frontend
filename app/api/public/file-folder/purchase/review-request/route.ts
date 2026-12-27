import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getPool } from '@/lib/db'
import { notifyAdministrationsActivity } from '@/lib/administrations-activity-notifications'
import { trustedMutationOrigin } from '@/lib/request-origin'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const tokenFormat=/^[A-Za-z0-9_-]{43}$/
export async function POST(request:NextRequest){
 if(!trustedMutationOrigin(request))return NextResponse.json({error:'Open the original Weave checkout to request review.'},{status:403,headers})
 const raw=await request.json().catch(()=>null)
 const id=typeof raw?.purchaseId==='string'?raw.purchaseId:''
 const token=typeof raw?.accessToken==='string'?raw.accessToken:''
 if(!uuid.test(id)||!tokenFormat.test(token))return NextResponse.json({error:'The original purchase and private return key are required.'},{status:400,headers})
 try{
  const digest=createHash('sha256').update(token).digest('hex')
  // Read only the bound purchase status, with no buyer contact details,
  // amount, proof hash, or private return token in the notification.
  const config={text:`SELECT p.id,p.status FROM public_file_folder_purchase_access a
    JOIN file_folder_purchases p ON p.id=a.purchase_id WHERE a.purchase_id=$1::uuid AND a.token_hash=$2
    AND p.payment_method IN ('trx','usdt') AND p.payment_reference ~* '^[0-9a-f]{64}$' LIMIT 1`,values:[id,digest],query_timeout:2000}
  const {rows:[purchase]}=await getPool().query(config)
  if(!purchase)return NextResponse.json({error:'Purchase access denied. Reopen your original checkout.'},{status:403,headers})
  if(!['pending_payment','pending_admin_confirmation','rejected'].includes(purchase.status))
   return NextResponse.json({error:'This purchase is not awaiting review. Refresh your original checkout for its current status.'},{status:409,headers})
  const recorded=await notifyAdministrationsActivity({
   event:'file_folder_review_request',eventId:String(purchase.id),
   title:'File Folder receipt holder requested review',
   content:'An authorized receipt holder asked for assistance. Check the current purchase and manual verification status before any action. This is not another payment or an approval.',
   adminPath:'/admin/control-center?section=bridge',actorName:'File Folder support'
  })
  if(!recorded)return NextResponse.json({error:'Review request not confirmed. Keep the original proof and try again later; do not pay again.'},{status:503,headers})
  return NextResponse.json({success:true,message:'Review request recorded in the Administrations inbox. Keep your original proof; do not make another payment.'},{headers})
 }catch{
  return NextResponse.json({error:'Review request unavailable. Keep your original transaction proof and try again later.'},{status:503,headers})
 }
}
