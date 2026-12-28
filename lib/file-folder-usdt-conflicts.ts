import type { PoolClient,Pool } from 'pg'
type Db = Pick<PoolClient,'query'> | Pick<Pool,'query'>
const feeRelations = [
  ['pro_file_folder_activations','payment_tx_hash'],
  ['pro_file_number_verifications','payment_tx_hash'],
  ['weave_pro_regional_manager_activations','payment_tx_hash'],
  ['company_client_staff_offers','payment_reference'],
  ['weave_flame_coin_orders','bank_reference'],
] as const
/** The same TRON payment may not fund a retail purchase and another fee. */
export async function findUsdtFeeConflict(db:Db,hash:string):Promise<boolean>{
  for(const [table,column] of feeRelations){
    const found=await db.query('SELECT to_regclass($1) AS name',[table])
    if(!found.rows[0]?.name)continue
    const conflict=await db.query(`SELECT 1 FROM ${table} WHERE lower(trim(${column}))=$1 LIMIT 1`,[hash.toLowerCase()])
    if(conflict.rows.length)return true
  }
  return false
}
/** Caller holds a transaction. Keep this lock key shared with retail and TRX orders. */
export async function assertNoRetailUsdtClaim(db:Db,hash:string){
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['client-tron:'+hash.toLowerCase()])
  const found=await db.query("SELECT to_regclass('file_folder_purchases') AS name")
  if(found.rows[0]?.name){
    const existing=await db.query("SELECT 1 FROM file_folder_purchases WHERE payment_method IN ('trx','usdt') AND lower(trim(payment_reference))=$1 LIMIT 1",[hash.toLowerCase()])
    if(existing.rows.length)throw Error('This transaction is already recorded as a retail File Folder payment.')
  }
}
/** Fail before showing a receiving address if cross-rail proof checks cannot run. */
export async function usdtConflictSchemaReady(db:Db):Promise<boolean>{
  for(const [table,column] of feeRelations){
    const result=await db.query(`SELECT to_regclass($1) IS NULL OR COALESCE(has_column_privilege(a.attrelid,a.attnum,'SELECT'),false) AS ready
      FROM (SELECT 1) x LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=to_regclass($1) AND a.attname=$2 AND a.attnum>0 AND NOT a.attisdropped`,[table,column])
    if(result.rows[0]?.ready!==true)return false
  }
  return true
}
