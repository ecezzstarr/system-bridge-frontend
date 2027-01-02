import { getPool } from '@/lib/db'
import { ensureEmailOutreachSchema } from '@/lib/email-outreach'
import { ensureFlameSchema } from '@/lib/flame-schema'
import { ensureMarketTables } from '@/lib/market'
import type {EchoSalesCandidate,EchoSalesCoordination} from '@/lib/echo-model'
import {runEchoSalesCoordination,runEightSalesIntelligence as nativeEightSalesIntelligence} from '@/lib/native-file-folder-sales'
import { notifyUser } from '@/lib/deposit-notifications'

export const FILE_FOLDER_WEEKLY_SALES_TARGET_DEFAULT = 1
export const FILE_FOLDER_SALES_MANAGER_TIMEZONE = 'Africa/Lagos'

type SalesManagerConfig = {
  enabled: boolean
  weekly_target: number
  echo_active: boolean
  updated_at?: string
}

export type FileFolderSalesMetrics = {
  weekStart: string
  weekEnd: string
  daysRemaining: number
  confirmedSales: number
  confirmedValueTrx: number
  unpricedConfirmedSales: number
  remainingSales: number
  directPurchasesPending: number
  bridgeDepositsPending: number
  emailSent: number
  emailReplied: number
  emailFailed: number
  whatsappPending: number
  whatsappSent: number
  whatsappOpened: number
  whatsappResponded: number
  whatsappConverted: number
  contactableEmailLeads: number
  availableWhatsappProspects: number
  activeBridgers: number
  crossingsOpened: number
}

export async function ensureFileFolderSalesManagerSchema() {
  await ensureFlameSchema()
  await ensureEmailOutreachSchema()
  await ensureMarketTables()
  const pool = getPool()

  await pool.query(`
    CREATE TABLE IF NOT EXISTS weave_file_folder_sales_manager (
      id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      enabled boolean NOT NULL DEFAULT true,
      weekly_target integer NOT NULL DEFAULT 1 CHECK (weekly_target >= 1 AND weekly_target <= 1000),
      echo_active boolean NOT NULL DEFAULT true,
      updated_by uuid,
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `)
  await pool.query(`
    INSERT INTO weave_file_folder_sales_manager (id,enabled,weekly_target,echo_active)
    VALUES (1,true,$1,true)
    ON CONFLICT (id) DO NOTHING
  `, [FILE_FOLDER_WEEKLY_SALES_TARGET_DEFAULT])

  await pool.query(`
    CREATE TABLE IF NOT EXISTS weave_file_folder_sales_reports (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      week_start date NOT NULL,
      report_date date NOT NULL,
      status varchar(24) NOT NULL,
      weekly_target integer NOT NULL,
      confirmed_sales integer NOT NULL DEFAULT 0,
      remaining_sales integer NOT NULL DEFAULT 0,
      metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
      echo_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
      eight_analysis jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      UNIQUE (report_date)
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_weave_file_folder_sales_reports_week
    ON weave_file_folder_sales_reports(week_start,report_date DESC)
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS weave_file_folder_sales_actions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      week_start date NOT NULL,
      action_key varchar(255) NOT NULL,
      priority varchar(16) NOT NULL DEFAULT 'normal',
      channel varchar(24) NOT NULL,
      action_type varchar(64) NOT NULL,
      owner_role varchar(24) NOT NULL,
      owner_id uuid,
      target_ref varchar(255),
      reason text NOT NULL,
      instruction text NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'open',
      due_at timestamptz,
      completed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      UNIQUE (week_start,action_key)
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_weave_file_folder_sales_actions_open
    ON weave_file_folder_sales_actions(status,priority,due_at,created_at)
  `)
}

export async function getFileFolderSalesManagerConfig(): Promise<SalesManagerConfig> {
  const result = await getPool().query(
    `SELECT enabled,weekly_target,echo_active,updated_at
     FROM weave_file_folder_sales_manager
     WHERE id=1`,
  )
  if(!result.rows[0])throw Error('Sales Manager must be commissioned by Administrations.')
  return result.rows[0]
}

async function salesClock() {
  const result = await getPool().query(
    `SELECT
       to_char(date_trunc('week', timezone($1,now())), 'YYYY-MM-DD') AS week_start,
       to_char(date_trunc('week', timezone($1,now())) + interval '6 days', 'YYYY-MM-DD') AS week_end,
       GREATEST(0,((date_trunc('week', timezone($1,now()))::date + 6) - timezone($1,now())::date))::int AS days_remaining`,
    [FILE_FOLDER_SALES_MANAGER_TIMEZONE],
  )
  return result.rows[0]
}

export async function collectFileFolderSalesMetrics(weeklyTarget?: number): Promise<FileFolderSalesMetrics> {
  const pool = getPool()
  const config = await getFileFolderSalesManagerConfig()
  const target = Math.max(1, Number(weeklyTarget || config.weekly_target || FILE_FOLDER_WEEKLY_SALES_TARGET_DEFAULT))
  const clock = await salesClock()
  const weekStart = String(clock.week_start)
  const weekEnd = String(clock.week_end)

  const [sales, directPending, bridgePending, email, whatsapp, supply, bridgers, crossings] = await Promise.all([
    pool.query(
      `WITH sales AS (
         SELECT NULLIF(TRIM(file_number),'') AS sale_key,amount_trx::numeric AS amount,confirmed_at AS sold_at
         FROM file_folder_purchases WHERE status='confirmed' AND confirmed_at IS NOT NULL
           AND confirmed_at<=now() AND confirmed_by IS NOT NULL
         UNION ALL
         SELECT NULLIF(TRIM(file_number),'') AS sale_key,tier_trx::numeric AS amount,verified_at AS sold_at
         FROM bridge_deposits WHERE status='approved' AND verified_at IS NOT NULL AND verified_at<=now()
       ), unique_folders AS (
         SELECT sale_key,MIN(sold_at) AS first_sale,
          CASE WHEN COUNT(*) FILTER(WHERE amount IS NULL OR amount<=0)=0 AND MIN(amount)=MAX(amount)
            THEN MIN(amount) ELSE NULL END AS consistent_amount
         FROM sales WHERE sale_key IS NOT NULL GROUP BY sale_key
       ) SELECT COUNT(*)::int AS confirmed_sales,
          COALESCE(SUM(consistent_amount),0)::numeric AS confirmed_value,
          COUNT(*) FILTER(WHERE consistent_amount IS NULL)::int AS unpriced_sales
       FROM unique_folders WHERE (first_sale AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date`,
      [FILE_FOLDER_SALES_MANAGER_TIMEZONE, weekStart, weekEnd],
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM file_folder_purchases
       WHERE status='pending_admin_confirmation'`,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM bridge_deposits
       WHERE status='pending'`,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE o.status='sent' AND (sent_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date)::int AS sent,
         COUNT(*) FILTER (WHERE o.status='replied' AND replied_at IS NOT NULL AND (replied_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date)::int AS replied,
         COUNT(*) FILTER (WHERE o.status='failed' AND (o.created_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date)::int AS failed
       FROM weave_email_outreach o JOIN weave_email_prospect_leads l ON l.id=o.lead_id
       WHERE l.contactable=true AND NULLIF(TRIM(l.consent_basis),'') IS NOT NULL`,
      [FILE_FOLDER_SALES_MANAGER_TIMEZONE, weekStart, weekEnd],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status='pending')::int AS pending,
         COUNT(*) FILTER (WHERE status='sent')::int AS sent,
         COUNT(*) FILTER (WHERE status='opened')::int AS opened,
         COUNT(*) FILTER (WHERE status='responded')::int AS responded,
         COUNT(*) FILTER (WHERE status='converted' AND (last_activity_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date)::int AS converted
       FROM market_prospect_outreach`,
      [FILE_FOLDER_SALES_MANAGER_TIMEZONE, weekStart, weekEnd],
    ),
    pool.query(
      `SELECT
         (SELECT COUNT(*)::int
          FROM weave_email_prospect_leads
          WHERE contactable=true AND NULLIF(TRIM(consent_basis),'') IS NOT NULL
            AND status IN ('available','contacted')) AS email_leads,
         (SELECT COUNT(*)::int
          FROM market_prospect_contacts c
          WHERE c.status='available'
            AND COALESCE(NULLIF(TRIM(c.whatsapp_number),''),NULLIF(TRIM(c.phone),'')) IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM market_prospect_outreach o WHERE o.contact_id=c.id)) AS whatsapp_prospects`,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM users
       WHERE role='bridger'
         AND COALESCE(is_active,true)=true`,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM chatgpt_bridge_sessions
       WHERE opened_at IS NOT NULL
         AND (opened_at AT TIME ZONE $1)::date BETWEEN $2::date AND $3::date`,
      [FILE_FOLDER_SALES_MANAGER_TIMEZONE, weekStart, weekEnd],
    ),
  ])

  const confirmedSales = Number(sales.rows[0]?.confirmed_sales || 0)
  return {
    weekStart,
    weekEnd,
    daysRemaining: Number(clock.days_remaining || 0),
    confirmedSales,
    confirmedValueTrx: Number(sales.rows[0]?.confirmed_value || 0),
    unpricedConfirmedSales: Number(sales.rows[0]?.unpriced_sales || 0),
    remainingSales: Math.max(0, target - confirmedSales),
    directPurchasesPending: Number(directPending.rows[0]?.count || 0),
    bridgeDepositsPending: Number(bridgePending.rows[0]?.count || 0),
    emailSent: Number(email.rows[0]?.sent || 0),
    emailReplied: Number(email.rows[0]?.replied || 0),
    emailFailed: Number(email.rows[0]?.failed || 0),
    whatsappPending: Number(whatsapp.rows[0]?.pending || 0),
    whatsappSent: Number(whatsapp.rows[0]?.sent || 0),
    whatsappOpened: Number(whatsapp.rows[0]?.opened || 0),
    whatsappResponded: Number(whatsapp.rows[0]?.responded || 0),
    whatsappConverted: Number(whatsapp.rows[0]?.converted || 0),
    contactableEmailLeads: Number(supply.rows[0]?.email_leads || 0),
    availableWhatsappProspects: Number(supply.rows[0]?.whatsapp_prospects || 0),
    activeBridgers: Number(bridgers.rows[0]?.count || 0),
    crossingsOpened: Number(crossings.rows[0]?.count || 0),
  }
}

async function collectEchoSalesCandidates(): Promise<EchoSalesCandidate[]> {
  const pool = getPool()
  const candidates: EchoSalesCandidate[] = []

  const [directPurchases, bridgeDeposits, whatsapp, email] = await Promise.all([
    pool.query(
      `SELECT id,created_at,
         EXTRACT(EPOCH FROM (NOW()-created_at))/3600 AS age_hours
       FROM file_folder_purchases
       WHERE status='pending_admin_confirmation'
       ORDER BY created_at ASC
       LIMIT 12`,
    ),
    pool.query(
      `SELECT id,bridger_id,created_at,
         EXTRACT(EPOCH FROM (NOW()-created_at))/3600 AS age_hours
       FROM bridge_deposits
       WHERE status='pending'
       ORDER BY created_at ASC
       LIMIT 12`,
    ),
    pool.query(
      `SELECT
         o.id,o.status,o.bridger_id,o.last_activity_at,
         EXTRACT(EPOCH FROM (NOW()-o.last_activity_at))/3600 AS age_hours
       FROM market_prospect_outreach o
       JOIN market_prospect_contacts c ON c.id=o.contact_id
       JOIN users u ON u.id=o.bridger_id AND u.role='bridger' AND u.is_active=true
       WHERE o.status IN ('sent','opened','responded')
         AND (
           (o.status='responded' AND o.last_activity_at < NOW()-INTERVAL '6 hours')
           OR (o.status='opened' AND o.last_activity_at < NOW()-INTERVAL '24 hours')
           OR (o.status='sent' AND o.last_activity_at < NOW()-INTERVAL '48 hours')
         )
       ORDER BY
         CASE o.status WHEN 'responded' THEN 0 WHEN 'opened' THEN 1 ELSE 2 END,
         o.last_activity_at ASC
       LIMIT 24`,
    ),
    pool.query(
      `SELECT
         o.id,o.status,o.actor_id,u.role AS actor_role,o.sent_at,o.replied_at,
         EXTRACT(EPOCH FROM (NOW()-COALESCE(o.replied_at,o.sent_at,o.created_at)))/3600 AS age_hours
       FROM weave_email_outreach o
       JOIN weave_email_prospect_leads l ON l.id=o.lead_id
       JOIN users u ON u.id=o.actor_id
       WHERE l.contactable=true AND NULLIF(TRIM(l.consent_basis),'') IS NOT NULL
         AND u.is_active=true AND u.role IN ('admin','bridger') AND (
         (o.status='replied' AND o.replied_at IS NOT NULL)
         OR (o.status='sent' AND o.sent_at < NOW()-INTERVAL '72 hours')
       )
       ORDER BY
         CASE WHEN o.replied_at IS NOT NULL THEN 0 ELSE 1 END,
         COALESCE(o.replied_at,o.sent_at,o.created_at) ASC
       LIMIT 24`,
    ),
  ])

  for (const row of directPurchases.rows) {
    candidates.push({
      key: `purchase:${row.id}:verify`,
      channel: 'admin',
      stage: 'purchase_pending_verification',
      ownerRole: 'admin',
      targetRef: String(row.id),
      ageHours: Number(row.age_hours || 0),
      evidence: 'A File Folder payment proof is awaiting verification.',
    })
  }
  for (const row of bridgeDeposits.rows) {
    candidates.push({
      key: `bridge-deposit:${row.id}:verify`,
      channel: 'admin',
      stage: 'bridge_payment_pending',
      ownerRole: 'admin',
      targetRef: String(row.id),
      ageHours: Number(row.age_hours || 0),
      evidence: 'A Bridger-guided File Folder proof is awaiting verification.',
    })
  }
  for (const row of whatsapp.rows) {
    candidates.push({
      key: `whatsapp:${row.id}:${row.status}`,
      channel: 'whatsapp',
      stage: String(row.status),
      ownerRole: 'bridger',
      ownerId: row.bridger_id ? String(row.bridger_id) : null,
      targetRef: String(row.id),
      ageHours: Number(row.age_hours || 0),
      evidence: 'An existing messaging movement requires a permission review.',
    })
  }
  for (const row of email.rows) {
    const role = row.actor_role === 'bridger' ? 'bridger' : 'admin'
    candidates.push({
      key: `email:${row.id}:${row.replied_at ? 'replied' : 'stale'}`,
      channel: 'email',
      stage: row.replied_at ? 'replied' : 'sent_no_reply',
      ownerRole: role,
      ownerId: row.actor_id ? String(row.actor_id) : null,
      targetRef: String(row.id),
      ageHours: Number(row.age_hours || 0),
      evidence: row.replied_at
        ? 'A consent-eligible email response requires human review.'
        : 'A consent-eligible email record has no reply after 72 hours.',
    })
  }

  return candidates.slice(0, 60)
}

function managerStatus(metrics: FileFolderSalesMetrics, weeklyTarget: number) {
  if (metrics.confirmedSales >= weeklyTarget) return 'target_met'
  if (metrics.daysRemaining <= 1) return 'critical'
  if (metrics.daysRemaining <= 3) return 'at_risk'
  if (metrics.emailReplied + metrics.whatsappResponded + metrics.directPurchasesPending + metrics.bridgeDepositsPending > 0) return 'on_track'
  return 'needs_pipeline'
}

async function persistEchoActions(weekStart: string, echo: EchoSalesCoordination) {
  const pool = getPool()
  const newlyInserted: Array<{id:string;owner_id:string|null;owner_role:string;priority:string;instruction:string}> = []

  for (const action of echo.actions) {
    const result = await pool.query(
      `INSERT INTO weave_file_folder_sales_actions (
         week_start,action_key,priority,channel,action_type,owner_role,owner_id,target_ref,
         reason,instruction,status,due_at,updated_at
       )
       VALUES ($1::date,$2,$3::varchar,$4,$5,$6,$7::uuid,$8,$9,$10,'open',
         CASE WHEN $3::varchar IN ('urgent','high') THEN NOW()+INTERVAL '6 hours' ELSE NOW()+INTERVAL '24 hours' END,
         NOW()
       )
       ON CONFLICT (week_start,action_key) DO UPDATE SET
         priority=EXCLUDED.priority,
         reason=EXCLUDED.reason,
         instruction=EXCLUDED.instruction,
         due_at=CASE
           WHEN weave_file_folder_sales_actions.status='open' THEN LEAST(weave_file_folder_sales_actions.due_at,EXCLUDED.due_at)
           ELSE weave_file_folder_sales_actions.due_at
         END,
         updated_at=NOW()
       RETURNING id,owner_id,owner_role,priority,instruction,(xmax=0) AS inserted`,
      [
        weekStart,
        action.key,
        action.priority,
        action.channel,
        action.actionType,
        action.ownerRole,
        action.ownerId || null,
        action.targetRef || null,
        action.reason,
        action.instruction,
      ],
    )
    const row = result.rows[0]
    if (row?.inserted) newlyInserted.push(row)
  }

  const activeAdmins = newlyInserted.some(row => !row.owner_id && row.owner_role === 'admin')
    ? (await pool.query(`SELECT id FROM users WHERE role='admin' AND COALESCE(is_active,true)=true`)).rows
    : []

  for (const action of newlyInserted) {
    const recipients = action.owner_id
      ? [String(action.owner_id)]
      : action.owner_role === 'admin'
        ? activeAdmins.map(row => String(row.id))
        : []

    for (const recipient of recipients) {
      await notifyUser(recipient, {
        type: 'echo_sales_manager_action',
        title: action.priority === 'urgent' ? 'Echo: urgent File Folder movement' : 'Echo: File Folder follow-up',
        content: String(action.instruction).slice(0, 500),
        link: action.owner_role === 'admin' ? '/admin/file-folder-sales-manager' : '/bridger/presence',
        fromUserName: 'Echo',
      })
    }
  }
}

async function runEightSalesIntelligence(
  weeklyTarget: number,
  metrics: FileFolderSalesMetrics,
  echo: EchoSalesCoordination,
) {
  // Native, evidence-ordered single largest measurable bottleneck; no external provider.
  return nativeEightSalesIntelligence(weeklyTarget,metrics,echo)
}

export async function runFileFolderSalesManager() {
  const config = await getFileFolderSalesManagerConfig()
  const metrics = await collectFileFolderSalesMetrics(config.weekly_target)

  if (!config.enabled) {
    return { enabled: false, config, metrics, status: 'paused' }
  }

  const candidates = await collectEchoSalesCandidates()
  const echo = config.echo_active
    ? await runEchoSalesCoordination({
        weeklyTarget: config.weekly_target,
        confirmedSales: metrics.confirmedSales,
        remainingSales: metrics.remainingSales,
        daysRemaining: metrics.daysRemaining,
        metrics,
        candidates,
      })
    : { summary: 'Echo sales coordination is paused by Administrations.', actions: [] }

  await persistEchoActions(metrics.weekStart, echo)
  const eight = await runEightSalesIntelligence(config.weekly_target, metrics, echo)
  const status = managerStatus(metrics, config.weekly_target)

  const pool = getPool()
  await pool.query(
    `INSERT INTO weave_file_folder_sales_reports (
       week_start,report_date,status,weekly_target,confirmed_sales,remaining_sales,
       metrics,echo_summary,eight_analysis,updated_at
     )
     VALUES (
       $1::date,(timezone($2,now()))::date,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,NOW()
     )
     ON CONFLICT (report_date) DO UPDATE SET
       week_start=EXCLUDED.week_start,
       status=EXCLUDED.status,
       weekly_target=EXCLUDED.weekly_target,
       confirmed_sales=EXCLUDED.confirmed_sales,
       remaining_sales=EXCLUDED.remaining_sales,
       metrics=EXCLUDED.metrics,
       echo_summary=EXCLUDED.echo_summary,
       eight_analysis=EXCLUDED.eight_analysis,
       updated_at=NOW()`,
    [
      metrics.weekStart,
      FILE_FOLDER_SALES_MANAGER_TIMEZONE,
      status,
      config.weekly_target,
      metrics.confirmedSales,
      metrics.remainingSales,
      JSON.stringify(metrics),
      JSON.stringify(echo),
      JSON.stringify(eight),
    ],
  )

  return {
    enabled: true,
    config,
    status,
    metrics,
    echo,
    eight,
    candidateCount: candidates.length,
  }
}

/** Revalidate the persisted display queue against original rows. This does not
 * complete/dismiss movements, change consent, contact anyone or approve proof.
 * A bounded candidate scan is not evidence that a persisted row disappeared. */
async function readCurrentActionEvidence(actions:any[],weekStart:string){
 const open=actions.filter(a=>a.status==='open')
 if(!open.length)return actions.map(a=>({...a,evidence_state:'historical'}))
 let states=new Map<string,string>()
 try{
  const evidence=await getPool().query(`
   SELECT a.id,
    CASE
     WHEN a.channel='admin' AND a.action_type='verify_purchase' AND a.owner_role='admin' AND a.owner_id IS NULL AND a.action_key='purchase:'||a.target_ref||':verify' THEN
      CASE WHEN p.id IS NULL THEN 'unverified' WHEN p.status='pending_admin_confirmation' THEN 'reviewable' WHEN p.status='confirmed' AND p.confirmed_at IS NOT NULL AND p.confirmed_by IS NOT NULL THEN 'proof_confirmed' WHEN p.status IS NULL THEN 'unverified' ELSE 'proof_status_changed' END
     WHEN a.channel='admin' AND a.action_type='verify_purchase' AND a.owner_role='admin' AND a.owner_id IS NULL AND a.action_key='bridge-deposit:'||a.target_ref||':verify' THEN
      CASE WHEN b.id IS NULL THEN 'unverified' WHEN b.status='pending' THEN 'reviewable' WHEN b.status='approved' AND b.verified_at IS NOT NULL THEN 'proof_confirmed' WHEN b.status IS NULL THEN 'unverified' ELSE 'proof_status_changed' END
     WHEN a.channel='email' AND a.action_type='review' AND a.owner_role IN ('admin','bridger') AND a.action_key IN ('email:'||a.target_ref||':replied','email:'||a.target_ref||':stale') THEN
      CASE WHEN e.id IS NULL OR l.id IS NULL THEN 'unverified'
       WHEN l.contactable=false THEN 'consent_revoked'
       WHEN l.contactable IS DISTINCT FROM true OR NULLIF(TRIM(l.consent_basis),'') IS NULL THEN 'unverified'
       WHEN eu.id IS NULL OR eu.is_active IS DISTINCT FROM true OR eu.role<>a.owner_role OR e.actor_id IS DISTINCT FROM a.owner_id THEN 'owner_changed'
       WHEN l.status IS NULL OR e.status IS NULL THEN 'unverified'
       WHEN l.status NOT IN ('available','contacted') THEN 'stage_changed'
       WHEN a.action_key='email:'||a.target_ref||':replied' AND e.status='replied' AND e.replied_at IS NOT NULL THEN 'reviewable'
       WHEN a.action_key='email:'||a.target_ref||':stale' AND e.status='sent' AND e.sent_at<NOW()-INTERVAL '72 hours' THEN 'reviewable'
       ELSE 'stage_changed' END
     WHEN a.channel='whatsapp' AND a.action_type='review' AND a.owner_role='bridger' AND a.action_key IN ('whatsapp:'||a.target_ref||':sent','whatsapp:'||a.target_ref||':opened','whatsapp:'||a.target_ref||':responded') THEN
      CASE WHEN w.id IS NULL OR c.id IS NULL THEN 'unverified'
       WHEN wu.id IS NULL OR wu.is_active IS DISTINCT FROM true OR wu.role<>'bridger' OR w.bridger_id IS DISTINCT FROM a.owner_id THEN 'owner_changed'
       WHEN c.status IS NULL OR w.status IS NULL OR w.last_activity_at IS NULL THEN 'unverified'
       WHEN c.status='converted' OR a.action_key IS DISTINCT FROM 'whatsapp:'||a.target_ref||':'||w.status THEN 'stage_changed'
       WHEN (w.status='responded' AND w.last_activity_at<NOW()-INTERVAL '6 hours') OR (w.status='opened' AND w.last_activity_at<NOW()-INTERVAL '24 hours') OR (w.status='sent' AND w.last_activity_at<NOW()-INTERVAL '48 hours') THEN 'reviewable'
       ELSE 'stage_changed' END
     ELSE 'unverified' END AS evidence_state
   FROM weave_file_folder_sales_actions a
   LEFT JOIN file_folder_purchases p ON a.action_key='purchase:'||a.target_ref||':verify' AND p.id::text=a.target_ref
   LEFT JOIN bridge_deposits b ON a.action_key='bridge-deposit:'||a.target_ref||':verify' AND b.id::text=a.target_ref
   LEFT JOIN weave_email_outreach e ON a.channel='email' AND e.id::text=a.target_ref
   LEFT JOIN weave_email_prospect_leads l ON l.id=e.lead_id
   LEFT JOIN users eu ON eu.id=e.actor_id
   LEFT JOIN market_prospect_outreach w ON a.channel='whatsapp' AND w.id::text=a.target_ref
   LEFT JOIN market_prospect_contacts c ON c.id=w.contact_id
   LEFT JOIN users wu ON wu.id=w.bridger_id
   WHERE a.id=ANY($1::uuid[]) AND a.week_start=$2::date AND a.status='open'`,[open.map(a=>a.id),weekStart])
  states=new Map(evidence.rows.map(row=>[String(row.id),String(row.evidence_state)]))
 }catch{/* Keep the historical rows, but fail closed on review controls. */}
 return actions.map(a=>({...a,evidence_state:a.status==='open'?(states.get(String(a.id))||'unverified'):'historical'}))
}

export async function getFileFolderSalesManagerSnapshot() {
  const config = await getFileFolderSalesManagerConfig()
  const metrics = await collectFileFolderSalesMetrics(config.weekly_target)
  const pool = getPool()

  const [reports, actions] = await Promise.all([
    pool.query(
      `SELECT *
       FROM weave_file_folder_sales_reports
       ORDER BY report_date DESC
       LIMIT 14`,
    ),
    pool.query(
      `SELECT *
       FROM weave_file_folder_sales_actions
       WHERE week_start=$1::date
       ORDER BY
         CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
         CASE status WHEN 'open' THEN 0 ELSE 1 END,
         due_at ASC NULLS LAST,
         created_at DESC
       LIMIT 100`,
      [metrics.weekStart],
    ),
  ])

  return {
    config,
    status: managerStatus(metrics, config.weekly_target),
    metrics,
    latestReport: reports.rows[0] || null,
    reports: reports.rows,
    actions: await readCurrentActionEvidence(actions.rows,metrics.weekStart),
  }
}

export async function updateFileFolderSalesManagerConfig(input: {
  weeklyTarget?: number
  enabled?: boolean
  echoActive?: boolean
  updatedBy?: string | null
}) {
  const current = await getFileFolderSalesManagerConfig()
  const weeklyTarget = input.weeklyTarget == null
    ? Number(current.weekly_target)
    : Math.max(1, Math.min(1000, Math.trunc(Number(input.weeklyTarget) || 1)))
  const enabled = input.enabled == null ? Boolean(current.enabled) : Boolean(input.enabled)
  const echoActive = input.echoActive == null ? Boolean(current.echo_active) : Boolean(input.echoActive)

  const result = await getPool().query(
    `UPDATE weave_file_folder_sales_manager
     SET weekly_target=$1,enabled=$2,echo_active=$3,updated_by=$4::uuid,updated_at=NOW()
     WHERE id=1
     RETURNING enabled,weekly_target,echo_active,updated_at`,
    [weeklyTarget, enabled, echoActive, input.updatedBy || null],
  )
  return result.rows[0]
}

export async function updateSalesActionStatus(actionId: string, status: 'completed' | 'dismissed') {
  const result = await getPool().query(
    `UPDATE weave_file_folder_sales_actions
     SET status=$2::varchar,
         completed_at=CASE WHEN $2::varchar='completed' THEN NOW() ELSE completed_at END,
         updated_at=NOW()
     WHERE id=$1::uuid
     RETURNING *`,
    [actionId, status],
  )
  return result.rows[0] || null
}
