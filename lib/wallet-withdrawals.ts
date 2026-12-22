import { getPool } from '@/lib/db'
import { ensureWeaveReceiptSchema } from '@/lib/weave-receipts'
import { randomUUID } from 'node:crypto'

type ReservationInput={
 userId:string; amountTrx:number; method:'tron'|'opay'; walletAddress:string; reference:string;
 amountNgn?:number; payoutDetails?:string; receiptMetadata:Record<string,unknown>
}
export async function reserveWalletWithdrawal(input:ReservationInput){
 if(!Number.isFinite(input.amountTrx)||input.amountTrx<10||!Number.isSafeInteger(Math.round(input.amountTrx*1e6))
   ||Math.abs(Math.round(input.amountTrx*1e6)-input.amountTrx*1e6)>0.000001)
   return {ok:false as const,status:400,error:'Enter a valid amount with up to six decimal places.'}
 try{await ensureWeaveReceiptSchema()}catch{return {ok:false as const,status:503,error:'Withdrawal receipt service is unavailable.'}}
 const client=await getPool().connect().catch(()=>null)
 if(!client)return {ok:false as const,status:503,error:'Withdrawal database unavailable.'}
 try{
  await client.query('BEGIN')
  // Same primary wallet lock as ordinary debits and approval. No arbitrary wallet.
  const w=await client.query('SELECT id,balance_trx FROM wallets WHERE user_id=$1::uuid AND is_primary=true ORDER BY id FOR UPDATE',[input.userId])
  if(w.rows.length!==1){await client.query('ROLLBACK');return {ok:false as const,status:409,error:'Exactly one primary wallet is required.'}}
  const currentBalance=Number(w.rows[0].balance_trx)
  const reservation=await client.query(`SELECT COALESCE(SUM(amount_trx),0)::numeric AS reserved,
      ($2::numeric-COALESCE(SUM(amount_trx),0)) >= $3::numeric AS sufficient
      FROM withdrawal_requests WHERE user_id=$1::uuid AND status='pending'`,
    [input.userId,w.rows[0].balance_trx,input.amountTrx])
  const reserved=Number(reservation.rows[0]?.reserved)
  if(!Number.isFinite(currentBalance)||!Number.isFinite(reserved)||reserved<0||reservation.rows[0]?.sufficient!==true){
   await client.query('ROLLBACK')
   return {ok:false as const,status:409,error:'Available balance is reserved or insufficient.',balance:currentBalance,reserved}
  }
  const request=await client.query(`INSERT INTO withdrawal_requests
    (user_id,amount_trx,wallet_address,status,admin_note,method,payout_details,amount_ngn,created_at,updated_at)
    VALUES($1::uuid,$2,$3,'pending',$4,$5,$6,$7,NOW(),NOW()) RETURNING id`,
    [input.userId,input.amountTrx,input.walletAddress,input.reference,input.method,input.payoutDetails||null,input.amountNgn??null])
  if(request.rowCount!==1)throw Error('Withdrawal request was not recorded')
  const id=String(request.rows[0].id)
  // Request and its receipt are atomic. Pending never means external payout.
  const receipt=await client.query(`INSERT INTO weave_receipts(receipt_number,user_id,kind,source,source_id,amount,currency,status,description,metadata)
    VALUES($1,$2::uuid,'withdrawal',$3,$4,$5,'TRX','pending',$6,$7::jsonb) RETURNING *`,
    ['WEAVE-WDR-'+randomUUID().toUpperCase(),input.userId,input.method==='tron'?'wallet_tron_withdrawal':'wallet_opay_withdrawal',
     id,input.amountTrx,input.method==='tron'?'External TRON withdrawal request':'OPay withdrawal request',JSON.stringify({...input.receiptMetadata,reference:input.reference,withdrawalId:id})])
  if(receipt.rowCount!==1)throw Error('Withdrawal receipt was not recorded')
  await client.query('COMMIT')
  return {ok:true as const,id,receipt:receipt.rows[0],availableBalance:Math.round((currentBalance-reserved-input.amountTrx)*1e6)/1e6}
 }catch(error){
  await client.query('ROLLBACK').catch(()=>{})
  console.error('[withdrawal reserve] failed',typeof error==='object'&&error!==null&&'code' in error?error.code:'unknown')
  return {ok:false as const,status:500,error:'Withdrawal request and receipt could not be reserved.'}
 }finally{client.release()}
}
