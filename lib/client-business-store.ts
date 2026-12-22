import { normalizeCustomerDoorStory, type CustomerDoorStory } from '@/lib/customer-door-story'
import { neon } from '@/lib/pg-neon'

export const getBusinessDb = () => {
  return neon(process.env.DATABASE_URL)
}

export type StoreEnvironmentPreset = 'radiant_arcade' | 'glass_citadel' | 'night_market' | 'garden_exchange'

export type StoreEnvironmentConfig = {
  preset: StoreEnvironmentPreset
  sign: string
  tagline: string
  marketSection: string
  featuredMessage: string
  platformName: string
  logoUrl: string
  story?: CustomerDoorStory
}

export const DEFAULT_STORE_ENVIRONMENT: StoreEnvironmentConfig = {
  preset: 'radiant_arcade',
  sign: 'OPEN FOR BUSINESS',
  tagline: 'Built inside the WEAVE Customer Market.',
  marketSection: 'Main Arcade',
  featuredMessage: 'Enter the store, inspect the offers and purchase directly from this Client.',
  platformName: 'Client Enterprise',
  logoUrl: '',
}

export function normalizeStoreEnvironmentConfig(value: unknown): StoreEnvironmentConfig {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const allowed = new Set<StoreEnvironmentPreset>(['radiant_arcade','glass_citadel','night_market','garden_exchange'])
  const preset = allowed.has(input.preset as StoreEnvironmentPreset)
    ? input.preset as StoreEnvironmentPreset
    : DEFAULT_STORE_ENVIRONMENT.preset
  const clean=(entry:unknown,fallback:string,max:number)=>{
    const value=String(entry ?? '').trim().slice(0,max)
    return value || fallback
  }
  return {
    preset,
    sign: clean(input.sign,DEFAULT_STORE_ENVIRONMENT.sign,80),
    tagline: clean(input.tagline,DEFAULT_STORE_ENVIRONMENT.tagline,180),
    marketSection: clean(input.marketSection,DEFAULT_STORE_ENVIRONMENT.marketSection,80),
    featuredMessage: clean(input.featuredMessage,DEFAULT_STORE_ENVIRONMENT.featuredMessage,320),
    platformName: clean(input.platformName,DEFAULT_STORE_ENVIRONMENT.platformName,120),
    logoUrl: String(input.logoUrl ?? '').trim().slice(0,1000),
    story: normalizeCustomerDoorStory(input.story),
  }
}

export async function ensureClientBusinessStoreSchema(sql = getBusinessDb()) {

  const [installed] = await sql`SELECT COUNT(*)=51 AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_client_store_orders_store') AND i.indisvalid) AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_client_customer_door_systems_store') AND i.indisvalid) AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_client_customer_door_systems_client') AND i.indisvalid) AS ready
 FROM (VALUES ('client_business_stores','id'),
 ('client_business_stores','client_id'),
 ('client_business_stores','file_number'),
 ('client_business_stores','public_slug'),
 ('client_business_stores','name'),
 ('client_business_stores','description'),
 ('client_business_stores','enabled'),
 ('client_business_stores','formation_status'),
 ('client_business_stores','formation_due_at'),
 ('client_business_stores','public_opened_at'),
 ('client_business_stores','first_offer_published_at'),
 ('client_business_stores','customer_wallet_required'),
 ('client_business_stores','world_host_flame_event'),
 ('client_business_stores','world_host_customer_market'),
 ('client_business_stores','environment_config'),
 ('client_business_stores','created_at'),
 ('client_business_stores','updated_at'),
 ('client_store_items','id'),
 ('client_store_items','store_id'),
 ('client_store_items','name'),
 ('client_store_items','description'),
 ('client_store_items','price'),
 ('client_store_items','currency'),
 ('client_store_items','offer_type'),
 ('client_store_items','enabled'),
 ('client_store_items','created_at'),
 ('client_store_items','updated_at'),
 ('client_store_orders','id'),
 ('client_store_orders','store_id'),
 ('client_store_orders','item_id'),
 ('client_store_orders','customer_name'),
 ('client_store_orders','customer_contact'),
 ('client_store_orders','customer_wallet'),
 ('client_store_orders','payment_reference'),
 ('client_store_orders','customer_note'),
 ('client_store_orders','amount'),
 ('client_store_orders','currency'),
 ('client_store_orders','status'),
 ('client_store_orders','payment_status'),
 ('client_store_orders','created_at'),
 ('client_store_orders','updated_at'),
 ('client_customer_door_systems','id'),
 ('client_customer_door_systems','store_id'),
 ('client_customer_door_systems','client_id'),
 ('client_customer_door_systems','system_id'),
 ('client_customer_door_systems','public_label'),
 ('client_customer_door_systems','public_summary'),
 ('client_customer_door_systems','enabled'),
 ('client_customer_door_systems','published_at'),
 ('client_customer_door_systems','created_at'),
 ('client_customer_door_systems','updated_at')) AS required(relation,column_name)
 JOIN pg_catalog.pg_class c ON c.oid=to_regclass(required.relation)
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname=required.column_name
 WHERE c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped`
  if (installed?.ready === true) {
    await sql`UPDATE client_business_stores
    SET formation_due_at = COALESCE(formation_due_at, created_at + INTERVAL '1 day')
    WHERE formation_due_at IS NULL`
    return
  }
  await sql`
    CREATE TABLE IF NOT EXISTS client_business_stores (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      client_id uuid UNIQUE NOT NULL,
      file_number varchar(120) UNIQUE NOT NULL,
      public_slug varchar(160) UNIQUE NOT NULL,
      name varchar(255),
      description text,
      enabled boolean NOT NULL DEFAULT true,
      formation_status varchar(40) NOT NULL DEFAULT 'forming',
      formation_due_at timestamptz,
      public_opened_at timestamptz,
      first_offer_published_at timestamptz,
      customer_wallet_required boolean NOT NULL DEFAULT false,
      world_host_flame_event boolean NOT NULL DEFAULT false,
      world_host_customer_market boolean NOT NULL DEFAULT false,
      environment_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS formation_status varchar(40) NOT NULL DEFAULT 'forming'`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS formation_due_at timestamptz`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS public_opened_at timestamptz`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS first_offer_published_at timestamptz`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS customer_wallet_required boolean NOT NULL DEFAULT false`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS world_host_flame_event boolean NOT NULL DEFAULT false`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS world_host_customer_market boolean NOT NULL DEFAULT false`
  await sql`ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS environment_config jsonb NOT NULL DEFAULT '{}'::jsonb`
  await sql`
    UPDATE client_business_stores
    SET formation_due_at = COALESCE(formation_due_at, created_at + INTERVAL '1 day')
    WHERE formation_due_at IS NULL
  `

  await sql`
    CREATE TABLE IF NOT EXISTS client_store_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      name varchar(255) NOT NULL,
      description text,
      price numeric(30,8),
      currency varchar(20) NOT NULL DEFAULT 'USDT',
      offer_type varchar(40) NOT NULL DEFAULT 'product',
      enabled boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE client_store_items ADD COLUMN IF NOT EXISTS offer_type varchar(40) NOT NULL DEFAULT 'product'`

  await sql`
    CREATE TABLE IF NOT EXISTS client_store_orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      item_id uuid,
      customer_name varchar(255),
      customer_contact varchar(255),
      customer_wallet varchar(255),
      payment_reference varchar(255),
      customer_note text,
      amount numeric(30,8) NOT NULL DEFAULT 0,
      currency varchar(20) NOT NULL DEFAULT 'USDT',
      status varchar(40) NOT NULL DEFAULT 'requested',
      payment_status varchar(40) NOT NULL DEFAULT 'awaiting_payment',
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS customer_wallet varchar(255)`
  await sql`ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS payment_reference varchar(255)`
  await sql`ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS payment_status varchar(40) NOT NULL DEFAULT 'awaiting_payment'`
  await sql`CREATE INDEX IF NOT EXISTS idx_client_store_orders_store ON client_store_orders(store_id, created_at DESC)`

  await sql`
    CREATE TABLE IF NOT EXISTS client_customer_door_systems (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      client_id uuid NOT NULL,
      system_id uuid NOT NULL,
      public_label varchar(220),
      public_summary text,
      enabled boolean NOT NULL DEFAULT false,
      published_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      UNIQUE (store_id, system_id)
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_client_customer_door_systems_store ON client_customer_door_systems(store_id, enabled, updated_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS idx_client_customer_door_systems_client ON client_customer_door_systems(client_id, updated_at DESC)`
}

export function publicStoreSlug(fileNumber: string) {
  return fileNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

export async function ensureClientBusinessStore(
  sql: any,
  clientId: string,
  fileNumber: string,
  businessName: string,
  customerWalletRequired = false,
) {
  await ensureClientBusinessStoreSchema(sql)
  const slug = publicStoreSlug(fileNumber)
  const [store] = await sql`
    INSERT INTO client_business_stores (
      client_id,
      file_number,
      public_slug,
      name,
      formation_status,
      formation_due_at,
      customer_wallet_required
    )
    VALUES (
      ${clientId}::uuid,
      ${fileNumber},
      ${slug},
      ${businessName || 'Business Store'},
      'forming',
      NOW() + INTERVAL '1 day',
      ${customerWalletRequired}
    )
    ON CONFLICT (client_id) DO UPDATE SET
      file_number=EXCLUDED.file_number,
      name=COALESCE(client_business_stores.name,EXCLUDED.name),
      formation_due_at=COALESCE(client_business_stores.formation_due_at,client_business_stores.created_at + INTERVAL '3 days'),
      customer_wallet_required=EXCLUDED.customer_wallet_required,
      updated_at=NOW()
    RETURNING *
  `

  const [offerCount] = await sql`
    SELECT COUNT(*)::int AS count
    FROM client_store_items
    WHERE store_id=${store.id}::uuid
      AND enabled=true
  `

  if (Number(offerCount?.count || 0) > 0 && store.public_opened_at) {
    const [selling] = await sql`
      UPDATE client_business_stores
      SET
        formation_status='selling',
        first_offer_published_at=COALESCE(first_offer_published_at,NOW()),
        updated_at=NOW()
      WHERE id=${store.id}::uuid
      RETURNING *
    `
    return selling || store
  }

  return store
}
