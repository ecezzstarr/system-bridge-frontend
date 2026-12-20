import type { PoolClient } from 'pg'
import { ngnToTrxUnits } from '@/lib/flame-coin'
import { validBridgingPrice } from '@/lib/hope-bridging-policy'
import type { TrxPaymentRate } from '@/lib/trx-payment'

/** Called within the already locked job transaction, only after Forensics authorization. */
export async function creditBridgerForConnection(client:PoolClient, job:{id:string;bridger_id:string;price_ngn:number}, forensicId:string, quote:TrxPaymentRate) {
  const price=Number(job.price_ngn)
  const rate=Number(quote.rateNgnPerTrx)
  if(quote.source!=='live'||!validBridgingPrice(price)||!Number.isFinite(rate)||rate<=0)throw Error('Bridging price or live TRX/NGN conversion rate is unavailable.')
  const amount=ngnToTrxUnits(price,rate)
  if(!Number.isFinite(amount)||amount<=0)throw Error('Bridging credit cannot be calculated.')
  const sourceKey='hope:bridging:'+job.id
  const {rows:wallets}=await client.query(`SELECT id,balance_trx FROM wallets WHERE user_id=$1::uuid
    AND is_primary=true FOR UPDATE`,[job.bridger_id])
  if(wallets.length!==1)throw Error('The Bridger must have one primary wallet before credit.')
  const wallet=wallets[0],before=Number(wallet.balance_trx)
  if(!Number.isFinite(before)||before<0)throw Error('The Bridger wallet balance requires reconciliation.')
  const {rows:existing}=await client.query(`SELECT id FROM ledger_entries WHERE user_id=$1::uuid
    AND metadata->>'source_key'=$2 LIMIT 1`,[job.bridger_id,sourceKey])
  if(existing.length)throw Error('This Bridging credit already exists; reconcile the job rather than crediting again.')
  const {rows:updated}=await client.query(`UPDATE wallets SET balance_trx=balance_trx+$1,updated_at=now()
    WHERE id=$2::uuid RETURNING balance_trx`,[amount,wallet.id])
  const after=Number(updated[0]?.balance_trx)
  if(updated.length!==1||!Number.isFinite(after)||Math.abs(after-before-amount)>0.000002)throw Error('Bridging wallet credit did not reconcile.')
  const {rows:ledger}=await client.query(`INSERT INTO ledger_entries
    (id,user_id,entry_type,amount,currency,description,balance_before,balance_after,metadata,created_at)
    VALUES(gen_random_uuid(),$1::uuid,'earning',$2,'TRX',$3,$4,$5,$6::jsonb,now()) RETURNING id`,
    [job.bridger_id,amount,'Hope Bridging · ₦'+price.toLocaleString('en-NG'),before,after,
     JSON.stringify({commerce_type:'hope_bridging',source_key:sourceKey,job_id:job.id,amount_ngn:price,
       rate_ngn_per_trx:rate,rate_ngn_per_flame_coin:rate,rate_source:quote.source,credited_by:forensicId})])
  if(ledger.length!==1)throw Error('Bridging ledger credit did not persist.')
  const {rowCount}=await client.query(`UPDATE bridger_profiles SET total_earnings=COALESCE(total_earnings,0)+$1,updated_at=now()
    WHERE user_id=$2::uuid`,[amount,job.bridger_id])
  if(rowCount!==1)throw Error('Bridger earnings profile requires reconciliation.')
  return {amount,rate,rateSource:quote.source,ledgerId:String(ledger[0].id),reference:sourceKey}
}
