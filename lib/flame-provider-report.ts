/** Read-only company financial evidence. Never return an identity, payment
 * reference, balance or conversation. Historic unmarked records retain the
 * legacy destination; new purchases record their actual authorized destination. */
import {LEGACY_FLAME_TREASURY} from '@/lib/flame-treasury'
type Query={query:(text:string,args?:any[])=>Promise<{rows:any[]}>}
export async function readFlameProviderRevenue(db:Query,days=14,at=new Date()){
 const {rows:[row]}=await db.query(`WITH dates AS (
 SELECT $1::timestamptz AS at, $1::timestamptz-($2::int*interval '1 day') AS recent,
   date_trunc('month',timezone('Africa/Lagos',$1::timestamptz)) AT TIME ZONE 'Africa/Lagos' AS month_start,
   to_char(timezone('Africa/Lagos',$1::timestamptz),'YYYY-MM') AS month
 ), relevant AS (
 SELECT p.id,p.user_id,p.created_at,p.units,p.usd_cents,p.amount_trx,
   CASE WHEN p.plan_id IN ('go','plus','pro') THEN p.plan_id ELSE 'other' END AS plan
 FROM weave_flame_usage_purchases p CROSS JOIN dates d
 WHERE p.created_at>=least(d.recent,d.month_start) AND p.created_at<=d.at
   AND p.units>0 AND p.usd_cents>0 AND p.amount_trx>0 AND p.user_id<>$3::uuid
 ), purchases AS (
 SELECT p.created_at,p.units,p.usd_cents,p.amount_trx,p.plan,
   count(l.user_id)=2
   AND count(DISTINCT coalesce(l.metadata->>'settlementAccountFingerprint',encode(sha256(convert_to('flame-settlement:'||$3::text,'UTF8')),'hex')))=1
   AND count(l.user_id) FILTER(WHERE l.user_id=p.user_id AND l.entry_type='fee'
    AND l.currency IN ('Flame Coin','TRX') AND l.amount=p.amount_trx AND l.balance_before-l.balance_after=p.amount_trx)=1
   AND count(l.user_id) FILTER(WHERE l.user_id<>p.user_id
    AND (CASE WHEN l.metadata->>'settlementAccountFingerprint' IS NULL THEN l.user_id=$3::uuid
      ELSE l.metadata->>'settlementAccountFingerprint'=encode(sha256(convert_to('flame-settlement:'||l.user_id::text,'UTF8')),'hex') END)
    AND l.entry_type='earning' AND l.currency IN ('Flame Coin','TRX')
    AND l.amount=p.amount_trx AND l.balance_after-l.balance_before=p.amount_trx)=1 AS reconciled
 FROM relevant p LEFT JOIN ledger_entries l ON l.metadata->>'source'='flame_usage_purchase'
   AND l.metadata->>'purchaseId'=p.id::text
 GROUP BY p.id,p.created_at,p.units,p.usd_cents,p.amount_trx,p.plan,p.user_id
 ) SELECT d.month,
 (SELECT count(*)::text FROM purchases WHERE created_at>=d.recent AND reconciled) AS reconciled_purchases,
 (SELECT count(*)::text FROM purchases WHERE created_at>=d.recent AND NOT reconciled) AS unmatched_purchases,
 (SELECT coalesce(sum(usd_cents),0)::text FROM purchases WHERE created_at>=d.recent AND reconciled) AS usd_cents,
 (SELECT coalesce(sum(amount_trx),0)::text FROM purchases WHERE created_at>=d.recent AND reconciled) AS amount_trx,
 (SELECT count(*)::text FROM purchases WHERE created_at>=d.month_start AND reconciled) AS month_purchases,
 (SELECT count(*)::text FROM purchases WHERE created_at>=d.month_start AND NOT reconciled) AS month_unmatched,
 (SELECT coalesce(sum(usd_cents),0)::text FROM purchases WHERE created_at>=d.month_start AND reconciled) AS month_usd_cents,
 (SELECT coalesce(sum(amount_trx),0)::text FROM purchases WHERE created_at>=d.month_start AND reconciled) AS month_trx,
 (SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.plan),'[]'::jsonb) FROM (
    SELECT plan,count(*)::text AS packs,sum(usd_cents)::text AS usd_cents,sum(amount_trx)::text AS amount_trx,sum(units)::text AS units
    FROM purchases WHERE created_at>=d.recent AND reconciled GROUP BY plan
 ) q) AS plans FROM dates d`,[at.toISOString(),days,LEGACY_FLAME_TREASURY])
 if(!row)throw Error('Flame revenue evidence unavailable')
 return row as {month:string;reconciled_purchases:string;unmatched_purchases:string;usd_cents:string;amount_trx:string;month_purchases:string;month_unmatched:string;month_usd_cents:string;month_trx:string;plans:{plan:string;packs:string;units:string;usd_cents:string;amount_trx:string}[]}
}
export async function readFlameProviderActivities(db:Query,days=14,at=new Date()){
 const {rows}=await db.query(`SELECT CASE WHEN kind IN ('native_reply','model_reply','workshop_operation','creative_image','creative_text') THEN kind ELSE 'other' END AS activity,
 count(*) FILTER (WHERE status='used' AND completed_at BETWEEN $1::timestamptz-($2::int*interval '1 day') AND $1::timestamptz)::text AS completed,
 coalesce(sum(units) FILTER (WHERE status='used' AND completed_at BETWEEN $1::timestamptz-($2::int*interval '1 day') AND $1::timestamptz),0)::text AS units_used,
 coalesce(sum(units) FILTER (WHERE status='released' AND completed_at BETWEEN $1::timestamptz-($2::int*interval '1 day') AND $1::timestamptz),0)::text AS units_released,
 coalesce(sum(units) FILTER (WHERE status='reserved'),0)::text AS units_reserved
 FROM weave_flame_usage_movements WHERE units>0 AND (status='reserved' OR completed_at BETWEEN $1::timestamptz-($2::int*interval '1 day') AND $1::timestamptz)
 GROUP BY 1 ORDER BY 1`,[at.toISOString(),days])
 return rows as {activity:string;completed:string;units_used:string;units_released:string;units_reserved:string}[]
}
