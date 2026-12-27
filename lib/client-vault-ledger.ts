import { getFileFolderDb, ensureClientFileFolderSchema } from '@/lib/client-file-folder'
import { ensureClientVaultSchema } from '@/lib/client-vault'

export async function ensureClientVaultLedgerSchema(sql = getFileFolderDb()) {
  await ensureClientFileFolderSchema(sql)
  await ensureClientVaultSchema(sql)
  const [installed]=await sql`SELECT COUNT(*)=7 AS ready
    FROM pg_catalog.pg_attribute
    WHERE attrelid=to_regclass('client_vault_withdrawals')
      AND attnum>0 AND NOT attisdropped
      AND attname IN ('approved_by','approved_at','sent_by','sent_at','settlement_reference','settlement_note','created_at')`
  if(installed?.ready===true)return
  if(process.env.NODE_ENV==='production')throw new Error('Client Vault withdrawal schema requires Administrations review')
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS approved_by uuid`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS approved_at timestamptz`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS sent_by uuid`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS sent_at timestamptz`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS settlement_reference varchar(255)`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS settlement_note text`
  await sql`ALTER TABLE client_vault_withdrawals ADD COLUMN IF NOT EXISTS created_at timestamptz`
  await sql`ALTER TABLE client_vault_withdrawals ALTER COLUMN created_at SET DEFAULT NOW()`
}
