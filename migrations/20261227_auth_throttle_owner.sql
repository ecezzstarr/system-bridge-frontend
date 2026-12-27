-- Owner-managed authentication rate-limit storage. Additive and idempotent.
-- This is NOT a session revocation or reset; existing counters are preserved.
-- Apply only in an approved owner migration and grant the existing runtime
-- identity only SELECT, INSERT, UPDATE, DELETE on this relation.
CREATE TABLE IF NOT EXISTS weave_auth_attempts (
  scope varchar(64) NOT NULL,
  subject_hash char(64) NOT NULL,
  attempts integer NOT NULL,
  reset_at timestamptz NOT NULL,
  PRIMARY KEY(scope, subject_hash)
);
CREATE INDEX IF NOT EXISTS weave_auth_attempts_expiry ON weave_auth_attempts(reset_at);
