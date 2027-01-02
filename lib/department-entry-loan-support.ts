import { sql, getPool } from '@/lib/db'
import { generateCode } from '@/lib/departmental-codes'
import { getDepartmentEntryTicket } from '@/lib/department-entry-tickets'

export type EntryLoanStatus = 'pending' | 'reviewing' | 'contacted' | 'declined' | 'approved' | 'registered'

let entryLoanSchemaReady: Promise<void> | null = null
export function ensureEntryLoanSupportSchema(): Promise<void> {
  if (!entryLoanSchemaReady) entryLoanSchemaReady = (async () => {
  const [installed] = await sql`SELECT COUNT(*)=20 AS ready
 FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid
 WHERE c.oid=to_regclass('department_entry_loan_requests') AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
 AND a.attname IN ('id','ticket_id','department','applicant_name','applicant_email','applicant_phone','statement','status','applicant_balance_consent','approved_principal','approved_by','approved_at','registered_user_id','registered_at','admin_note','reviewed_by','reviewed_at','created_at','updated_at','code_renewals')`
  if (installed?.ready === true) return
  await sql`
    CREATE TABLE IF NOT EXISTS department_entry_loan_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_id UUID NOT NULL UNIQUE REFERENCES departmental_entry_tickets(id),
      department VARCHAR(20) NOT NULL CHECK (department IN ('AGENT', 'BRIDGER')),
      applicant_name VARCHAR(120) NOT NULL,
      applicant_email VARCHAR(254) NOT NULL,
      applicant_phone VARCHAR(80),
      statement VARCHAR(600),
      status VARCHAR(24) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'reviewing', 'contacted', 'declined', 'approved', 'registered')),
      applicant_balance_consent BOOLEAN NOT NULL DEFAULT false,
      approved_principal NUMERIC(18,6),
      approved_by UUID REFERENCES users(id),
      approved_at TIMESTAMPTZ,
      registered_user_id UUID UNIQUE REFERENCES users(id),
      registered_at TIMESTAMPTZ,
      admin_note VARCHAR(1200),
      reviewed_by UUID,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE department_entry_loan_requests ADD COLUMN IF NOT EXISTS code_renewals INTEGER NOT NULL DEFAULT 0`
  await sql`CREATE INDEX IF NOT EXISTS idx_entry_loan_requests_review
    ON department_entry_loan_requests(status, created_at DESC)`
  })().catch(error => { entryLoanSchemaReady = null; throw error })
  return entryLoanSchemaReady
}

export async function readEntryLoanSupport(accessToken: string) {
  const ticket = await getDepartmentEntryTicket(accessToken)
  if (!ticket) return null
  await ensureEntryLoanSupportSchema()
  const rows = await sql`
    SELECT status, admin_note, approved_principal, applicant_name, applicant_email,
      created_at, updated_at
    FROM department_entry_loan_requests WHERE ticket_id = ${ticket.id}::uuid LIMIT 1
  `
  return { ticket, request: rows[0] || null }
}

export async function requestEntryLoanSupport(accessToken: string, input: {
  name: string; email: string; phone: string; statement: string; acceptsDeduction: boolean
}) {
  const ticket = await getDepartmentEntryTicket(accessToken)
  if (!ticket) return { error: 'Ticket not found', statusCode: 404 } as const
  if (ticket.reconciliation_original_reference || ticket.status !== 'PRESENTED' || Number(ticket.price_flame_coin) <= 0 ||
      new Date(ticket.expires_at).getTime() <= Date.now()) {
    return { error: 'Loan support is only available for an unpaid, active entry ticket.', statusCode: 409 } as const
  }

  if (input.acceptsDeduction !== true) return { error: 'Agree to the initial negative TRX balance before requesting entry credit.', statusCode: 422 } as const

  await ensureEntryLoanSupportSchema()
  const db=await getPool().connect()
  let created:any
  try {
    await db.query('BEGIN')
    // Both checkout and loan submission serialize on this exact original ticket.
    const {rows:[locked]}=await db.query(`SELECT * FROM departmental_entry_tickets
      WHERE id=$1::uuid FOR UPDATE`,[ticket.id])
    if (!locked || locked.status!=='PRESENTED' || locked.reconciliation_original_reference ||
        locked.payment_reference || locked.payment_submitted_at || locked.verified_at || locked.verified_by ||
        locked.department!==ticket.department || Number(locked.price_flame_coin)<=0 ||
        !Number.isFinite(Number(locked.price_flame_coin)) ||
        !Number.isFinite(new Date(locked.expires_at).getTime()) || new Date(locked.expires_at).getTime()<=Date.now()) {
      await db.query('ROLLBACK')
      return {error:'Loan support is only available for an unpaid, active entry ticket. Keep your original payment reference.',statusCode:409} as const
    }
    const {rows:[existing]}=await db.query(`SELECT id, status FROM department_entry_loan_requests WHERE ticket_id=$1::uuid LIMIT 1`,[ticket.id])
    if(existing) { await db.query('COMMIT'); return {request:existing,created:false} as const }
    // Prevent one visitor from flooding the review queue with freshly issued tickets.
    const {rows:[recent]}=await db.query(`SELECT COUNT(*)::int AS count FROM department_entry_loan_requests
      WHERE LOWER(applicant_email)=$1 AND created_at > NOW() - INTERVAL '24 hours'`,[input.email.toLowerCase()])
    if(Number(recent?.count||0)>=2) {
      await db.query('ROLLBACK')
      return {error:'You already have recent requests. Wait for Administrations to review them.',statusCode:429} as const
    }
    const {rows:[row]}=await db.query(`INSERT INTO department_entry_loan_requests
      (ticket_id, department, applicant_name, applicant_email, applicant_phone, statement, applicant_balance_consent)
      VALUES ($1::uuid,$2,$3,$4,$5,$6,true)
      ON CONFLICT (ticket_id) DO NOTHING RETURNING id,status`,
      [ticket.id,ticket.department,input.name,input.email.toLowerCase(),input.phone||null,input.statement||null])
    if(!row) { throw new Error('Original request changed before it could be recorded. Retry loan status.') }
    await db.query(`UPDATE departmental_entry_tickets SET expires_at=GREATEST(expires_at,NOW()+INTERVAL '7 days'),updated_at=NOW()
      WHERE id=$1::uuid AND status='PRESENTED'`,[ticket.id])
    created=row
    await db.query('COMMIT')
  } catch(error) {
    await db.query('ROLLBACK').catch(()=>{})
    throw error
  } finally {db.release()}
  try {
    await sql`
      INSERT INTO notifications (user_id, type, title, content, from_user_name, link)
      SELECT id, 'department_entry', 'Entry-fee loan support requested',
        ${input.name + ' requested review of entry-fee loan support for ' + ticket.department + ' ticket ' + ticket.ticket_number + '. No funding or registration access has been issued.'},
        'WEAVE Department Entry', '/admin/departmental-registration'
      FROM users WHERE role = 'admin' AND COALESCE(is_active, true) = true
    `
  } catch (error) {
    console.error('[entry-loan-support] notification failed:', error)
  }
  try {
    await sql`
      INSERT INTO notifications (user_id, type, title, content, from_user_name, link)
      SELECT u.id, 'department_entry', 'Visitor requests a registration loan',
        ${'A visitor applied for a ' + ticket.department + ' entry-fee loan. Open the Regional Manager work-support queue to assess the request.'},
        'WEAVE Department Entry', '/weave/lifestyles/regional-manager/workspace'
      FROM weave_regional_manager_appointments a
      JOIN users u ON u.id = a.user_id
      WHERE a.status = 'active' AND u.is_active = true AND u.role IN ('agent', 'bridger')
    `
  } catch (error) {
    console.error('[entry-loan-support] regional manager notification failed:', error)
  }
  return { request: created, created: true } as const
}

/**
 * Explicit Administrations recovery of an elapsed, never-paid original loan
 * review. It does not issue a code, approve credit, create a quote, change the
 * principal or erase a provider reference. A payment-bearing ticket stays in
 * the separate receipt-verification workflow.
 */
export async function reopenUnpaidEntryLoanReview(input:{requestId:string;adminId:string;note:string}) {
  if (input.note.trim().length < 10 || input.note.length > 1200)
    return {error:'Record why the original unpaid ticket needs another review window.',statusCode:400} as const
  await ensureEntryLoanSupportSchema()
  const db=await getPool().connect()
  try {
    await db.query('BEGIN')
    const actor=await db.query("SELECT 1 FROM users WHERE id=$1::uuid AND role='admin' AND COALESCE(is_active,true)=true",[input.adminId])
    if (!actor.rowCount) throw new Error('Active Administrations required.')
    const {rows:[record]}=await db.query(`
      SELECT r.status,r.ticket_id,r.department,r.applicant_balance_consent,r.approved_principal,
        r.approved_by,r.approved_at,r.registered_user_id,r.registered_at,
        t.status AS ticket_status,t.department AS ticket_department,t.expires_at,
        t.price_flame_coin,t.payment_reference,t.payment_submitted_at,t.verified_at,t.verified_by,
        t.reconciliation_original_reference,
        EXISTS(SELECT 1 FROM departmental_codes c WHERE c.registration_request_id=t.id) AS has_code
      FROM departmental_entry_tickets t JOIN department_entry_loan_requests r ON r.ticket_id=t.id
      WHERE r.id=$1::uuid FOR UPDATE OF t,r`,[input.requestId])
    const expiry=record ? new Date(record.expires_at).getTime() : NaN
    if (!record || !['pending','reviewing','contacted'].includes(record.status) ||
        !['PRESENTED','EXPIRED'].includes(record.ticket_status) ||
        !Number.isFinite(expiry) || expiry>Date.now() ||
        record.department!==record.ticket_department || record.applicant_balance_consent!==true ||
        !(Number(record.price_flame_coin)>0) || !Number.isFinite(Number(record.price_flame_coin)) ||
        record.approved_principal!=null || record.approved_by || record.approved_at || record.registered_user_id || record.registered_at ||
        record.payment_reference || record.payment_submitted_at || record.verified_at || record.verified_by ||
        record.reconciliation_original_reference || record.has_code) {
      await db.query('ROLLBACK')
      return {error:'Only an expired, never-paid, unissued original loan request can be reopened. Verify the existing payment separately; do not pay twice.',statusCode:409} as const
    }
    const opened=await db.query(`UPDATE departmental_entry_tickets SET status='PRESENTED',expires_at=NOW()+INTERVAL '7 days',updated_at=NOW()
      WHERE id=$1::uuid AND status IN ('PRESENTED','EXPIRED') AND expires_at<=NOW()
      AND payment_reference IS NULL AND payment_submitted_at IS NULL AND verified_at IS NULL AND verified_by IS NULL
      AND reconciliation_original_reference IS NULL`,[record.ticket_id])
    if(opened.rowCount!==1) throw new Error('Original ticket changed before recovery.')
    const reviewed=await db.query(`UPDATE department_entry_loan_requests SET status='reviewing',admin_note=$2,reviewed_by=$3::uuid,reviewed_at=NOW(),updated_at=NOW()
      WHERE id=$1::uuid AND status IN ('pending','reviewing','contacted')`,[input.requestId,input.note.trim(),input.adminId])
    if(reviewed.rowCount!==1) throw new Error('Original loan review changed before recovery.')
    await db.query('COMMIT')
    return {success:true} as const
  } catch(error) {
    await db.query('ROLLBACK').catch(()=>{})
    throw error
  } finally { db.release() }
}

/** Loan approval releases a one-use code; it NEVER represents verified Paystack revenue. */
type EntryLoanDecisionInput = {
  requestId: string
  actorId: string
  authority: 'regional_manager' | 'administrations'
  action: 'approve' | 'decline'
  note: string
}

/** Ordinary Regional Managers remain authorized through an active appointment. */
export function decideEntryLoanByManager(input: {
  requestId: string; managerId: string; action: 'approve' | 'decline'; note: string
}) {
  return decideEntryLoan({ ...input, actorId: input.managerId, authority: 'regional_manager' })
}

/** Administrations can make the same credit decision, without impersonating a Regional Manager. */
export function decideEntryLoanByAdministrations(input: {
  requestId: string; adminId: string; action: 'approve' | 'decline'; note: string
}) {
  return decideEntryLoan({ ...input, actorId: input.adminId, authority: 'administrations' })
}

async function decideEntryLoan(input: EntryLoanDecisionInput) {
  await ensureEntryLoanSupportSchema()
  const db = await getPool().connect()
  try {
    await db.query('BEGIN')
    // Revalidate the actor inside the transaction: callers cannot elevate their own authority.
    const authorized = input.authority === 'administrations'
      ? await db.query(`
          SELECT 1 FROM users
          WHERE id=$1::uuid AND role='admin' AND COALESCE(is_active,true)=true
        `, [input.actorId])
      : await db.query(`
          SELECT 1 FROM weave_regional_manager_appointments a
          JOIN users u ON u.id=a.user_id AND COALESCE(u.is_active,true)=true
          WHERE a.user_id=$1::uuid AND a.status='active' AND u.role IN ('agent','bridger')
        `, [input.actorId])
    if (!authorized.rowCount) throw new Error('Authorized Administrations or an active Regional Manager appointment is required.')
    const selected = await db.query(`
      SELECT r.*, t.ticket_number, t.status AS ticket_status, t.expires_at, ROUND(t.price_flame_coin, 6) AS price_flame_coin,
        t.department AS ticket_department, t.reconciliation_original_reference, t.payment_reference, t.payment_submitted_at,
        t.verified_at, t.verified_by, EXISTS(SELECT 1 FROM departmental_codes c WHERE c.registration_request_id=t.id) AS has_code
      FROM department_entry_loan_requests r
      JOIN departmental_entry_tickets t ON t.id=r.ticket_id
      WHERE r.id=$1::uuid FOR UPDATE OF t, r
    `, [input.requestId])
    const record = selected.rows[0]
    if (!record) return await db.query('ROLLBACK').then(() => ({ error: 'Support request not found', statusCode: 404 } as const))
    if (!['pending', 'reviewing', 'contacted'].includes(record.status))
      return await db.query('ROLLBACK').then(() => ({ error: 'This request already has a final decision.', statusCode: 409 } as const))
    if (input.action === 'approve') {
      // Administrations manually decides an existing loan, including legacy tickets
      // where an unpaid checkout attempt was attached after the loan request.
      // The reason records the human's confirmation that no money was received.
      // Never treat this as provider verification or erase the original reference.
      const manualUnpaidCheckoutReview =
        input.authority === 'administrations' && record.ticket_status === 'VERIFYING' &&
        Boolean(record.payment_reference) && Boolean(record.payment_submitted_at) &&
        !record.verified_at && !record.verified_by && !record.reconciliation_original_reference &&
        input.note.trim().length >= 10 && input.note.length <= 1200
      const ordinaryUnpaidLoan =
        record.ticket_status === 'PRESENTED' && !record.payment_reference && !record.payment_submitted_at
      if (record.approved_principal!=null || record.approved_by || record.approved_at || record.registered_user_id || record.registered_at ||
          record.reconciliation_original_reference || record.verified_at || record.verified_by || record.has_code ||
          !(ordinaryUnpaidLoan || manualUnpaidCheckoutReview) ||
          !Number.isFinite(new Date(record.expires_at).getTime()) || new Date(record.expires_at).getTime() <= Date.now() ||
          Number(record.price_flame_coin) <= 0 || record.department !== record.ticket_department ||
          record.applicant_balance_consent !== true) {
        return await db.query('ROLLBACK').then(() => ({ error: 'Ticket is no longer eligible for an entry-fee loan. No code issued.', statusCode: 409 } as const))
      }
      const principal = Number(record.price_flame_coin)
      if (!Number.isFinite(principal) || principal <= 0)
        throw new Error('Ticket has no valid TRX price')
      // Code and loan approval must commit together, once, for the SAME ticket.
      const code = generateCode(record.department)
      await db.query(`
        INSERT INTO departmental_codes
          (code, department, issued_by, expires_at, status, registration_request_id)
        VALUES ($1,$2,$3::uuid,NOW()+INTERVAL '7 days','ACTIVE',$4::uuid)
      `, [code, record.department, input.actorId, record.ticket_id])
      await db.query(`
        INSERT INTO departmental_audit_log(event,department,code_id,result,metadata)
        SELECT 'ISSUE_CODE',$1,id,'SUCCESS',$2::jsonb FROM departmental_codes WHERE code=$3
      `,[record.department, JSON.stringify({
        source: input.authority === 'administrations' ? 'administrations_entry_loan' : 'regional_manager_entry_loan',
        loanRequestId: record.id, approverId: input.actorId, authority: input.authority,
        principalSystemSwitch: principal,
        ...(manualUnpaidCheckoutReview ? {manualUnpaidCheckoutReview: true, originalCheckoutReferenceRetained: true} : {}),
      }), code])
      const issuedTicket = await db.query(`
        UPDATE departmental_entry_tickets SET status='CODE_ISSUED',updated_at=NOW()
        WHERE id=$1::uuid AND status=$2 AND verified_at IS NULL AND verified_by IS NULL
          AND reconciliation_original_reference IS NULL
      `,[record.ticket_id,record.ticket_status])
      if (issuedTicket.rowCount !== 1) throw new Error('Original loan ticket changed before approval.')
      await db.query(`
        UPDATE department_entry_loan_requests
        SET status='approved', approved_principal=$2, approved_by=$3::uuid,
          approved_at=NOW(), reviewed_by=$3::uuid, reviewed_at=NOW(), admin_note=$4, updated_at=NOW()
        WHERE id=$1::uuid
      `,[record.id,principal,input.actorId,input.note])
    } else {
      await db.query(`
        UPDATE department_entry_loan_requests
        SET status='declined',reviewed_by=$2::uuid,reviewed_at=NOW(),admin_note=$3,updated_at=NOW()
        WHERE id=$1::uuid
      `,[record.id,input.actorId,input.note])
    }
    await db.query('COMMIT')
    return { success: true, status: input.action === 'approve' ? 'approved' : 'declined' } as const
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    db.release()
  }
}



/** Allow the original bearer ticket to renew only an expired, never-used code
 * from its already approved loan. This does not approve a new loan, create
 * paid revenue, change principal or register anyone. Concurrent requests lock
 * the original code and cannot mint multiple active credentials. */
export async function renewApprovedEntryLoanCode(accessToken: string) {
  const ticket = await getDepartmentEntryTicket(accessToken)
  if (!ticket) return { error: 'Original ticket not found. Contact Administrations.', statusCode: 404 } as const
  await ensureEntryLoanSupportSchema()
  const db = await getPool().connect()
  try {
    await db.query('BEGIN')
    const selected = await db.query(`
      SELECT r.id AS loan_id, r.status AS loan_status, r.approved_at, r.code_renewals,
        r.registered_user_id, r.applicant_balance_consent, r.approved_principal,
        t.department, t.status AS ticket_status, ROUND(t.price_flame_coin, 6) AS price_flame_coin,
        dc.id AS code_id, dc.code, dc.status AS code_status,
        dc.expires_at AS code_expires_at, dc.used_by
      FROM departmental_entry_tickets t
      JOIN department_entry_loan_requests r ON r.ticket_id=t.id
      JOIN departmental_codes dc ON dc.registration_request_id=t.id
      WHERE t.id=$1::uuid
      FOR UPDATE OF t,r,dc
    `, [ticket.id])
    const row = selected.rows[0]
    if (!row || row.loan_status !== 'approved' || row.ticket_status !== 'CODE_ISSUED' ||
        row.code_status !== 'ACTIVE' || row.used_by || row.registered_user_id ||
        row.applicant_balance_consent !== true ||
        Number(row.approved_principal) !== Number(row.price_flame_coin)) {
      await db.query('ROLLBACK')
      return { error: 'Only an unused code belonging to the original approved loan can be renewed.', statusCode: 409 } as const
    }
    if (!row.code_expires_at || new Date(row.code_expires_at).getTime() > Date.now()) {
      await db.query('COMMIT')
      return { success: true, code: String(row.code), renewed: false } as const
    }
    const approvedAt = new Date(row.approved_at).getTime()
    if (!Number.isFinite(approvedAt) || approvedAt < Date.now()-28*24*60*60*1000 ||
        Number(row.code_renewals) >= 2) {
      await db.query('ROLLBACK')
      return { error: 'The loan code renewal window is closed. Administrations must review the original ticket; do not pay again.', statusCode: 409 } as const
    }
    const code = generateCode(row.department)
    await db.query(`
      UPDATE departmental_codes SET code=$1,expires_at=NOW()+INTERVAL '7 days',updated_at=NOW()
      WHERE id=$2::uuid AND status='ACTIVE' AND used_by IS NULL
    `, [code,row.code_id])
    await db.query(`
      UPDATE department_entry_loan_requests SET code_renewals=code_renewals+1,updated_at=NOW()
      WHERE id=$1::uuid AND status='approved'
    `,[row.loan_id])
    await db.query(`
      INSERT INTO departmental_audit_log(event,department,code_id,result,metadata)
      VALUES ('ISSUE_CODE',$1,$2::uuid,'SUCCESS',$3::jsonb)
    `, [row.department,row.code_id,JSON.stringify({source:'approved_entry_loan_code_renewal',loanRequestId:row.loan_id})])
    await db.query('COMMIT')
    return { success: true, code, renewed: true } as const
  } catch (error) {
    await db.query('ROLLBACK').catch(()=>{})
    throw error
  } finally {
    db.release()
  }
}
