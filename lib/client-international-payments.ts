import { getBusinessDb } from '@/lib/client-business-store'

export async function ensureClientInternationalPaymentsSchema(sql = getBusinessDb()) {
  const [installed]=await sql`SELECT COUNT(*)=12 AS ready
    FROM pg_catalog.pg_attribute
    WHERE attrelid=to_regclass('client_international_payment_profiles')
      AND attnum>0 AND NOT attisdropped
      AND attname IN ('id','client_id','provider','enabled','account_name','receiving_identifier',
        'payment_link','supported_currencies','service_fee_percent','instructions','created_at','updated_at')`
  // Twelve distinct fields are required; count unique catalog columns once.
  if(installed?.ready===true)return
  if(process.env.NODE_ENV==='production')throw new Error('Client payment profile schema requires Administrations review')
  await sql`
    CREATE TABLE IF NOT EXISTS client_international_payment_profiles (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      client_id uuid UNIQUE NOT NULL,
      provider varchar(40) NOT NULL DEFAULT 'wise',
      enabled boolean NOT NULL DEFAULT false,
      account_name varchar(255),
      receiving_identifier varchar(255),
      payment_link text,
      supported_currencies varchar(255) NOT NULL DEFAULT 'USD,EUR,GBP',
      service_fee_percent numeric(5,2) NOT NULL DEFAULT 15,
      instructions text,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE client_international_payment_profiles ADD COLUMN IF NOT EXISTS payment_link text`
  await sql`ALTER TABLE client_international_payment_profiles ADD COLUMN IF NOT EXISTS service_fee_percent numeric(5,2) NOT NULL DEFAULT 15`
}

export async function ensureClientInternationalPaymentProfile(sql: any, clientId: string) {
  await ensureClientInternationalPaymentsSchema(sql)
  const [profile] = await sql`
    INSERT INTO client_international_payment_profiles (client_id)
    VALUES (${clientId}::uuid)
    ON CONFLICT (client_id) DO UPDATE SET updated_at=NOW()
    RETURNING *
  `
  return profile
}
