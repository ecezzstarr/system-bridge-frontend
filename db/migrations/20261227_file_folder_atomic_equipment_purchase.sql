-- Owner migration; rehearse with exact runtime role on restored copy first.
-- Existing purchases remain unchanged with NULL operation identifiers.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path=weave_runtime,public;
DO $guard$
DECLARE target regclass; runtime_order regclass; legacy_order regclass;
BEGIN
  IF to_regrole('weave_app') IS NULL THEN
    RAISE EXCEPTION 'Expected runtime identity absent';
  END IF;
  runtime_order=to_regclass('weave_runtime.client_file_folder_item_orders');
  legacy_order=to_regclass('public.client_file_folder_item_orders');
  IF runtime_order IS NOT NULL AND legacy_order IS NOT NULL THEN
    -- A restored, owner-reviewed installation may retain an empty legacy
    -- public relation. Modify only the active runtime-owned table. Preserve
    -- the legacy table and abort if it ever contains unreconciled records.
    IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=runtime_order AND relkind='r' AND relowner=to_regrole('weave_app'))
      OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=legacy_order AND relkind='r' AND relowner=to_regrole(current_user)) THEN
      RAISE EXCEPTION 'Unexpected equipment order ownership; reconcile before migration';
    END IF;
    LOCK TABLE public.client_file_folder_item_orders IN SHARE MODE;
    IF EXISTS(SELECT 1 FROM public.client_file_folder_item_orders LIMIT 1) THEN
      RAISE EXCEPTION 'Legacy equipment orders require reconciliation; migration stopped';
    END IF;
  END IF;
  target=coalesce(runtime_order,legacy_order);
  IF target IS NULL THEN RAISE EXCEPTION 'Expected equipment order relation absent'; END IF;
  EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS purchase_request_id uuid, ADD COLUMN IF NOT EXISTS flame_usage_movement_id uuid',target);
  EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS idx_file_folder_equipment_request ON %s(client_id,purchase_request_id) WHERE purchase_request_id IS NOT NULL',target);
  EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS idx_file_folder_equipment_usage ON %s(flame_usage_movement_id) WHERE flame_usage_movement_id IS NOT NULL',target);
  EXECUTE format('GRANT SELECT (purchase_request_id,flame_usage_movement_id), INSERT (purchase_request_id,flame_usage_movement_id) ON %s TO weave_app',target);
END $guard$;
COMMIT;
