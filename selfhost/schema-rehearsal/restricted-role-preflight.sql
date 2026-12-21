-- Only for a disposable, owner-restored rehearsal cluster.
-- Connect directly as restricted weave_app to localhost, not via SET ROLE.
-- DO NOT use on a live environment or count a catalog pass as end-to-end.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL search_path TO pg_catalog,pg_temp;
SET LOCAL statement_timeout = '10s';
DO $preflight$
DECLARE candidate record; failed text[] := ARRAY[]::text[]; relation oid; column_no smallint;
BEGIN
  IF current_database() !~ '^weave_rehearsal_[a-f0-9]{8,32}$'
    OR current_user <> 'weave_app' OR session_user <> 'weave_app'
    OR inet_server_addr() IS NULL OR NOT (inet_server_addr() <<= '127.0.0.0/8'::inet OR inet_server_addr() = '::1'::inet)
    OR inet_server_port() NOT BETWEEN 54000 AND 54999
    OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
    OR has_schema_privilege(current_user,'public','CREATE')
  THEN RAISE EXCEPTION 'Not a restricted disposable Weave rehearsal'; END IF;

  FOR candidate IN SELECT * FROM (VALUES
    ('notifications','id','INSERT'),
    ('weave_guidance_staff_applications','user_id','SELECT'),
    ('weave_guidance_staff_applications','source_role','SELECT'),
    ('weave_guidance_staff_applications','status','SELECT'),
    ('weave_guidance_staff_applications','department','SELECT'),
    ('bridger_agentic_purchases','user_id','SELECT'),
    ('enterprise_legions','source_user_id','SELECT'),
    ('enterprise_legions','active','SELECT'),
    ('enterprise_legions','employment_status','SELECT'),
    ('weave_regional_manager_appointments','user_id','SELECT'),
    ('weave_regional_manager_appointments','status','SELECT'),
    ('weave_regional_manager_appointments','source_role','SELECT'),
    ('weave_regional_manager_agents','agent_user_id','SELECT'),
    ('weave_regional_manager_agents','regional_manager_user_id','SELECT'),
    ('weave_regional_manager_agents','status','SELECT')
  ) required(table_name,column_name,privilege)
  LOOP
    relation := to_regclass('public.' || candidate.table_name);
    SELECT attnum INTO column_no FROM pg_attribute WHERE attrelid=relation AND attname=candidate.column_name AND attnum > 0 AND NOT attisdropped;
    IF relation IS NULL OR column_no IS NULL OR NOT has_column_privilege(relation,column_no,candidate.privilege)
    THEN failed:=array_append(failed,candidate.table_name||'.'||candidate.column_name||':'||candidate.privilege); END IF;
  END LOOP;
  IF cardinality(failed) > 0 THEN RAISE EXCEPTION 'Missing catalog requirements: %',array_to_string(failed,', '); END IF;
END
$preflight$;
SELECT 'work-alert-restricted-catalog' AS scope, 'pass' AS result;
ROLLBACK;
