-- Run as the database owner before enabling Windows phone push.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SELECT pg_advisory_xact_lock(hashtext('weave-web-push-schema'));

      CREATE TABLE IF NOT EXISTS weave_push_keys (
        id integer PRIMARY KEY CHECK (id = 1), public_key text NOT NULL, private_key text NOT NULL
      );
      CREATE TABLE IF NOT EXISTS weave_push_subscriptions (
        endpoint text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS weave_push_subscriptions_user ON weave_push_subscriptions(user_id);
      CREATE TABLE IF NOT EXISTS weave_push_queue (
        notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
        endpoint text NOT NULL REFERENCES weave_push_subscriptions(endpoint) ON DELETE CASCADE,
        attempts integer NOT NULL DEFAULT 0, available_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(notification_id, endpoint)
      );
      CREATE OR REPLACE FUNCTION weave_enqueue_push() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
      BEGIN
        INSERT INTO weave_push_queue(notification_id, endpoint)
          SELECT NEW.id, endpoint FROM weave_push_subscriptions WHERE user_id = NEW.user_id;
        RETURN NEW;
      END $$;
      DROP TRIGGER IF EXISTS weave_notification_push ON notifications;
      CREATE TRIGGER weave_notification_push AFTER INSERT ON notifications
        FOR EACH ROW EXECUTE FUNCTION weave_enqueue_push();
    
GRANT SELECT, INSERT ON public.weave_push_keys TO weave_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weave_push_subscriptions, public.weave_push_queue TO weave_app;
COMMIT;
