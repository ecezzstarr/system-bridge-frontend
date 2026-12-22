import { neon } from '@/lib/pg-neon'

export const getFileFolderDb = () => {

  return neon(process.env.DATABASE_URL)
}

export async function ensureClientFileFolderSchema(sql = getFileFolderDb()) {
  // The installed owner-managed schema must not require runtime DDL authority.
  const [installed]=await sql`SELECT NOT EXISTS(SELECT 1 FROM (VALUES ('client_file_folders','id'),('client_file_folders','client_id'),('client_file_folders','file_number'),('client_file_folders','client_name'),('client_file_folders','workshop_type'),('client_file_folders','status'),('client_file_folders','created_at'),('client_file_folders','updated_at'),('client_file_folders','claimed_at')) AS required(table_name,column_name)
    WHERE NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=pg_catalog.to_regclass('public.'||required.table_name)
        AND a.attname=required.column_name AND a.attnum>0 AND NOT a.attisdropped)) AS ready`
  if(installed?.ready===true)return

  await sql`
    CREATE TABLE IF NOT EXISTS client_file_folders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      client_id uuid UNIQUE,
      file_number varchar(120) UNIQUE NOT NULL,
      client_name varchar(255),
      workshop_type varchar(120) NOT NULL DEFAULT 'formation',
      status varchar(40) NOT NULL DEFAULT 'waiting_for_login',
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      claimed_at timestamptz
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_client_file_folders_file_number ON client_file_folders(file_number)`
}

export const CJ_DORADO_FILE_NUMBER = 'WEAVE-2026-0907-0001'

export async function ensureCjDoradoFolder(sql = getFileFolderDb()) {
  await ensureClientFileFolderSchema(sql)
  const [folder] = await sql`
    INSERT INTO client_file_folders (file_number, client_name, workshop_type, status)
    VALUES (${CJ_DORADO_FILE_NUMBER}, 'Cj Dorado', 'crypto_exchange', 'waiting_for_login')
    ON CONFLICT (file_number) DO UPDATE SET
      client_name = COALESCE(client_file_folders.client_name, EXCLUDED.client_name),
      workshop_type = COALESCE(client_file_folders.workshop_type, EXCLUDED.workshop_type),
      updated_at = NOW()
    RETURNING *
  `
  return folder
}

export async function claimFileFolder(sql: any, clientId: string, fileNumber: string, clientName: string) {
  await ensureClientFileFolderSchema(sql)
  const [folder] = await sql`
    UPDATE client_file_folders
    SET client_id = ${clientId}::uuid,
        client_name = ${clientName},
        status = 'active',
        claimed_at = COALESCE(claimed_at, NOW()),
        updated_at = NOW()
    WHERE file_number = ${fileNumber}
      AND (client_id IS NULL OR client_id = ${clientId}::uuid)
    RETURNING *
  `
  return folder || null
}
