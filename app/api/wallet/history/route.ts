import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {basicHistoryQuery} from '@/lib/wallet-history-basic'
import {getPool} from '@/lib/db'
import {isWalletHistoryKind,type WalletHistoryKind} from '@/lib/wallet-history'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store, max-age=0',Vary:'Authorization'}
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers})
const size=20
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function cursorValue(raw:string|null,kind:WalletHistoryKind,search:string){
  if(!raw)return null
  if(raw.length>1024)throw Error('Invalid history cursor')
  try{
    const value=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'))
    if(value.kind!==kind||value.search!==search||typeof value.id!=='string'||(!uuid.test(value.id)&&!(value.limited===true&&/^\d{1,20}$/.test(value.id)))||typeof value.at!=='string'||value.at.length>80||!Number.isFinite(Date.parse(value.at)))throw Error('Invalid cursor')
    return {id:value.id as string,at:value.at as string,limited:value.limited===true}
  }catch{throw Error('Invalid history cursor')}
}
// Page first, then correlate only the selected records to the same owner's ledger.
// Never expose raw receipt uploads, account details, internal notes or metadata.
const depositQuery=`
  WITH page AS (
    SELECT d.id,d.created_at,d.updated_at,d.verified_at,d.status,d.method,d.currency,
      d.amount_trx,d.amount_usd AS original_amount,
      CASE WHEN d.method IN ('paystack','tron') AND length(d.receipt_data)<=200
        AND d.receipt_data ~ '^[A-Za-z0-9_.:-]+$' THEN d.receipt_data ELSE NULL END AS reference
    FROM deposits d
    WHERE d.user_id=$1::uuid
      AND ($2::timestamptz IS NULL OR (d.created_at,d.id)<($2::timestamptz,$3::uuid))
      AND ($5='' OR d.id::text=$5 OR (d.method IN ('paystack','tron') AND d.receipt_data=$5))
    ORDER BY d.created_at DESC,d.id DESC LIMIT $4
  )
  SELECT p.*,p.created_at::text AS cursor_at,
    evidence.credit_count,evidence.credited_amount,evidence.last_credit_at,
    evidence.manual_credit,evidence.refund_event,evidence.failure_event,evidence.checkout_unknown,events.items AS events
  FROM page p
  LEFT JOIN LATERAL (
    SELECT COUNT(*) FILTER(WHERE l.amount>0 AND l.currency IN ('TRX','Flame Coin','System Switch')) AS credit_count,
      SUM(l.amount) FILTER(WHERE l.amount>0 AND l.currency IN ('TRX','Flame Coin','System Switch')) AS credited_amount,
      MAX(l.created_at) FILTER(WHERE l.amount>0 AND l.currency IN ('TRX','Flame Coin','System Switch')) AS last_credit_at,
      COALESCE(BOOL_OR(l.amount>0 AND l.metadata->>'event_type'='paystack.manual_admin_credit'),false) AS manual_credit,
      COALESCE(BOOL_OR(l.metadata->>'event_type'='refund.processed'),false) AS refund_event,
      COALESCE(BOOL_OR(l.metadata->>'status'='initialization_unknown'),false) AS checkout_unknown,
      COALESCE(BOOL_OR(l.metadata->>'event_type'='charge.failed' OR l.metadata->>'status'='initialization_failed'),false) AS failure_event
    FROM ledger_entries l WHERE l.user_id=$1::uuid AND l.entry_type='deposit' AND l.metadata->>'deposit_id'=p.id::text
  ) evidence ON true
  LEFT JOIN LATERAL (
    SELECT COALESCE(jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC,e.id DESC),'[]'::jsonb) AS items FROM (
      SELECT l.id,l.created_at,l.description,l.amount::text AS amount,l.currency FROM ledger_entries l
      WHERE l.user_id=$1::uuid AND l.entry_type='deposit' AND l.metadata->>'deposit_id'=p.id::text
      ORDER BY l.created_at DESC,l.id DESC LIMIT 10
    ) e
  ) events ON true
  ORDER BY p.created_at DESC,p.id DESC
`
const withdrawalQuery=`
  SELECT w.id,w.created_at,w.created_at::text AS cursor_at,w.updated_at,w.status,w.method,
    w.amount_trx,w.amount_ngn AS original_amount
  FROM withdrawal_requests w WHERE w.user_id=$1::uuid
    AND ($2::timestamptz IS NULL OR (w.created_at,w.id)<($2::timestamptz,$3::uuid))
    AND ($5='' OR w.id::text=$5)
  ORDER BY w.created_at DESC,w.id DESC LIMIT $4
`
const activityQuery=`
  SELECT l.id,l.created_at,l.created_at::text AS cursor_at,l.entry_type,l.amount,l.currency,
    l.description,l.balance_before,l.balance_after,l.transaction_id,
    CASE WHEN l.metadata->>'source'='flame_usage_purchase' THEN l.metadata->>'purchaseId' ELSE NULL END AS purchase_id,
    CASE WHEN l.metadata->>'source'='flame_usage_purchase' THEN l.metadata->>'usdCents' ELSE NULL END AS purchase_usd_cents,
    CASE WHEN l.metadata->>'source'='flame_usage_purchase' THEN l.metadata->>'units' ELSE NULL END AS purchase_units,
    CASE WHEN length(l.metadata->>'reference')<=200 AND l.metadata->>'reference' ~ '^[A-Za-z0-9_.:-]+$'
      THEN l.metadata->>'reference' ELSE NULL END AS reference
  FROM ledger_entries l WHERE l.user_id=$1::uuid
    AND ($2::timestamptz IS NULL OR (l.created_at,l.id)<($2::timestamptz,$3::uuid))
    AND ($5='' OR l.id::text=$5 OR l.transaction_id::text=$5 OR l.metadata->>'reference'=$5 OR (l.metadata->>'source'='flame_usage_purchase' AND l.metadata->>'purchaseId'=$5))
  ORDER BY l.created_at DESC,l.id DESC LIMIT $4
`
export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user?.id)return reply({success:false,error:'Sign in to view your wallet records.'},401)
  const kind=request.nextUrl.searchParams.get('kind')||'deposit'
  const search=(request.nextUrl.searchParams.get('search')||'').trim()
  if(!isWalletHistoryKind(kind)||search.length>200)return reply({success:false,error:'Invalid history filter.'},400)
  let cursor:{id:string;at:string;limited:boolean}|null
  try{cursor=cursorValue(request.nextUrl.searchParams.get('cursor'),kind,search)}
  catch{return reply({success:false,error:'Invalid history page. Refresh to start again.'},400)}
  try{
    const query=kind==='deposit'?depositQuery:kind==='withdrawal'?withdrawalQuery:activityQuery
    const values=[user.id,cursor?.at||null,cursor?.id||null,size+1,search]
    let limited=cursor?.limited??false
    const read=()=>getPool().query(limited?basicHistoryQuery(kind):query,values)
    const result=await read().catch(error=>{
      // Only retry schema differences. Keep the same pagination order after page one.
      if(cursor||limited||!['42703','42P01','42883','42804'].includes(error?.code))throw error
      console.warn('[wallet history] basic records only',{kind,code:error.code})
      limited=true
      return read()
    })
    const page=result.rows.slice(0,size)
    const last=page.at(-1)
    const nextCursor=result.rows.length>size&&last?Buffer.from(JSON.stringify({kind,search,at:last.cursor_at,id:last.id,limited})).toString('base64url'):null
    return reply({success:true,limited,entries:page.map(({cursor_at,...row})=>row),nextCursor,readAt:new Date().toISOString()})
  }catch(error){
    console.error('[wallet history] read failed',{kind,code:(error as {code?:string})?.code})
    return reply({success:false,error:'History unavailable. Refresh or open the full financial record.'},503)
  }
}
