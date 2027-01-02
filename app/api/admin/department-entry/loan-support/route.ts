import { NextRequest, NextResponse } from 'next/server'
import { getSessionByToken, sql } from '@/lib/db'
import { trustedMutationOrigin } from '@/lib/request-origin'
import { ensureDepartmentEntryTicketSchema } from '@/lib/department-entry-tickets'
import { ensureEntryLoanSupportSchema, decideEntryLoanByAdministrations, reopenUnpaidEntryLoanReview } from '@/lib/department-entry-loan-support'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers })
async function authorized(request: NextRequest) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ||
    request.cookies.get('ssb_auth_token')?.value || ''
  if (!token) return false
  const session = await getSessionByToken(token)
  return session?.role === 'admin' ? session : false
}

export async function GET(request: NextRequest) {
  const admin = await authorized(request)
  if (!admin) return reply({ error: 'Administrations required' }, 403)
  try {
    await ensureDepartmentEntryTicketSchema()
    await ensureEntryLoanSupportSchema()
    const requests = await sql`
      SELECT r.id, r.department, r.applicant_name, r.applicant_email,
        r.applicant_phone, r.statement, r.status, r.admin_note,
        r.created_at, r.updated_at, t.ticket_number, t.status AS ticket_status,
        t.id AS ticket_id, t.amount_ngn, t.price_flame_coin, t.expires_at,
        t.payment_reference IS NOT NULL OR t.payment_submitted_at IS NOT NULL OR
          t.verified_at IS NOT NULL OR t.verified_by IS NOT NULL OR
          t.reconciliation_original_reference IS NOT NULL AS has_payment_evidence,
        (t.verified_at IS NOT NULL OR t.verified_by IS NOT NULL OR
          t.reconciliation_original_reference IS NOT NULL OR t.status='PAYMENT_PENDING') AS has_confirmed_payment,
        (t.payment_reference IS NOT NULL AND t.payment_submitted_at IS NOT NULL) AS has_checkout_attempt,
        EXISTS(SELECT 1 FROM departmental_codes c WHERE c.registration_request_id=t.id) AS has_code,
        r.applicant_balance_consent
      FROM department_entry_loan_requests r
      JOIN departmental_entry_tickets t ON t.id = r.ticket_id
      ORDER BY CASE WHEN r.status='pending' THEN 0 WHEN r.status='reviewing' THEN 1 ELSE 2 END,
        r.created_at DESC LIMIT 250
    `
    return reply({ success: true, requests })
  } catch (error) {
    console.error('[entry-loan-support] admin list failed:', error)
    return reply({ error: 'Unable to load requests' }, 503)
  }
}

export async function PATCH(request: NextRequest) {
  if (!trustedMutationOrigin(request)) return reply({ error: 'Forbidden origin' }, 403)
  const admin = await authorized(request)
  if (!admin) return reply({ error: 'Administrations required' }, 403)
  const body = await request.json().catch(() => null)
  const id = String(body?.id || '')
  const status = String(body?.status || '')
  const note = String(body?.note || '').trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      !['reviewing', 'contacted', 'declined', 'approved', 'reopen_review'].includes(status) ||
      note.length > 1200 || ((status === 'contacted' || status === 'declined' || status === 'approved' || status === 'reopen_review') && note.length < 10)) {
    return reply({ error: 'Choose a valid request, review stage, and explanation.' }, 400)
  }
  try {
    await ensureDepartmentEntryTicketSchema()
    await ensureEntryLoanSupportSchema()
    if (status === 'reopen_review') {
      const reopened = await reopenUnpaidEntryLoanReview({requestId:id, adminId:admin.user_id, note})
      if ('error' in reopened) return reply({ error:reopened.error }, reopened.statusCode)
      return reply({success:true, message:'Original unpaid ticket reopened for seven days. No loan, code or payment was approved.'})
    }
    if (status === 'approved' || status === 'declined') {
      // Use the same locked ticket/code transaction as Regional Managers.
      // Only the Administrations role is allowed; never mark an entry ticket as paid.
      const decision = await decideEntryLoanByAdministrations({
        requestId: id,
        adminId: admin.user_id,
        action: status === 'approved' ? 'approve' : 'decline',
        note,
      })
      if ('error' in decision) return reply({ error: decision.error }, decision.statusCode)
      return reply({
        success: true,
        request: { id, status: decision.status },
        message: status === 'approved'
          ? 'Loan approved. A one-use registration code has been released; the ticket amount will be an initial negative TRX balance.'
          : 'Loan declined with the recorded reason.',
      })
    }
    const changed = await sql`
      UPDATE department_entry_loan_requests SET
        status = ${status}, admin_note = ${note || null},
        reviewed_by = ${admin.user_id}::uuid, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = ${id}::uuid AND status IN ('pending','reviewing','contacted')
      RETURNING id, status, admin_note
    `
    if (!changed[0]) return reply({ error: 'Request already decided or unavailable' }, 409)
    // Reviewing and contacted remain informational states only.
    return reply({ success: true, request: changed[0] })
  } catch (error) {
    console.error('[entry-loan-support] admin review failed:', error)
    return reply({ error: 'Unable to update request' }, 503)
  }
}
