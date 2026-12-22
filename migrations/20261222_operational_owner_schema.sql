-- Owner-managed, additive enterprise, Customer Door and Legion schema (private draft).
-- Run only on a verified owner-restored isolated database before release.
-- No legacy role assignments, customer records, business plans or funds are created.
-- Requires the previously verified receipt owner schema before settlement index provisioning.
-- Keep the application restricted; a catalog pass is not a functional release gate.
BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path TO public, pg_temp;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
    RAISE EXCEPTION 'Expected existing restricted weave_app role';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app'
     AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
     OR has_schema_privilege('weave_app','public','CREATE') THEN
    RAISE EXCEPTION 'weave_app must remain restricted before this migration';
  END IF;
END $$;

-- lib/enterprise-dream.ts
ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS weave_position varchar(20) NOT NULL DEFAULT 'client';
ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_status varchar(40) NOT NULL DEFAULT 'none';
ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_name varchar(255);
ALTER TABLE client_file_folders ADD COLUMN IF NOT EXISTS enterprise_sector varchar(255);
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
    );
ALTER TABLE enterprise_applications ADD COLUMN IF NOT EXISTS public_slug varchar(160);
CREATE UNIQUE INDEX IF NOT EXISTS idx_enterprise_applications_public_slug ON enterprise_applications(public_slug) WHERE public_slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_enterprise_applications_status ON enterprise_applications(status, submitted_at DESC);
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
    );
CREATE INDEX IF NOT EXISTS idx_enterprise_legions_client ON enterprise_legions(client_id, active, created_at);

-- lib/client-business-store.ts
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
    );
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS formation_status varchar(40) NOT NULL DEFAULT 'forming';
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS formation_due_at timestamptz;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS public_opened_at timestamptz;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS first_offer_published_at timestamptz;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS customer_wallet_required boolean NOT NULL DEFAULT false;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS world_host_flame_event boolean NOT NULL DEFAULT false;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS world_host_customer_market boolean NOT NULL DEFAULT false;
ALTER TABLE client_business_stores ADD COLUMN IF NOT EXISTS environment_config jsonb NOT NULL DEFAULT '{}'::jsonb;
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
    );
ALTER TABLE client_store_items ADD COLUMN IF NOT EXISTS offer_type varchar(40) NOT NULL DEFAULT 'product';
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
    );
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS customer_wallet varchar(255);
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS payment_reference varchar(255);
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS payment_status varchar(40) NOT NULL DEFAULT 'awaiting_payment';
CREATE INDEX IF NOT EXISTS idx_client_store_orders_store ON client_store_orders(store_id, created_at DESC);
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
    );
CREATE INDEX IF NOT EXISTS idx_client_customer_door_systems_store ON client_customer_door_systems(store_id, enabled, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_customer_door_systems_client ON client_customer_door_systems(client_id, updated_at DESC);

-- lib/legion-commerce.ts
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS sales_code varchar(80);
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS sales_enabled boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_enterprise_legions_sales_code ON enterprise_legions(sales_code) WHERE sales_code IS NOT NULL;
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS legion_id uuid;
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS legion_sales_code varchar(80);
ALTER TABLE client_store_orders ADD COLUMN IF NOT EXISTS legion_attributed_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_client_store_orders_legion ON client_store_orders(legion_id, created_at DESC);

-- lib/legion-employment.ts
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS source_user_id uuid;
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS source_role varchar(20);
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS employment_status varchar(30) NOT NULL DEFAULT 'active';
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS accepted_at timestamptz;
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS released_at timestamptz;
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS released_by uuid;
ALTER TABLE enterprise_legions ADD COLUMN IF NOT EXISTS release_reason text;
CREATE TABLE IF NOT EXISTS legion_employment_releases(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      legion_id uuid UNIQUE NOT NULL REFERENCES enterprise_legions(id),
      client_id uuid NOT NULL,
      source_user_id uuid,
      actor_user_id uuid NOT NULL,
      actor_position varchar(20) NOT NULL,
      reason text NOT NULL,
      pending_orders integer NOT NULL DEFAULT 0,
      unpaid_orders integer NOT NULL DEFAULT 0,
      released_at timestamptz NOT NULL DEFAULT NOW()
    );
CREATE UNIQUE INDEX IF NOT EXISTS idx_enterprise_legions_active_source_user ON enterprise_legions(source_user_id) WHERE source_user_id IS NOT NULL AND active=true AND employment_status='active';
CREATE TABLE IF NOT EXISTS legion_lifestyle_applications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      applicant_user_id uuid NOT NULL,
      applicant_role varchar(20) NOT NULL,
      client_id uuid NOT NULL,
      enterprise_application_id uuid NOT NULL,
      file_number varchar(120) NOT NULL,
      direction varchar(30) NOT NULL,
      status varchar(30) NOT NULL DEFAULT 'pending',
      note text,
      function_title varchar(255),
      profit_participation text,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      accepted_at timestamptz
    );
CREATE INDEX IF NOT EXISTS idx_legion_lifestyle_applicant ON legion_lifestyle_applications(applicant_user_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_legion_lifestyle_client ON legion_lifestyle_applications(client_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_legion_lifestyle_enterprise ON legion_lifestyle_applications(enterprise_application_id,status,created_at DESC);

-- lib/customer-door-settlement.ts
CREATE TABLE IF NOT EXISTS client_customer_door_settlements (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id uuid NOT NULL UNIQUE REFERENCES client_store_orders(id),
        store_id uuid NOT NULL,
        client_id uuid NOT NULL REFERENCES users(id),
        funding_user_id uuid NOT NULL REFERENCES users(id),
        payment_source varchar(40) NOT NULL CHECK (payment_source IN ('weave_wallet','admin_verified_external')),
        original_amount numeric(30,8) NOT NULL CHECK (original_amount>0),
        original_currency varchar(20) NOT NULL,
        credited_flame_coin numeric(30,8) NOT NULL CHECK (credited_flame_coin>0),
        payment_reference varchar(255) NOT NULL UNIQUE,
        verified_by uuid REFERENCES users(id),
        verification_note text,
        client_balance_after numeric(30,8) NOT NULL,
        receipt_number varchar(80) NOT NULL UNIQUE,
        created_at timestamptz NOT NULL DEFAULT NOW()
      );
CREATE INDEX IF NOT EXISTS idx_door_settlements_client ON client_customer_door_settlements(client_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_door_receipts_source ON weave_receipts(source,source_id) WHERE source='customer_door_settlement';
GRANT SELECT,INSERT(client_id,file_number,requested_position,enterprise_name,public_slug,sector,business_plan,profit_model,participant_model,sustainability_plan,projected_monthly_revenue,projected_monthly_costs,status),
 UPDATE(requested_position,enterprise_name,public_slug,sector,business_plan,profit_model,participant_model,sustainability_plan,projected_monthly_revenue,projected_monthly_costs,status,admin_note,reviewed_at,reviewed_by,updated_at)
 ON enterprise_applications TO weave_app;
GRANT SELECT,INSERT(enterprise_application_id,client_id,file_number,name,contact,function_title,livelihood_role,profit_participation,source_user_id,source_role,employment_status,accepted_at,active),
 UPDATE(active,employment_status,released_at,released_by,release_reason,sales_enabled,sales_code,updated_at,name,contact,function_title,livelihood_role,profit_participation)
 ON enterprise_legions TO weave_app;
GRANT SELECT,INSERT(client_id,file_number,public_slug,name,description,enabled,formation_status,formation_due_at,customer_wallet_required,world_host_flame_event,world_host_customer_market,environment_config),
 UPDATE(file_number,public_slug,name,description,enabled,formation_status,formation_due_at,public_opened_at,first_offer_published_at,customer_wallet_required,world_host_flame_event,world_host_customer_market,environment_config,updated_at)
 ON client_business_stores TO weave_app;
GRANT SELECT,INSERT(store_id,name,description,price,currency,offer_type,enabled),UPDATE(name,description,price,currency,offer_type,enabled,updated_at) ON client_store_items TO weave_app;
GRANT SELECT,INSERT(store_id,item_id,customer_name,customer_contact,customer_wallet,payment_reference,customer_note,amount,currency,status,payment_status,legion_id,legion_sales_code,legion_attributed_at),UPDATE(payment_reference,status,payment_status,updated_at) ON client_store_orders TO weave_app;
GRANT SELECT,INSERT(store_id,client_id,system_id,public_label,public_summary,enabled,published_at),UPDATE(public_label,public_summary,enabled,published_at,updated_at) ON client_customer_door_systems TO weave_app;
GRANT SELECT,INSERT(applicant_user_id,applicant_role,client_id,enterprise_application_id,file_number,direction,status,note,function_title,profit_participation),UPDATE(status,note,function_title,profit_participation,updated_at,accepted_at) ON legion_lifestyle_applications TO weave_app;
GRANT SELECT,INSERT(legion_id,client_id,source_user_id,actor_user_id,actor_position,reason,pending_orders,unpaid_orders) ON legion_employment_releases TO weave_app;
GRANT SELECT,INSERT(order_id,store_id,client_id,funding_user_id,payment_source,original_amount,original_currency,credited_flame_coin,payment_reference,verified_by,verification_note,client_balance_after,receipt_number) ON client_customer_door_settlements TO weave_app;
COMMIT;
