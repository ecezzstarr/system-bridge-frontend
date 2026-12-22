import { neon } from '@/lib/pg-neon'

export const getEnterpriseDreamDb = () => neon(process.env.DATABASE_URL!)

export async function ensureEnterpriseDreamSchema(sql = getEnterpriseDreamDb()) {

  const [installed] = await sql`SELECT COUNT(*)=35 AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_enterprise_applications_public_slug') AND i.indisvalid) AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_enterprise_applications_status') AND i.indisvalid) AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_enterprise_legions_client') AND i.indisvalid) AS ready
 FROM (VALUES ('client_file_folders','weave_position'),
 ('client_file_folders','enterprise_status'),
 ('client_file_folders','enterprise_name'),
 ('client_file_folders','enterprise_sector'),
 ('enterprise_applications','id'),
 ('enterprise_applications','client_id'),
 ('enterprise_applications','file_number'),
 ('enterprise_applications','requested_position'),
 ('enterprise_applications','enterprise_name'),
 ('enterprise_applications','public_slug'),
 ('enterprise_applications','sector'),
 ('enterprise_applications','business_plan'),
 ('enterprise_applications','profit_model'),
 ('enterprise_applications','participant_model'),
 ('enterprise_applications','sustainability_plan'),
 ('enterprise_applications','projected_monthly_revenue'),
 ('enterprise_applications','projected_monthly_costs'),
 ('enterprise_applications','status'),
 ('enterprise_applications','admin_note'),
 ('enterprise_applications','submitted_at'),
 ('enterprise_applications','reviewed_at'),
 ('enterprise_applications','reviewed_by'),
 ('enterprise_applications','updated_at'),
 ('enterprise_legions','id'),
 ('enterprise_legions','enterprise_application_id'),
 ('enterprise_legions','client_id'),
 ('enterprise_legions','file_number'),
 ('enterprise_legions','name'),
 ('enterprise_legions','contact'),
 ('enterprise_legions','function_title'),
 ('enterprise_legions','livelihood_role'),
 ('enterprise_legions','profit_participation'),
 ('enterprise_legions','active'),
 ('enterprise_legions','created_at'),
 ('enterprise_legions','updated_at')) AS required(relation,column_name)
 JOIN pg_catalog.pg_class c ON c.oid=to_regclass(required.relation)
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname=required.column_name
 WHERE c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped`
  if (installed?.ready === true) {
    await sql`UPDATE enterprise_applications
    SET public_slug=LOWER(REGEXP_REPLACE(TRIM(BOTH '-' FROM REGEXP_REPLACE(file_number,'[^A-Za-z0-9]+','-','g')),'[^A-Za-z0-9-]+','','g'))
    WHERE public_slug IS NULL OR public_slug=''`
    return
  }
  await sql`ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS weave_position varchar(20) NOT NULL DEFAULT 'client'`
  await sql`ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_status varchar(40) NOT NULL DEFAULT 'none'`
  await sql`ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_name varchar(255)`
  await sql`ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_sector varchar(255)`

  await sql`
    CREATE TABLE IF NOT EXISTS enterprise_applications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      client_id uuid UNIQUE NOT NULL,
      file_number varchar(120) UNIQUE NOT NULL,
      requested_position varchar(20) NOT NULL,
      enterprise_name varchar(255) NOT NULL,
      public_slug varchar(160),
      sector varchar(255) NOT NULL,
      business_plan text NOT NULL,
      profit_model text NOT NULL,
      participant_model text NOT NULL,
      sustainability_plan text NOT NULL,
      projected_monthly_revenue numeric(30,8),
      projected_monthly_costs numeric(30,8),
      status varchar(40) NOT NULL DEFAULT 'submitted',
      admin_note text,
      submitted_at timestamptz NOT NULL DEFAULT NOW(),
      reviewed_at timestamptz,
      reviewed_by uuid,
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE enterprise_applications ADD COLUMN IF NOT EXISTS public_slug varchar(160)`
  await sql`
    UPDATE enterprise_applications
    SET public_slug=LOWER(REGEXP_REPLACE(TRIM(BOTH '-' FROM REGEXP_REPLACE(file_number,'[^A-Za-z0-9]+','-','g')),'[^A-Za-z0-9-]+','','g'))
    WHERE public_slug IS NULL OR public_slug=''
  `
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_enterprise_applications_public_slug ON enterprise_applications(public_slug) WHERE public_slug IS NOT NULL`
  await sql`CREATE INDEX IF NOT EXISTS idx_enterprise_applications_status ON enterprise_applications(status, submitted_at DESC)`

  await sql`
    CREATE TABLE IF NOT EXISTS enterprise_legions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      enterprise_application_id uuid NOT NULL,
      client_id uuid NOT NULL,
      file_number varchar(120) NOT NULL,
      name varchar(255) NOT NULL,
      contact varchar(255),
      function_title varchar(255) NOT NULL,
      livelihood_role text,
      profit_participation text,
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_enterprise_legions_client ON enterprise_legions(client_id, active, created_at)`
}

export async function getEnterpriseDream(sql: any, clientId: string) {
  await ensureEnterpriseDreamSchema(sql)
  const [application] = await sql`
    SELECT *
    FROM enterprise_applications
    WHERE client_id = ${clientId}::uuid
    LIMIT 1
  `
  if (!application) return { application: null, legions: [] }

  const legions = application.status === 'approved'
    ? await sql`
        SELECT id,name,contact,function_title,livelihood_role,profit_participation,active,created_at
        FROM enterprise_legions
        WHERE client_id = ${clientId}::uuid AND active = true
        ORDER BY created_at ASC
      `
    : []

  return { application, legions }
}
