/** Read-only participant wallet history. Original request status and actual ledger
 * evidence are separate; no current exchange rate is presented as historical USD. */
import { displayCurrencyName } from './flame-coin'
export const walletHistoryKinds=['deposit','withdrawal','activity'] as const
export type WalletHistoryKind=typeof walletHistoryKinds[number]
export type WalletHistoryEntry={
  checkout_unknown?:boolean; limited?:boolean; id:string; created_at:string; updated_at?:string|null; verified_at?:string|null;
  status?:string|null; method?:string|null; currency?:string|null; amount_trx?:string|null;
  original_amount?:string|null; reference?:string|null; credit_count?:number|string|null;
  credited_amount?:number|string|null; last_credit_at?:string|null; manual_credit?:boolean;
  refund_event?:boolean; failure_event?:boolean; events?:{id:string;description:string|null;amount:string;currency:string;created_at:string}[];
  purchase_id?:string|null;purchase_usd_cents?:string|null;purchase_units?:string|null;
  entry_type?:string; amount?:number|string|null; description?:string|null;
  balance_before?:number|string|null; balance_after?:number|string|null; transaction_id?:string|null;
}
export function isWalletHistoryKind(value:string):value is WalletHistoryKind{
  return (walletHistoryKinds as readonly string[]).includes(value)
}
export function walletHistoryStatus(kind:WalletHistoryKind,row:WalletHistoryEntry){
  if(kind==='activity')return Number(row.amount)===0?'Recorded event':'Ledger entry'
  const status=String(row.status||'').toLowerCase()
  if(kind==='withdrawal'){
    if(status==='pending')return 'Awaiting approval'
    if(status==='approved')return 'Approved · payout not independently confirmed'
    if(status==='rejected')return 'Rejected'
    if(status==='sent'||status==='completed'||status==='paid')return 'Recorded as '+status
    return status?'Recorded as '+status:'Status unavailable'
  }
  if(row.limited)return 'Request '+(status||'recorded')+' · credit unverified'
  if(row.refund_event)return 'Refund event · review required'
  if(Number(row.credit_count)>0){
    if(status!=='approved'||Number(row.credit_count)>1)return 'Credit recorded · review required'
    if(row.manual_credit)return row.verified_at?'Administrations credited · Paystack proof reconciled':'Administrations credited · provider proof pending'
    if(row.method==='paystack'&&row.verified_at)return 'Paystack verified · wallet credited'
    if(row.method==='paystack')return 'Wallet credited · provider proof pending'
    return 'Wallet credited'
  }
  if(status==='approved')return 'Approved · linked credit not found'
  if(status==='rejected')return row.failure_event?'Payment failure recorded':'Rejected · no linked credit'
  if(status==='pending'&&row.checkout_unknown)return 'Checkout unconfirmed · check payment before retrying'
  if(status==='pending')return row.method==='paystack'?'Awaiting Paystack verification':'Awaiting verification'
  return status?'Recorded as '+status:'Status unavailable'
}
export function walletHistoryAmount(value:unknown,currency:string){
  if(value===null||value===undefined||value==='')return 'Not recorded'
  const amount=Number(value)
  if(!Number.isFinite(amount))return 'Not recorded'
  currency=displayCurrencyName(currency)
  return (currency==='NGN'?'₦':currency==='USD'?'$':'')+amount.toLocaleString(undefined,{maximumFractionDigits:currency==='NGN'||currency==='USD'?2:8,minimumFractionDigits:currency==='NGN'||currency==='USD'?2:0})+(currency==='NGN'||currency==='USD'?'':' '+currency)
}
