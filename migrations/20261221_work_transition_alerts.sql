-- Apply as owner after Hope, Reach, active guidance, Lifestyle and regional
-- operation tables exist. Functions execute with the restricted application
-- caller's existing table rights (no SECURITY DEFINER). No external sends.
BEGIN;
CREATE OR REPLACE FUNCTION public.weave_work_alert(
  recipients uuid[], kind text, subject text, body text, route text, intake_window text DEFAULT NULL
) RETURNS void LANGUAGE sql SET search_path TO public,pg_temp AS $$
  INSERT INTO notifications(id,user_id,type,title,content,from_user_name,link)
  SELECT DISTINCT CASE WHEN intake_window IS NULL THEN gen_random_uuid()
    ELSE md5('weave-physical-intake:'||intake_window||':'||id::text)::uuid END,
    id,kind,subject,body,'WEAVE',route
  FROM users WHERE id=ANY(recipients) AND is_active=true
  ON CONFLICT DO NOTHING;
$$;

CREATE OR REPLACE FUNCTION public.weave_work_active_department(position_name text, hope boolean)
RETURNS SETOF uuid LANGUAGE sql STABLE SET search_path TO public,pg_temp AS $$
  SELECT DISTINCT u.id FROM users u
  JOIN weave_guidance_staff_applications a ON a.user_id=u.id AND a.source_role=u.role
  JOIN bridger_agentic_purchases p ON p.user_id=u.id
  WHERE u.is_active AND a.status='approved' AND a.department=position_name
    AND (u.role='bridger' OR (NOT hope AND u.role='agent'))
    AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id
      AND l.active AND l.employment_status='active')
    AND (NOT hope OR position_name<>'mandate' OR EXISTS(
      SELECT 1 FROM weave_regional_manager_appointments m WHERE m.user_id=u.id AND m.status='active' AND m.source_role='bridger'))
$$;

CREATE OR REPLACE FUNCTION public.weave_hope_work_event_alert()
RETURNS trigger LANGUAGE plpgsql SET search_path TO public,pg_temp AS $$
DECLARE
  job hope_bridging_jobs%ROWTYPE;
  subject text;
  body text;
  who uuid[];
  department text;
  next_holder uuid;
  worker_note text;
BEGIN
  -- Only the new writer opts in for this transaction. Old packages keep their
  -- after-commit behavior without a second trigger alert, including rollback.
  IF current_setting('weave.hope_work_alerts',true) IS DISTINCT FROM 'v1' THEN RETURN NEW; END IF;
  SELECT * INTO job FROM hope_bridging_jobs WHERE id=NEW.job_id;
  CASE NEW.action
    WHEN 'publish' THEN subject:='Bridger job published'; body:='A public profile job is available in Hope.';
    WHEN 'start_number_job' THEN subject:='Assigned number job started'; body:='The assigned Bridger can now work on the connection.'; worker_note:=body;
    WHEN 'claim' THEN subject:='Bridger job picked up'; body:='The assigned Bridger can now work on the connection.'; worker_note:=body;
    WHEN 'submit' THEN subject:='Bridging evidence awaiting Mandate'; body:='A connection screenshot is ready for independent review in Carrier.'; department:='mandate'; next_holder:=job.mandate_id;
    WHEN 'confirm_connection' THEN subject:='Bridging reward ready for Forensics'; body:='Mandate confirmed the connection. Forensics can review the reward separately from a File Folder sale.'; department:='forensic'; worker_note:='Mandate confirmed your connection. The reward is awaiting Forensics credit.';
    WHEN 'return' THEN subject:='Connection evidence returned'; body:='A Bridger can review the correction in their job.'; worker_note:=body;
    WHEN 'return_connection' THEN subject:='Connection evidence returned'; body:='A Bridger can review the correction in their job.'; worker_note:=body;
    WHEN 'credit_bridging' THEN subject:='Bridging reward credited'; body:='The fixed Bridging reward was credited in the existing Weave wallet.'; worker_note:=body;
    WHEN 'claim_case' THEN subject:='Carrier handoff picked up'; body:='An eligible holder accepted the handoff.'; who:=ARRAY[NEW.actor_id];
    WHEN 'release_case' THEN
      subject:='Carrier handoff available again'; body:='An authorized holder may pick up the released handoff.';
      department:=CASE NEW.to_stage WHEN 'review' THEN 'mandate' WHEN 'mandate' THEN 'mandate' WHEN 'attorney' THEN 'lawyer' WHEN 'forensic' THEN 'forensic' END;
    WHEN 'complete_case' THEN
      subject:='Carrier handoff advanced'; body:='A completed step is ready for the next authorized position.';
      department:=CASE NEW.to_stage WHEN 'attorney' THEN 'lawyer' WHEN 'forensic' THEN 'forensic' END;
      IF NEW.to_stage='confirmed' THEN subject:='Carrier purchase verified'; body:='Forensics recorded the verified File Folder purchase.'; worker_note:=body; END IF;
    ELSE RETURN NEW;
  END CASE;
  PERFORM weave_work_alert(ARRAY(SELECT id FROM users WHERE role='admin' AND is_active), 'bridging_review',subject,body,'/admin/bridging');
  IF department IS NOT NULL THEN
    SELECT array_agg(id) INTO who FROM weave_work_active_department(department,true) AS eligible(id)
      WHERE (next_holder IS NULL OR eligible.id=next_holder)
        AND (department<>'mandate' OR eligible.id IS DISTINCT FROM job.bridger_id)
        AND (department<>'forensic' OR (
          eligible.id IS DISTINCT FROM job.mandate_id AND eligible.id IS DISTINCT FROM job.attorney_id
          AND (NEW.action<>'confirm_connection' OR eligible.id IS DISTINCT FROM job.bridger_id)));
  END IF;
  IF who IS NOT NULL THEN
    PERFORM weave_work_alert(who,'bridging_review',subject,body,'/weave/carrier/bridging');
  END IF;
  IF worker_note IS NOT NULL THEN
    PERFORM weave_work_alert(ARRAY(SELECT id FROM users WHERE id=job.bridger_id AND role='bridger'
      AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=users.id AND l.active AND l.employment_status='active')),
      'bridging_update',subject,worker_note,'/weave/market/prospects');
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS weave_hope_work_event_alert ON hope_bridging_events;
CREATE TRIGGER weave_hope_work_event_alert AFTER INSERT ON hope_bridging_events
FOR EACH ROW EXECUTE FUNCTION public.weave_hope_work_event_alert();

CREATE OR REPLACE FUNCTION public.weave_reach_work_alert(
  request_id uuid, event text, manager uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SET search_path TO public,pg_temp AS $$
DECLARE
  job weave_reach_delivery_requests%ROWTYPE;
  subject text;
  body text;
  department text;
  worker boolean:=false;
  team boolean:=false;
  region boolean:=false;
  intake_window text;
BEGIN
  SELECT * INTO job FROM weave_reach_delivery_requests WHERE id=request_id;
  -- Keep anonymous generic delivery and item requests on their existing private tracker.
  IF job.request_kind IS DISTINCT FROM 'lawful_task' THEN RETURN; END IF;
  CASE event
    WHEN 'submitted' THEN subject:='Physical request awaiting costing'; body:='Forensics can review new physical requests in the costing queue.'; department:='forensic';
      -- Public submissions remain distinct requests; only the routine inbox nudge is coalesced.
      intake_window:=floor(EXTRACT(EPOCH FROM now())/900)::text;
    WHEN 'quoted' THEN subject:='Physical request ready for a ticket'; body:='Mandate can review the recorded quote and issue a ticket.'; department:='mandate';
    WHEN 'ticket_issued' THEN subject:='Physical request ticket issued'; body:='The request is waiting for the requester to accept privately.';
    WHEN 'requester_accepted' THEN subject:='Physical request accepted'; body:='Mandate can review the accepted request and its release requirements.'; department:='mandate';
    WHEN 'referred' THEN subject:='Physical job obstacle referred'; body:='The assigned Regional Manager can review this obstacle.'; region:=true;
    WHEN 'deferred_accepted' THEN subject:='Physical job terms accepted'; body:='The requester accepted the terms. Work still needs verified release.'; department:='mandate'; region:=true;
    WHEN 'funding_confirmed' THEN subject:='Physical request released'; body:='Work is released. Any accepted deferred balance remains unpaid.'; department:='mandate'; region:=true;
    WHEN 'posted' THEN subject:='Regional Agent job posted'; body:='An eligible Agent can open the published job in Reach and Delivery.'; team:=true; region:=true;
    WHEN 'assigned' THEN subject:='Physical job assigned'; body:='The assigned Agent can review the job before starting.'; worker:=true; region:=true;
    WHEN 'proof' THEN subject:='Physical work evidence awaiting Forensics'; body:='Independent Forensics review is required. No payment changed.'; department:='forensic';
    WHEN 'proof_returned' THEN subject:='Physical work evidence returned'; body:='The assigned Agent can review the correction and submit evidence again.'; worker:=true;
    WHEN 'proof_verified' THEN subject:='Physical work verified'; body:='Forensics recorded completion. Agent fees and Client repayment are separate.'; worker:=true; region:=true;
    WHEN 'fee_paid' THEN subject:='Agent fee recorded paid'; body:='Forensics recorded a verified Agent payment. No transfer was initiated by this notice.'; worker:=true;
    WHEN 'client_settled' THEN subject:='Client repayment recorded'; body:='Forensics recorded the verified repayment separately from the Agent fee.'; region:=true;
    ELSE RETURN;
  END CASE;
  PERFORM weave_work_alert(ARRAY(SELECT id FROM users WHERE role='admin' AND is_active),'physical_work',subject,body,'/admin/control-center',intake_window);
  IF department IS NOT NULL THEN
    PERFORM weave_work_alert(ARRAY(SELECT id FROM weave_work_active_department(department,false) AS eligible(id)
      WHERE department<>'forensic' OR id IS DISTINCT FROM job.assigned_agent_id),'physical_work',subject,body,'/weave/reach-delivery?view='||department,intake_window);
  END IF;
  IF manager IS NULL THEN SELECT regional_manager_id INTO manager FROM weave_reach_physical_job_records WHERE weave_reach_physical_job_records.request_id=weave_reach_work_alert.request_id; END IF;
  IF region AND manager IS NOT NULL
    AND (NOT worker OR manager IS DISTINCT FROM job.assigned_agent_id)
    AND (department IS NULL OR NOT EXISTS(SELECT 1 FROM weave_work_active_department(department,false) AS eligible(id) WHERE id=manager)) THEN
    PERFORM weave_work_alert(ARRAY(SELECT u.id FROM users u JOIN weave_regional_manager_appointments m ON m.user_id=u.id
      WHERE u.id=manager AND u.role IN ('agent','bridger') AND m.status='active'
      AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')),
      'physical_work',subject,body,'/weave/reach-delivery?view=regional');
  END IF;
  IF (worker AND job.assigned_agent_id IS NOT NULL) OR team THEN
    PERFORM weave_work_alert(ARRAY(SELECT u.id FROM users u WHERE u.role='agent' AND
      (worker AND u.id=job.assigned_agent_id OR team AND EXISTS(
        SELECT 1 FROM weave_regional_manager_agents a JOIN weave_regional_manager_appointments m ON m.user_id=a.regional_manager_user_id
        JOIN users manager_account ON manager_account.id=m.user_id AND manager_account.is_active
        WHERE a.regional_manager_user_id=manager AND a.agent_user_id=u.id AND a.status='active' AND m.status='active'))
      AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')
      AND (NOT team OR u.id IS DISTINCT FROM manager)), 'physical_work',subject,body,'/weave/reach-delivery?view=agent');
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.weave_reach_request_alerts()
RETURNS trigger LANGUAGE plpgsql SET search_path TO public,pg_temp AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status='submitted' THEN PERFORM weave_reach_work_alert(NEW.id,'submitted'); END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('quoted','ticket_issued','requester_accepted','assigned') THEN
    PERFORM weave_reach_work_alert(NEW.id,NEW.status);
  END IF;
  RETURN NEW;
END
$$;
CREATE OR REPLACE FUNCTION public.weave_reach_record_alerts()
RETURNS trigger LANGUAGE plpgsql SET search_path TO public,pg_temp AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.regional_manager_id IS NOT NULL AND NEW.posted_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'referred',NEW.regional_manager_id); END IF;
    IF NEW.received_at_release IS NOT NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'funding_confirmed',NEW.regional_manager_id); END IF;
    IF NEW.evidence_submitted_at IS NOT NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'proof',NEW.regional_manager_id); END IF;
  ELSE
    IF NEW.regional_manager_id IS DISTINCT FROM OLD.regional_manager_id AND NEW.regional_manager_id IS NOT NULL AND NEW.posted_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'referred',NEW.regional_manager_id); END IF;
    IF NEW.pay_later_accepted_at IS NOT NULL AND OLD.pay_later_accepted_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'deferred_accepted',NEW.regional_manager_id); END IF;
    IF NEW.received_at_release IS NOT NULL AND OLD.received_at_release IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'funding_confirmed',NEW.regional_manager_id); END IF;
    IF NEW.posted_at IS NOT NULL AND OLD.posted_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'posted',NEW.regional_manager_id); END IF;
    IF NEW.evidence_submitted_at IS NOT NULL AND OLD.evidence_submitted_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'proof',NEW.regional_manager_id); END IF;
    IF NEW.evidence_submitted_at IS NULL AND OLD.evidence_submitted_at IS NOT NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'proof_returned',NEW.regional_manager_id); END IF;
    IF NEW.evidence_verified_at IS NOT NULL AND OLD.evidence_verified_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'proof_verified',NEW.regional_manager_id); END IF;
    IF NEW.agent_paid_at IS NOT NULL AND OLD.agent_paid_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'fee_paid',NEW.regional_manager_id); END IF;
    IF NEW.settled_at IS NOT NULL AND OLD.settled_at IS NULL THEN PERFORM weave_reach_work_alert(NEW.request_id,'client_settled',NEW.regional_manager_id); END IF;
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS weave_reach_request_alerts ON weave_reach_delivery_requests;
CREATE TRIGGER weave_reach_request_alerts AFTER INSERT OR UPDATE ON weave_reach_delivery_requests
FOR EACH ROW EXECUTE FUNCTION public.weave_reach_request_alerts();
DROP TRIGGER IF EXISTS weave_reach_record_alerts ON weave_reach_physical_job_records;
CREATE TRIGGER weave_reach_record_alerts AFTER INSERT OR UPDATE ON weave_reach_physical_job_records
FOR EACH ROW EXECUTE FUNCTION public.weave_reach_record_alerts();
-- Keep the in-app alert helpers private to the owner and configured runtime.
REVOKE EXECUTE ON FUNCTION public.weave_work_alert(uuid[],text,text,text,text,text),
  public.weave_work_active_department(text,boolean),public.weave_hope_work_event_alert(),
  public.weave_reach_work_alert(uuid,text,uuid),public.weave_reach_request_alerts(),public.weave_reach_record_alerts() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
    GRANT EXECUTE ON FUNCTION public.weave_work_alert(uuid[],text,text,text,text,text),
      public.weave_work_active_department(text,boolean),public.weave_hope_work_event_alert(),
      public.weave_reach_work_alert(uuid,text,uuid),public.weave_reach_request_alerts(),public.weave_reach_record_alerts() TO weave_app;
  END IF;
END
$$;
COMMIT;
