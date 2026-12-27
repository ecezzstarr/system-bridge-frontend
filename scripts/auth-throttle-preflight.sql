-- Run as the configured application role, read-only. No row identifiers,
-- subjects, hashes or authentication attempts are returned.
WITH target AS (
  SELECT to_regclass('weave_auth_attempts') AS rel
)
SELECT
  rel IS NOT NULL AS table_present,
  COALESCE(has_table_privilege(current_user,rel,'SELECT') AND
           has_table_privilege(current_user,rel,'INSERT') AND
           has_table_privilege(current_user,rel,'UPDATE') AND
           has_table_privilege(current_user,rel,'DELETE'),false) AS scoped_access,
  CASE WHEN rel IS NULL THEN false ELSE NOT row_security_active(rel) END AS full_row_visibility,
  (SELECT count(*)=4 AND COALESCE(bool_and(a.attnotnull AND
    CASE a.attname
      WHEN 'scope' THEN format_type(a.atttypid,a.atttypmod)='character varying(64)'
      WHEN 'subject_hash' THEN format_type(a.atttypid,a.atttypmod)='character(64)'
      WHEN 'attempts' THEN format_type(a.atttypid,a.atttypmod)='integer'
      WHEN 'reset_at' THEN format_type(a.atttypid,a.atttypmod)='timestamp with time zone'
      ELSE false END),false)
    FROM pg_attribute a
    WHERE a.attrelid=rel AND a.attnum>0 AND NOT a.attisdropped
      AND a.attname IN ('scope','subject_hash','attempts','reset_at')) AS required_columns,
  EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid=rel AND i.indisunique AND i.indisvalid AND i.indpred IS NULL AND i.indexprs IS NULL
      AND (SELECT array_agg(a.attname ORDER BY k.ord)
           FROM unnest(i.indkey) WITH ORDINALITY AS k(num,ord)
           JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
           WHERE k.ord<=i.indnkeyatts)=ARRAY['scope','subject_hash']::name[]
  ) AS counter_key,
  EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid=rel AND i.indisvalid AND i.indpred IS NULL AND i.indexprs IS NULL
      AND (SELECT array_agg(a.attname ORDER BY k.ord)
           FROM unnest(i.indkey) WITH ORDINALITY AS k(num,ord)
           JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
           WHERE k.ord<=i.indnkeyatts)=ARRAY['reset_at']::name[]
  ) AS expiry_index
FROM target;
