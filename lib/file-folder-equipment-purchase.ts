// Requires owner-installed
// optional UUID and unique index on orders; never creates or alters schema.
import { getPool } from '@/lib/db'
import { equipmentClass } from '@/lib/file-folder-equipment'
import { FLAME_USAGE_COST } from '@/lib/flame-usage-policy'
import { randomUUID } from 'node:crypto'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const decimal=/^(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/
const canonical=(v:string)=>v.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')
type PurchaseInput={clientId:string;fileNumber:string;itemKey:string;quantity:number;quotedPrice:string;requestId:string; ownerRole?:string}
export async function purchaseFileFolderEquipment(input:PurchaseInput){
 if(!uuid.test(input.clientId)||!uuid.test(input.requestId)||!input.fileNumber||!input.itemKey||!Number.isInteger(input.quantity)||input.quantity<1||input.quantity>25||typeof input.quotedPrice!=='string'||!decimal.test(input.quotedPrice))
  return {ok:false,status:400,error:'Review exact equipment and quoted price',purchaseState:'not_committed'} as const
 const ownerRole=input.ownerRole||'client'
 if(!['client','agent','bridger'].includes(ownerRole))return {ok:false,status:403,error:'Active owned File Folder required',purchaseState:'not_committed'} as const
 const db=await getPool().connect().catch(()=>null)
 if(!db)return {ok:false,status:503,error:'Purchase service unavailable. Reuse your original request.',purchaseState:'uncertain'} as const
 let committed=false
 const fail=async(status:number,error:string,purchaseState:'not_committed'|'uncertain'='not_committed')=>{await db.query('ROLLBACK');return {ok:false,status,error,purchaseState} as const}
 try{
  await db.query('BEGIN')
  // Independent owner check. The route must still authenticate the owner and
  // enforce its complete tier/activation and Flame confirmation rules.
  const owner=await db.query("SELECT f.id FROM client_file_folders f JOIN users u ON u.id=f.client_id WHERE f.client_id=$1::uuid AND f.file_number=$2 AND f.status='active' AND u.role=$3 AND COALESCE(u.is_active,true)=true",[input.clientId,input.fileNumber,ownerRole])
  if(owner.rows.length!==1)return await fail(403,'Active owned File Folder required','uncertain')
  if(ownerRole!=='client'){
   const pro=await db.query("SELECT p.user_id FROM weave_pro_regional_manager_activations p JOIN weave_pro_regional_manager_applications a ON a.user_id=p.user_id WHERE p.user_id=$1::uuid AND p.file_number=$2 AND p.source_role=$3 AND a.source_role=$3 AND a.status='approved_pending_verification' AND p.status='active' AND p.signed_at IS NOT NULL AND p.payment_verified_at IS NOT NULL AND p.verified_amount_usdt=680",[input.clientId,input.fileNumber,ownerRole])
   if(pro.rows.length!==1)return await fail(403,'Verified Pro Regional Manager activation required','uncertain')
  }
  // Same primary-wallet row lock as reserveWalletWithdrawal. Serializes every
  // debit/replay for this owner; do not lock/select other owners' wallets.
  const wallet=await db.query('SELECT id,balance_trx FROM wallets WHERE user_id=$1::uuid AND is_primary=true ORDER BY id FOR UPDATE',[input.clientId])
  if(wallet.rows.length!==1)return await fail(409,'Exactly one Main Client Wallet required','uncertain')
  const w=wallet.rows[0]
  const past=await db.query(`SELECT o.id,o.file_number,o.item_key,o.quantity,o.unit_price_flame_coin,o.total_price_flame_coin,o.wallet_balance_after,o.status,
    r.receipt_number, m.id AS usage_id, m.units AS usage_units FROM client_file_folder_item_orders o
    LEFT JOIN weave_receipts r ON r.user_id=o.client_id AND r.source='file_folder_build_market' AND r.source_id=o.id::text AND r.status='completed' AND r.amount=o.total_price_flame_coin AND r.kind='purchase'
    LEFT JOIN weave_flame_usage_movements m ON m.id=o.flame_usage_movement_id AND m.user_id=o.client_id AND m.kind='workshop_operation' AND m.status='used'
    WHERE o.client_id=$1::uuid AND o.purchase_request_id=$2::uuid`,[input.clientId,input.requestId])
  if(past.rows.length){
   const p=past.rows[0]
   if(past.rows.length!==1||!p.receipt_number||!p.usage_id||Number(p.usage_units)!==FLAME_USAGE_COST.workshop_operation||p.status!=='completed')return await fail(409,'Existing operation requires reconciliation; do not pay again','uncertain')
   if(p.file_number!==input.fileNumber||p.item_key!==input.itemKey||p.quantity!==input.quantity||canonical(String(p.unit_price_flame_coin))!==canonical(input.quotedPrice))return await fail(409,'Existing request differs from reviewed purchase','uncertain')
   await db.query('COMMIT');committed=true
   return {ok:true,replayed:true,orderId:String(p.id),receiptNumber:String(p.receipt_number),balanceAfter:String(p.wallet_balance_after),requestId:input.requestId} as const
  }
  const catalog=await db.query('SELECT item_key,name,category,build_effect,price_flame_coin FROM weave_file_folder_items WHERE item_key=$1 AND published=true',[input.itemKey])
  const item=catalog.rows[0]
  if(catalog.rows.length!==1||equipmentClass(item)==='included'||item.price_flame_coin===null||!decimal.test(String(item.price_flame_coin))||canonical(String(item.price_flame_coin))!==canonical(input.quotedPrice))
   return await fail(409,'Price or equipment availability changed; review again')
  // Exact numeric arithmetic in PostgreSQL. Reject malformed negative reserve.
  const debit=await db.query(`UPDATE wallets SET balance_trx=balance_trx-($1::numeric*$2::int),updated_at=NOW()
    WHERE id=$3::uuid AND balance_trx>=0
      AND NOT EXISTS(SELECT 1 FROM withdrawal_requests WHERE user_id=$4::uuid AND status='pending' AND (amount_trx IS NULL OR amount_trx<0))
      AND balance_trx-COALESCE((SELECT SUM(amount_trx) FROM withdrawal_requests WHERE user_id=$4::uuid AND status='pending'),0)>=($1::numeric*$2::int)
    RETURNING balance_trx,($1::numeric*$2::int) AS total`,[input.quotedPrice,input.quantity,w.id,input.clientId])
  if(debit.rows.length!==1)return await fail(409,'Insufficient unreserved wallet balance')
  const d=debit.rows[0]
  // This operation already consumes two workshop units in production.
  // Move the existing meter into the same transaction; never call
  // withFlameUsage a second time when integrating this special route.
  const unitCost=FLAME_USAGE_COST.workshop_operation
  const usage=await db.query('UPDATE weave_flame_usage_accounts SET units=units-$1,updated_at=NOW() WHERE user_id=$2::uuid AND units>=$1 RETURNING user_id',[unitCost,input.clientId])
  if(usage.rows.length!==1)return await fail(402,'Flame usage allowance exhausted')
  const usageId=randomUUID()
  await db.query("INSERT INTO weave_flame_usage_movements(id,user_id,kind,units,status,completed_at) VALUES($1::uuid,$2::uuid,'workshop_operation',$3,'used',NOW())",[usageId,input.clientId,unitCost])
  await db.query(`INSERT INTO client_file_folder_inventory(client_id,file_number,item_key,quantity,updated_at)
    VALUES($1::uuid,$2,$3,$4,NOW()) ON CONFLICT(client_id,item_key) DO UPDATE SET
    quantity=client_file_folder_inventory.quantity+EXCLUDED.quantity,file_number=EXCLUDED.file_number,updated_at=NOW()`,[input.clientId,input.fileNumber,input.itemKey,input.quantity])
  const order=await db.query(`INSERT INTO client_file_folder_item_orders
   (client_id,file_number,item_key,quantity,unit_price_flame_coin,total_price_flame_coin,wallet_balance_after,status,purchase_request_id,flame_usage_movement_id)
   VALUES($1::uuid,$2,$3,$4,$5::numeric,$6::numeric,$7::numeric,'completed',$8::uuid,$9::uuid) RETURNING id`,[input.clientId,input.fileNumber,input.itemKey,input.quantity,input.quotedPrice,d.total,d.balance_trx,input.requestId,usageId])
  const orderId=order.rows[0].id
  const receiptNumber='WEAVE-PUR-'+randomUUID().toUpperCase()
  const metadata=JSON.stringify({itemKey:input.itemKey,quantity:input.quantity,unitPrice:input.quotedPrice,balanceAfter:d.balance_trx,fileNumber:input.fileNumber,requestId:input.requestId})
  await db.query(`INSERT INTO weave_receipts(receipt_number,user_id,kind,source,source_id,amount,currency,status,description,metadata)
    VALUES($1,$2::uuid,'purchase','file_folder_build_market',$3,$4::numeric,'Flame Coin','completed',$5,$6::jsonb)`,[receiptNumber,input.clientId,orderId,d.total,input.quantity+' × '+item.name,metadata])
  await db.query('COMMIT');committed=true
  return {ok:true,replayed:false,orderId:String(orderId),receiptNumber,balanceAfter:String(d.balance_trx),requestId:input.requestId} as const
 }catch{
  if(!committed)await db.query('ROLLBACK').catch(()=>{})
  return {ok:false,status:503,error:'Purchase result uncertain; reuse the original reviewed request, never send a second payment',purchaseState:'uncertain'} as const
 }finally{db.release()}
}

/** Read only; caller first resolves the same authenticated active File Folder.
 * Not found never authorizes a new payment while the original request may be in flight. */
export async function readFileFolderPurchase(input:{clientId:string;fileNumber:string;requestId:string}){
 if(!uuid.test(input.clientId)||!uuid.test(input.requestId))return {state:'unavailable'} as const
 const result=await getPool().query(`SELECT o.id,r.receipt_number,o.wallet_balance_after
 FROM client_file_folder_item_orders o
 JOIN weave_receipts r ON r.user_id=o.client_id AND r.source='file_folder_build_market' AND r.source_id=o.id::text AND r.status='completed' AND r.amount=o.total_price_flame_coin AND r.kind='purchase'
 JOIN weave_flame_usage_movements m ON m.id=o.flame_usage_movement_id AND m.user_id=o.client_id AND m.kind='workshop_operation' AND m.status='used' AND m.units>0
 WHERE o.client_id=$1::uuid AND o.file_number=$2 AND o.purchase_request_id=$3::uuid AND o.status='completed'`,[input.clientId,input.fileNumber,input.requestId])
 if(result.rows.length!==1)return {state:'not_confirmed'} as const
 const row=result.rows[0]
 return {state:'committed',requestId:input.requestId,orderId:String(row.id),receiptNumber:String(row.receipt_number),balanceAfter:String(row.wallet_balance_after)} as const
}
