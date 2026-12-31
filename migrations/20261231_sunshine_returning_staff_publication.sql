-- Owner-installed additive publication marker. Installing it does not publish an
-- opportunity, send notices, approve an applicant, or change a balance.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
CREATE TABLE IF NOT EXISTS weave_sunshine_returning_staff_publication (
 package_key text PRIMARY KEY CHECK(package_key='returning_staff'),
 published_by uuid NOT NULL REFERENCES users(id),
 published_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT(package_key),INSERT(package_key,published_by)
 ON weave_sunshine_returning_staff_publication TO weave_app;
COMMIT;
