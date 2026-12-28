-- Optional monitoring, run under the real application role using read-only
-- transaction. Return configuration flags only; never read business records.
WITH targets AS (
 SELECT to_regclass('weave_security_guard_state') AS state_rel,
        to_regclass('users') AS users_rel,
        to_regclass('notifications') AS notices_rel
)
SELECT
 state_rel IS NOT NULL AS state_present,
 COALESCE(has_table_privilege(current_user,state_rel,'SELECT') AND
          has_table_privilege(current_user,state_rel,'INSERT') AND
          has_table_privilege(current_user,state_rel,'UPDATE'),false) AS state_access,
 CASE WHEN state_rel IS NULL OR users_rel IS NULL OR notices_rel IS NULL THEN false
      ELSE NOT row_security_active(state_rel) AND NOT row_security_active(users_rel)
        AND NOT row_security_active(notices_rel) END AS full_visibility,
 COALESCE(has_column_privilege(current_user,users_rel,'id','SELECT') AND
          has_column_privilege(current_user,users_rel,'role','SELECT') AND
          has_column_privilege(current_user,users_rel,'is_active','SELECT'),false) AS active_admin_lookup,
 COALESCE(has_column_privilege(current_user,notices_rel,'user_id','INSERT') AND
          has_column_privilege(current_user,notices_rel,'type','INSERT') AND
          has_column_privilege(current_user,notices_rel,'title','INSERT') AND
          has_column_privilege(current_user,notices_rel,'content','INSERT') AND
          has_column_privilege(current_user,notices_rel,'from_user_name','INSERT') AND
          has_column_privilege(current_user,notices_rel,'link','INSERT') AND
          has_column_privilege(current_user,notices_rel,'user_id','SELECT'),false) AS notification_access
FROM targets;
