import type { WalletHistoryKind } from './wallet-history'

/** Older installations may have core records without the optional references,
 * ledger links or newer verification columns. Never infer ownership from a
 * profile number, expose the underlying row, or assume a deposit was credited. */
const source = {
  deposit: 'deposits',
  withdrawal: 'withdrawal_requests',
  activity: 'ledger_entries',
} as const

export function basicHistoryQuery(kind: WalletHistoryKind) {
  const fields = kind === 'activity'
    ? 'r.entry_type,r.amount,r.currency,r.description'
    : "r.status,r.amount_trx,to_jsonb(r)->>'method' AS method"
  const reference = kind === 'deposit'
    ? "CASE WHEN to_jsonb(r)->>'method' IN ('paystack','tron') AND to_jsonb(r)->>'receipt_data' ~ '^[A-Za-z0-9_.:-]{1,200}$' THEN to_jsonb(r)->>'receipt_data' END"
    : 'NULL::text'
  return `
    SELECT r.id::text AS id,r.created_at,r.created_at::text AS cursor_at,
      ${fields},${reference} AS reference,true AS limited
    FROM ${source[kind]} r
    WHERE r.user_id=$1::uuid
      AND ($2::timestamptz IS NULL OR (r.created_at,r.id::text)<($2::timestamptz,$3::text))
      AND ($5='' OR r.id::text=$5 OR ${reference}=$5)
    ORDER BY r.created_at DESC,r.id::text DESC LIMIT $4`
}
