-- Optional owner-managed Security Guard monitoring state.
-- No authentication records, account identifiers or raw observations stored.
-- Grant the configured runtime role SELECT, INSERT, UPDATE on this table,
-- and only its already-authorized notifications/users operations.
CREATE TABLE IF NOT EXISTS weave_security_guard_state (
  signal_id text PRIMARY KEY CHECK(signal_id IN ('database-role','session-residue','auth-pressure')),
  observation_state text NOT NULL CHECK(observation_state IN ('clear','attention','unverified')),
  last_verified_state text CHECK(last_verified_state IN ('clear','attention')),
  observed_at timestamptz NOT NULL
);
