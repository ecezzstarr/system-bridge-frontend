-- Owner-only additive migration. Apply to verified runtime schema on restored copy first.
-- Existing Client-funded Reach and Delivery and Hope Bridging remain independent.
CREATE TABLE IF NOT EXISTS weave_stability_outreach_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_name varchar(160) NOT NULL, service_area varchar(120) NOT NULL,
 public_address varchar(300) NOT NULL, assignment varchar(700) NOT NULL,
 reward_ngn numeric(14,2) NOT NULL CHECK(reward_ngn>0),
 transport_ngn numeric(14,2) NOT NULL DEFAULT 0 CHECK(transport_ngn>=0),
 regional_manager_id uuid NOT NULL, published_by uuid NOT NULL,
 draft_key varchar(64) UNIQUE,
 status varchar(20) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','available','claimed','review','verified','paid','cancelled')),
 funding_reference varchar(160), funded_by uuid, funded_at timestamptz,
 agent_id uuid, claimed_at timestamptz,
 evidence_reference varchar(160), interaction_summary varchar(1000), interaction_seconds integer CHECK(interaction_seconds>=300),
 followup_allowed boolean, submitted_at timestamptz, return_note varchar(400),
 mandate_id uuid, verified_at timestamptz, mandate_note varchar(400),
 payout_reference varchar(160), paid_by uuid, paid_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status IN ('draft','cancelled') OR (funding_reference IS NOT NULL AND funded_by IS NOT NULL AND funded_at IS NOT NULL)),
 CHECK(status NOT IN ('claimed','review','verified','paid') OR agent_id IS NOT NULL),
 CHECK(status NOT IN ('review','verified','paid') OR (submitted_at IS NOT NULL AND evidence_reference IS NOT NULL AND interaction_seconds>=300 AND followup_allowed IS TRUE)),
 CHECK(status NOT IN ('verified','paid') OR (verified_at IS NOT NULL AND mandate_id IS NOT NULL AND mandate_id<>agent_id)),
 CHECK(status<>'paid' OR (paid_at IS NOT NULL AND payout_reference IS NOT NULL AND paid_by IS NOT NULL AND paid_by<>agent_id AND paid_by<>mandate_id))
);
CREATE UNIQUE INDEX IF NOT EXISTS weave_stability_outreach_funding_unique ON weave_stability_outreach_jobs(lower(funding_reference)) WHERE funding_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS weave_stability_outreach_payout_unique ON weave_stability_outreach_jobs(lower(payout_reference)) WHERE payout_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS weave_stability_outreach_region_status ON weave_stability_outreach_jobs(regional_manager_id,status,updated_at DESC);
CREATE TABLE IF NOT EXISTS weave_stability_outreach_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES weave_stability_outreach_jobs(id),
 actor_id uuid NOT NULL, action varchar(32) NOT NULL, resulting_status varchar(20) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
-- No runtime DDL, grants, wallet credits or actual financial movements are performed.
