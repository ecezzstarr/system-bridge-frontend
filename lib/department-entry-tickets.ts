import { createHash, randomBytes } from 'node:crypto'
import { sql, getPool } from './db'
import { WEAVE_OPAY_ACCOUNT_NUMBER } from './opay-config'
import { generateCode, type Department } from './departmental-codes'
import { saturdayFreeEntryWindow } from './saturday-free-entry'
import { departmentEntryTicketPrice } from './department-entry-pricing'

export const DEPARTMENT_ENTRY_TICKET_VALID_HOURS = 24

export type DepartmentEntryTicketStatus =
  | 'PRESENTED'
  | 'PAYMENT_PENDING'
  | 'VERIFYING'
  | 'CODE_ISSUED'
  | 'REJECTED'
  | 'EXPIRED'

export async function ensureDepartmentEntryTicketSchema() {
  const [installed] = await sql`SELECT COUNT(*)=28 AND EXISTS (SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('idx_entry_reconciliation_original_reference') AND i.indrelid=to_regclass('departmental_entry_tickets') AND i.indisunique AND i.indisvalid) AS ready
 FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid
 WHERE c.oid=to_regclass('departmental_entry_tickets') AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
 AND a.attname IN ('id','ticket_number','access_token_hash','department','status','price_flame_coin','trx_ngn_rate','amount_ngn','opay_account_number','payer_name','payer_email','payer_phone','payment_reference','payment_submitted_at','verified_by','verified_at','rejected_reason','expires_at','created_at','updated_at','price_usd','usd_ngn_rate','reconciliation_original_reference','reconciliation_credit_ngn','reconciliation_original_quote','reconciliation_authorized_by','reconciliation_authorized_at','reconciliation_checkout_url')`
  if (installed?.ready === true) return
  await sql`
    CREATE TABLE IF NOT EXISTS departmental_entry_tickets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_number VARCHAR(48) UNIQUE NOT NULL,
      access_token_hash VARCHAR(128) UNIQUE NOT NULL,
      department VARCHAR(20) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'PRESENTED',
      price_flame_coin NUMERIC(30,8) NOT NULL,
      trx_ngn_rate NUMERIC(30,8) NOT NULL,
      amount_ngn NUMERIC(30,2) NOT NULL,
      opay_account_number VARCHAR(32) NOT NULL,
      payer_name VARCHAR(255),
      payer_email VARCHAR(255),
      payer_phone VARCHAR(80),
      payment_reference VARCHAR(255) UNIQUE,
      payment_submitted_at TIMESTAMPTZ,
      verified_by UUID,
      verified_at TIMESTAMPTZ,
      rejected_reason TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE departmental_entry_tickets
    ADD COLUMN IF NOT EXISTS price_usd NUMERIC(30,2),
    ADD COLUMN IF NOT EXISTS usd_ngn_rate NUMERIC(30,8),
    ADD COLUMN IF NOT EXISTS reconciliation_original_reference VARCHAR(255),
    ADD COLUMN IF NOT EXISTS reconciliation_credit_ngn NUMERIC(30,2),
    ADD COLUMN IF NOT EXISTS reconciliation_original_quote JSONB,
    ADD COLUMN IF NOT EXISTS reconciliation_authorized_by UUID,
    ADD COLUMN IF NOT EXISTS reconciliation_authorized_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reconciliation_checkout_url TEXT`
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_entry_reconciliation_original_reference
    ON departmental_entry_tickets(reconciliation_original_reference)
    WHERE reconciliation_original_reference IS NOT NULL`
  // Shared departmental_codes is migrated by the database owner, not the runtime app.
  await sql`CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_status ON departmental_entry_tickets(status)`
  await sql`CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_department ON departmental_entry_tickets(department)`
  await sql`CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_created_at ON departmental_entry_tickets(created_at DESC)`
}

function hashAccessToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function createTicketNumber(department: Department) {
  const suffix = randomBytes(6).toString('hex').toUpperCase()
  return `ENTRY-${department === 'AGENT' ? 'A' : 'B'}-${suffix}`
}

async function notifyAdmins(title: string, content: string) {
  try {
    await sql`
      INSERT INTO notifications (user_id, type, title, content, from_user_name, link)
      SELECT
        id,
        'department_entry',
        ${title},
        ${content},
        'WEAVE Department Entry',
        '/admin/departmental-registration'
      FROM users
      WHERE role = 'admin'
        AND COALESCE(is_active, true) = true
    `
  } catch (error) {
    console.error('[department-entry] admin notification failed:', error)
  }
}


/**
 * Issue a zero-cost Saturday entry and one-use departmental code atomically.
 * No payment record is invented and no Paystack checkout is opened.
 * Codes expire at 10:00 UTC+01:00 on the same Saturday.
 */
async function createSaturdayFreeEntryTicket(department: Department, closesAt: string) {
  const accessToken = randomBytes(32).toString('hex')
  const accessTokenHash = hashAccessToken(accessToken)

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const ticketNumber = createTicketNumber(department)
    const code = generateCode(department)
    const connection = await getPool().connect()
    try {
      await connection.query('BEGIN')
      const inserted = await connection.query(
        `INSERT INTO departmental_entry_tickets
           (ticket_number, access_token_hash, department, status, price_flame_coin,
            trx_ngn_rate, amount_ngn, opay_account_number, verified_at, expires_at)
         VALUES ($1,$2,$3,'CODE_ISSUED',0,0,0,$4,NOW(),$5::timestamptz)
         RETURNING *`,
        [ticketNumber, accessTokenHash, department, WEAVE_OPAY_ACCOUNT_NUMBER, closesAt],
      )
      const ticket = inserted.rows[0]
      const issued = await connection.query(
        `INSERT INTO departmental_codes
           (code, department, issued_by, expires_at, status, registration_request_id)
         VALUES ($1,$2,NULL,$3::timestamptz,'ACTIVE',$4::uuid)
         RETURNING id`,
        [code, department, closesAt, ticket.id],
      )
      await connection.query(
        `INSERT INTO departmental_audit_log
           (event, department, code_id, result, metadata)
         VALUES ('ISSUE_CODE',$1,$2::uuid,'SUCCESS',$3::jsonb)`,
        [department, issued.rows[0].id, JSON.stringify({
          source: 'flame_event_saturday_free_entry', ticketNumber, priceSystemSwitch: 0, closesAt,
        })],
      )
      await connection.query('COMMIT')

      await notifyAdmins(
        `Saturday free ${department} entry`,
        `A visitor received free entry ticket ${ticketNumber} and a one-use ${department} registration code. Offer: Saturday 08:00–10:00 UTC+01:00, Burning River. Ticket value: 0 TRX.`,
      )
      return { ticket: { ...ticket, departmental_code: code, departmental_code_status: 'ACTIVE' }, accessToken, rateSource: 'saturday_free_entry' }
    } catch (error: any) {
      await connection.query('ROLLBACK').catch(() => {})
      if (error?.code === '23505') continue
      throw error
    } finally {
      connection.release()
    }
  }

  throw new Error('Unable to create free Saturday Department Entry Ticket')
}

export async function createDepartmentEntryTicket(department: Department) {
  await ensureDepartmentEntryTicketSchema()
  const saturdayOffer = saturdayFreeEntryWindow()
  if (saturdayOffer.active && saturdayOffer.closesAt) {
    return createSaturdayFreeEntryTicket(department, saturdayOffer.closesAt)
  }

  const accessToken = randomBytes(32).toString('hex')
  const accessTokenHash = hashAccessToken(accessToken)
  const priceUsd = departmentEntryTicketPrice(department)
  const response = await fetch(
    'https://api.coingecko.com/api/v3/simple/price?ids=tron&vs_currencies=usd,ngn',
    { next: { revalidate: 60 }, signal: AbortSignal.timeout(8000) },
  )
  if (!response.ok) throw new Error('Live USD checkout quote unavailable. Try again shortly.')
  const data = await response.json()
  const rateNgnPerTrx = Number(data?.tron?.ngn)
  const rateUsdPerTrx = Number(data?.tron?.usd)
  if (![rateNgnPerTrx, rateUsdPerTrx].every(rate => Number.isFinite(rate) && rate > 0)) {
    throw new Error('Live USD checkout quote unavailable. Try again shortly.')
  }
  const rateNgnPerUsd = rateNgnPerTrx / rateUsdPerTrx
  const amountNgn = Math.round(priceUsd * rateNgnPerUsd * 100) / 100
  // Existing loans are repaid through the legacy TRX-denominated ledger.
  const legacyLoanPrincipal = Math.round(amountNgn / rateNgnPerTrx * 1e6) / 1e6

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const ticketNumber = createTicketNumber(department)
    try {
      const rows = await sql`
        INSERT INTO departmental_entry_tickets (
          ticket_number,
          access_token_hash,
          department,
          status,
          price_flame_coin,
          trx_ngn_rate,
          price_usd,
          usd_ngn_rate,
          amount_ngn,
          opay_account_number,
          expires_at
        )
        VALUES (
          ${ticketNumber},
          ${accessTokenHash},
          ${department},
          'PRESENTED',
          ${legacyLoanPrincipal},
          ${rateNgnPerTrx},
          ${priceUsd},
          ${rateNgnPerUsd},
          ${amountNgn},
          ${WEAVE_OPAY_ACCOUNT_NUMBER},
          NOW() + INTERVAL '24 hours'
        )
        RETURNING *
      `

      const ticket = rows[0]
      await notifyAdmins(
        `New ${department} entry visitor`,
        `A visitor entered the ${department} ticket gate. Ticket ${ticketNumber} has been presented at USD ${priceUsd} (₦${amountNgn.toLocaleString()}).`
      )

      return {
        ticket,
        accessToken,
        rateSource: "live",
      }
    } catch (error: any) {
      if (error?.code === '23505') continue
      throw error
    }
  }

  throw new Error('Unable to create Department Entry Ticket')
}

export async function getDepartmentEntryTicket(accessToken: string) {
  await ensureDepartmentEntryTicketSchema()
  const hash = hashAccessToken(accessToken)

  const rows = await sql`
    SELECT
      t.*,
      dc.code AS departmental_code,
      dc.status AS departmental_code_status,
      dc.expires_at AS departmental_code_expires_at
    FROM departmental_entry_tickets t
    LEFT JOIN departmental_codes dc
      ON dc.registration_request_id = t.id
    WHERE t.access_token_hash = ${hash}
    ORDER BY dc.created_at DESC NULLS LAST
    LIMIT 1
  `

  if (!rows[0]) return null

  const ticket = rows[0]
  if (!ticket.reconciliation_original_reference && !ticket.payment_reference && new Date(ticket.expires_at).getTime() < Date.now() && ticket.status === 'PRESENTED') {
    await sql`
      UPDATE departmental_entry_tickets
      SET status = 'EXPIRED', updated_at = NOW()
      WHERE id = ${ticket.id}::uuid
        AND status='PRESENTED' AND reconciliation_original_reference IS NULL AND payment_reference IS NULL AND expires_at < NOW()
    `
    ticket.status = 'EXPIRED'
  }

  return ticket
}

export async function submitDepartmentEntryPayment(
  accessToken: string,
  input: {
    payerName: string
    payerEmail?: string
    payerPhone?: string
    paymentReference: string
  }
) {
  await ensureDepartmentEntryTicketSchema()
  const hash = hashAccessToken(accessToken)

  const rows = await sql`
    UPDATE departmental_entry_tickets
    SET
      payer_name = ${input.payerName},
      payer_email = ${input.payerEmail || null},
      payer_phone = ${input.payerPhone || null},
      payment_reference = ${input.paymentReference},
      payment_submitted_at = NOW(),
      status = 'PAYMENT_PENDING',
      updated_at = NOW()
    WHERE access_token_hash = ${hash}
      AND status IN ('PRESENTED', 'PAYMENT_PENDING')
      AND expires_at > NOW()
    RETURNING *
  `

  if (!rows[0]) return null

  const ticket = rows[0]
  await notifyAdmins(
    `${ticket.department} ticket payment awaiting verification`,
    `${input.payerName} submitted OPay payment evidence for ${ticket.ticket_number}: ₦${Number(ticket.amount_ngn).toLocaleString()} for ${Number(ticket.price_flame_coin)} TRX.`
  )

  return ticket
}

export async function listDepartmentEntryTickets(reference = '') {
  await ensureDepartmentEntryTicketSchema()
  return sql`
    SELECT
      t.*,
      dc.code AS departmental_code,
      dc.status AS departmental_code_status,
      u.name AS verified_by_name,
      loan.status AS entry_loan_status,
      loan.approved_principal AS entry_loan_principal
    FROM departmental_entry_tickets t
    LEFT JOIN departmental_codes dc
      ON dc.registration_request_id = t.id
    LEFT JOIN users u
      ON u.id = t.verified_by
    LEFT JOIN department_entry_loan_requests loan
      ON loan.ticket_id = t.id
    WHERE (${reference} = '' OR t.payment_reference = ${reference} OR t.reconciliation_original_reference = ${reference} OR t.ticket_number = ${reference})
    ORDER BY
      CASE t.status
        WHEN 'PAYMENT_PENDING' THEN 0
        WHEN 'VERIFYING' THEN 1
        WHEN 'PRESENTED' THEN 2
        WHEN 'CODE_ISSUED' THEN 3
        WHEN 'REJECTED' THEN 4
        ELSE 5
      END,
      t.created_at DESC
    LIMIT 250
  `
}

export async function approveDepartmentEntryTicket(ticketId: string, adminId: string) {
  await ensureDepartmentEntryTicketSchema()

  const db = await getPool().connect()
  try {
    await db.query('BEGIN')
    const { rows: [ticket] } = await db.query(`
      SELECT * FROM departmental_entry_tickets WHERE id=$1::uuid
        AND verified_at IS NOT NULL
        AND (reconciliation_original_reference IS NULL OR (reconciliation_credit_ngn > 0 AND reconciliation_credit_ngn < amount_ngn AND payment_reference IS NOT NULL AND reconciliation_authorized_by IS NOT NULL))
        AND (status='PAYMENT_PENDING' OR (status='VERIFYING' AND verified_by IS NOT NULL))
      FOR UPDATE
    `, [ticketId])
    if (!ticket) {
      await db.query('ROLLBACK')
      return null
    }
    const {rows:[loan]}=await db.query(`SELECT id,status,applicant_email,approved_principal,approved_by,approved_at,registered_user_id,registered_at
      FROM department_entry_loan_requests WHERE ticket_id=$1::uuid FOR UPDATE`,[ticketId])
    if(loan) {
      // Do not issue another code or paid entry against an approved/registered loan.
      // A paid applicant who had previously applied for support must use the same verified identity.
      if(!['pending','reviewing','contacted','declined'].includes(loan.status) ||
          loan.approved_principal!=null || loan.approved_by || loan.approved_at || loan.registered_user_id || loan.registered_at ||
          !ticket.payment_reference || !ticket.payer_email ||
          String(ticket.payer_email).toLowerCase()!==String(loan.applicant_email||'').toLowerCase()) {
        await db.query('ROLLBACK')
        return null
      }
    }
    const { rows: [existing] } = await db.query(`
      SELECT code FROM departmental_codes WHERE registration_request_id=$1::uuid
    `, [ticketId])
    if(loan && existing) { await db.query('ROLLBACK');return null }
    const code = existing?.code ?? generateCode(ticket.department as Department)
    if (!existing) {
      const { rows: [issued] } = await db.query(`
        INSERT INTO departmental_codes (code,department,issued_by,expires_at,status,registration_request_id)
        VALUES ($1,$2,$3::uuid,NOW()+INTERVAL '7 days','ACTIVE',$4::uuid) RETURNING id
      `, [code,ticket.department,adminId,ticketId])
      await db.query(`
        INSERT INTO departmental_audit_log (event,department,administration_actor,code_id,result,metadata)
        VALUES ('ISSUE_CODE',$1,$2::uuid,$3::uuid,'SUCCESS',$4::jsonb)
      `, [ticket.department,adminId,issued.id,JSON.stringify({source:'verified_paid_entry',supersededUnapprovedLoanId:loan?.id||null})])
    }
    const { rows: [completed] } = await db.query(`
      UPDATE departmental_entry_tickets SET status='CODE_ISSUED',verified_by=$2::uuid,updated_at=NOW()
      WHERE id=$1::uuid RETURNING *
    `, [ticketId,adminId])
    if(loan && loan.status!=='declined') {
      // Existing applicant statement and previous review note stay intact; code audit records the paid disposition.
      await db.query(`UPDATE department_entry_loan_requests SET status='declined',
        admin_note=COALESCE(admin_note,'Superseded by verified paid entry; no loan was approved.'),
        reviewed_by=$2::uuid,reviewed_at=NOW(),updated_at=NOW()
        WHERE id=$1::uuid AND status IN ('pending','reviewing','contacted')`,[loan.id,adminId])
    }
    await db.query('COMMIT')
    return { ticket:completed, code }
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    db.release()
  }
}

export async function rejectDepartmentEntryTicket(
  ticketId: string,
  adminId: string,
  reason?: string
) {
  await ensureDepartmentEntryTicketSchema()
  const rows = await sql`
    UPDATE departmental_entry_tickets
    SET
      status = 'REJECTED',
      verified_by = ${adminId}::uuid,
      verified_at = NOW(),
      rejected_reason = ${reason || null},
      updated_at = NOW()
    WHERE id = ${ticketId}::uuid
      AND status IN ('PRESENTED', 'PAYMENT_PENDING')
    RETURNING *
  `
  return rows[0] || null
}
