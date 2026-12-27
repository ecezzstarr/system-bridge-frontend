/** Read-only attribution from recorded crossings and verified purchases.
 * A source label is not proof that OpenAI endorsed or originated a purchase. */
export type ReferralQuery={query:(text:string,values?:any[])=>Promise<{rows:any[]}>}
export async function readFileFolderReferralExpiry(db:ReferralQuery,code:string){
 const {rows}=await db.query(`SELECT expires_at FROM chatgpt_bridge_sessions
  WHERE code=$1 AND expires_at>now() LIMIT 1`,[code])
 return rows[0]?.expires_at?new Date(rows[0].expires_at).toISOString():null
}
export async function getRecordedChatGptMonthlySales(db:ReferralQuery,now=new Date()){
 const {rows:[r]}=await db.query(`WITH clock AS (
   SELECT date_trunc('month',timezone('Africa/Lagos',$1::timestamptz)) AT TIME ZONE 'Africa/Lagos' AS starts_at,
      (date_trunc('month',timezone('Africa/Lagos',$1::timestamptz))+interval '1 month') AT TIME ZONE 'Africa/Lagos' AS ends_at,
      to_char(timezone('Africa/Lagos',$1::timestamptz),'YYYY-MM') AS month
  ), crossings AS (
   SELECT b.code,b.created_at,b.opened_at FROM chatgpt_bridge_sessions b
   WHERE b.source IN ('chatgpt','chatgpt-plugin') AND b.provider_key='openai'
  ), purchases AS (
   SELECT p.id,p.file_number,p.status,p.created_at,p.confirmed_at
   FROM file_folder_purchases p JOIN crossings b ON b.code=p.bridge_code
   WHERE p.provider_key='openai'
  ) SELECT clock.month,
    (SELECT count(*)::int FROM crossings WHERE created_at>=clock.starts_at AND created_at<clock.ends_at) AS referrals_created,
    (SELECT count(*)::int FROM crossings WHERE opened_at>=clock.starts_at AND opened_at<clock.ends_at) AS referrals_opened,
    (SELECT count(*)::int FROM purchases WHERE created_at>=clock.starts_at AND created_at<clock.ends_at) AS proofs_submitted,
    (SELECT count(*)::int FROM purchases WHERE status='pending_admin_confirmation') AS proofs_awaiting_verification,
    (SELECT count(*)::int FROM purchases WHERE status='confirmed' AND file_number IS NOT NULL AND confirmed_at>=clock.starts_at AND confirmed_at<clock.ends_at) AS confirmed_purchases,
    (SELECT count(DISTINCT file_number)::int FROM purchases WHERE status='confirmed' AND file_number IS NOT NULL AND confirmed_at>=clock.starts_at AND confirmed_at<clock.ends_at) AS issued_folders
  FROM clock`,[now.toISOString()])
 if(!r||typeof r.month!=='string')throw Error('Monthly attribution unavailable')
 return {month:r.month,referralsCreated:Number(r.referrals_created),referralsOpened:Number(r.referrals_opened),proofsSubmitted:Number(r.proofs_submitted),proofsAwaitingVerification:Number(r.proofs_awaiting_verification),confirmedPurchases:Number(r.confirmed_purchases),issuedFolders:Number(r.issued_folders)}
}
