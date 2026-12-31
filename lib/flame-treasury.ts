/** An explicit, deployment-approved company settlement destination. Never select
 * an arbitrary Administration, infer eligibility from balance, or create a wallet. */
export const LEGACY_FLAME_TREASURY='be4f0618-d666-4e13-ae8f-13c986784ff7'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Query={query:(text:string,args?:any[])=>Promise<{rows:any[]}>}
export type FlameTreasuryState='ready'|'configuration_invalid'|'identity_unavailable'|'primary_wallet_unavailable'|'check_unavailable'
export function flameTreasuryId(){
 const configured=process.env.FLAME_TREASURY_USER_ID
 const candidate=configured===undefined?LEGACY_FLAME_TREASURY:configured.trim()
 return uuid.test(candidate)?candidate.toLowerCase():null
}
export async function flameTreasuryState(db:Query):Promise<FlameTreasuryState>{
 const treasury=flameTreasuryId()
 if(!treasury)return 'configuration_invalid'
 try{
  const {rows}=await db.query(`SELECT role,is_active,
   (SELECT count(*)::int FROM wallets WHERE user_id=$1::uuid AND is_primary=true AND balance_trx IS NOT NULL) AS usable,
   (SELECT count(*)::int FROM wallets WHERE user_id=$1::uuid AND is_primary=true) AS primary_count
   FROM users WHERE id=$1::uuid`,[treasury])
  if(rows.length!==1||rows[0].role!=='admin'||rows[0].is_active!==true)return 'identity_unavailable'
  return Number(rows[0].usable)===1&&Number(rows[0].primary_count)===1?'ready':'primary_wallet_unavailable'
 }catch{return 'check_unavailable'}
}
