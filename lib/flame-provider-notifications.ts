import {getPool} from '@/lib/db'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Accept only the server's exact purchase and owner, never submitted amounts or conversation text. */
export async function notifyFlameProviderPurchase(purchaseId:unknown,ownerId:string):Promise<void>{
 if(typeof purchaseId!=='string'||!uuid.test(purchaseId)||!uuid.test(ownerId))return
 try{
  // Receipt and inbox fanout are atomic; deleting an inbox card cannot rearm the event.
  // Receipt is written only if we found both the settled purchase and an active provider audience.
  await getPool().query(`
   WITH purchase AS MATERIALIZED (
    SELECT id,units FROM weave_flame_usage_purchases
    WHERE id=$1::uuid AND user_id=$2::uuid
   ), recipients AS MATERIALIZED (
    SELECT id FROM users WHERE role='admin' AND COALESCE(is_active,true)=true
   ), claim AS (
    INSERT INTO public.weave_flame_provider_purchase_notices(purchase_id)
    SELECT id FROM purchase WHERE EXISTS (SELECT 1 FROM recipients)
    ON CONFLICT(purchase_id) DO NOTHING
    RETURNING purchase_id
   )
   INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
   SELECT a.id,'company_activity_flame_usage_purchased','Flame usage purchase settled',
     'A prepaid Flame purchase added ' || p.units::text || ' usage units. No action is required.',
     'Weave Flame Provider','/admin/company-active-wallet?activity=' || p.id::text
   FROM claim c JOIN purchase p ON p.id=c.purchase_id CROSS JOIN recipients a
  `,[purchaseId,ownerId])
 }catch(error){
  // The committed checkout remains successful. Retrying the exact checkout or reading its exact receipt can retry only its notice.
  console.error('[Flame provider] Could not persist purchase notification',purchaseId,
   typeof error==='object'&&error!==null&&'code' in error?error.code:'unknown')
 }
}
