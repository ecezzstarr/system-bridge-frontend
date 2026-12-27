import { getPool } from '@/lib/db'

/** Read-only check under the actual runtime role and search_path, never owner DDL. */
export async function fileFolderCheckoutReady(db = getPool()): Promise<boolean> {
  const result = await db.query(`
    WITH required(rel, cols, privilege) AS (VALUES
      ('file_folder_purchases',ARRAY['id','file_number','client_id','buyer_name','buyer_email','buyer_phone','amount_trx','file_folder_tier','payment_method','payment_reference','status','created_at','confirmed_at','confirmed_by','bridge_code','provider_key','provider_name','flame_name','flame_external_id','bridger_id','movement_code','amount_ngn','payment_verified_at'],'SELECT'),
      ('file_folder_purchases',ARRAY['file_number','client_id','buyer_name','buyer_email','buyer_phone','amount_trx','file_folder_tier','payment_method','payment_reference','status','bridge_code','provider_key','provider_name','flame_name','flame_external_id','bridger_id','movement_code','amount_ngn'],'INSERT'),
      ('file_folder_purchases',ARRAY['file_number','client_id','status','confirmed_at','confirmed_by'],'UPDATE'),
      ('public_file_folder_purchase_access',ARRAY['purchase_id','token_hash','created_at'],'SELECT'),
      ('public_file_folder_purchase_access',ARRAY['purchase_id','token_hash'],'INSERT'),
      ('client_file_folders',ARRAY['id','client_id','file_number','client_name','workshop_type','status','created_at','updated_at','claimed_at'],'SELECT'),
      ('client_file_folders',ARRAY['client_id','file_number','client_name','workshop_type','status','claimed_at'],'INSERT'),
      ('client_file_folders',ARRAY['client_id','client_name','workshop_type','status','updated_at','claimed_at'],'UPDATE'),
      ('file_folders',ARRAY['id','file_number','bridger_id','client_id','identity_data','status','created_at','registered_at','updated_at'],'SELECT'),
      ('file_folders',ARRAY['file_number','bridger_id','identity_data','status'],'INSERT'),
      ('file_folders',ARRAY['client_id','status','registered_at','updated_at'],'UPDATE'),
      ('deposits',ARRAY['id','method','receipt_data','status'],'SELECT'),
      ('weave_receipts',ARRAY['id','receipt_number','user_id','kind','source','source_id','amount','currency','status','description','metadata','created_at'],'SELECT'),
      ('weave_receipts',ARRAY['receipt_number','user_id','kind','source','source_id','amount','currency','status','description','metadata'],'INSERT'),
      ('notifications',ARRAY['user_id','type','link'],'SELECT'),
      ('notifications',ARRAY['user_id','type','title','content','from_user_id','from_user_name','link'],'INSERT'),
      ('client_system_workshops',ARRAY['id','client_id','file_number','workshop_type','title','description','created_at','updated_at'],'SELECT'),
      ('client_system_workshops',ARRAY['client_id','file_number','workshop_type','title','description'],'INSERT'),
      ('client_system_workshops',ARRAY['file_number','updated_at'],'UPDATE'),
      ('client_vaults',ARRAY['client_id','balance','currency','updated_at'],'SELECT'),
      ('client_vaults',ARRAY['client_id','balance','currency'],'INSERT'),
      ('client_vaults',ARRAY['currency','updated_at'],'UPDATE'),
      ('client_sibling_funds_wallets',ARRAY['client_id','balance_flame_coin','balance_trx','balance_usdt','updated_at'],'SELECT'),
      ('client_sibling_funds_wallets',ARRAY['client_id','balance_flame_coin','balance_trx','balance_usdt'],'INSERT'),
      ('client_sibling_funds_wallets',ARRAY['updated_at'],'UPDATE'),
      ('company_client_staff_offers',ARRAY['id','file_number','token_hash','candidate_name','candidate_phone','candidate_email','status','client_id','ticket_amount_usdt','applicant_contribution_usdt','proposed_personal_loan_usdt','folder_tier','receipt_number','appointment_approved_at','registration_token_expires_at'],'SELECT')
    ), columns_required AS (
      SELECT rel,to_regclass(rel) AS oid,col,privilege FROM required CROSS JOIN LATERAL unnest(cols) AS col
    )
    SELECT COALESCE(bool_and(COALESCE(has_column_privilege(a.attrelid,a.attnum,privilege),false)
       AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c WHERE c.oid=columns_required.oid AND c.relrowsecurity)),false)
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass('file_folder_purchases') AND attname='file_number' AND NOT attnotnull)
      AS ready FROM columns_required LEFT JOIN pg_catalog.pg_attribute a
      ON a.attrelid=columns_required.oid AND a.attname=columns_required.col AND a.attnum>0 AND NOT a.attisdropped
  `)
  return result.rows[0]?.ready === true
}
