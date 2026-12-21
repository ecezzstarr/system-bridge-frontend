-- Apply as weave_owner before serving the new Flame checkout route.
CREATE TABLE IF NOT EXISTS public.weave_flame_provider_purchase_notices (
  purchase_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
    GRANT SELECT (purchase_id), INSERT (purchase_id)
      ON TABLE public.weave_flame_provider_purchase_notices TO weave_app;
  END IF;
END $$;
