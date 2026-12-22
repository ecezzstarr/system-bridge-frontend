import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const admin = await getAuthUser(request)
    if (!admin || admin.role !== 'admin') {
      return NextResponse.json({ error: 'Admin only' }, { status: 403 })
    }
    const { withdrawalId, status, rejectionNote } = await request.json()
    if (!withdrawalId || !status || !['approved', 'rejected'].includes(status)) {
      return NextResponse.json({ error: 'Missing or invalid required fields' }, { status: 400 })
    }
    const p = getPool()
    const client = await p.connect()
    try {
      await client.query('BEGIN')
      const wdResult = await client.query('SELECT * FROM withdrawal_requests WHERE id = $1 FOR UPDATE', [withdrawalId])
      const withdrawal = wdResult.rows[0]
      if (!withdrawal || withdrawal.status !== 'pending') {
        throw new Error('Withdrawal not found or not in pending status')
      }
      const amountTrx = Number(withdrawal.amount_trx)
      if(!Number.isFinite(amountTrx)||amountTrx<=0)throw Error('Invalid recorded withdrawal amount')
      if (status === 'approved') {
        const walletResult = await client.query('SELECT id,balance_trx FROM wallets WHERE user_id = $1::uuid AND is_primary=true ORDER BY id FOR UPDATE', [withdrawal.user_id])
        const wallet = walletResult.rows[0]
        if (!wallet || walletResult.rows.length!==1) {
          throw new Error('Exactly one primary user wallet is required')
        }
        const currentBalance = parseFloat(wallet.balance_trx)
        if (currentBalance < amountTrx) {
          throw new Error('User balance is insufficient to complete this withdrawal')
        }
        const debit=await client.query('UPDATE wallets SET balance_trx=balance_trx-$1::numeric,updated_at=NOW() WHERE id=$2 AND balance_trx>=$1::numeric RETURNING balance_trx',[withdrawal.amount_trx,wallet.id])
        if(debit.rowCount!==1)throw Error('Withdrawal balance debit conflicted')
        // Approval is an internal debit, not proof of external transfer.
        await client.query(`INSERT INTO ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after,description,metadata)
          VALUES($1::uuid,'withdrawal',$2::numeric,'TRX',$3::numeric,$4::numeric,'Withdrawal approved; external payout not verified',$5::jsonb)`,
          [withdrawal.user_id,withdrawal.amount_trx,wallet.balance_trx,debit.rows[0].balance_trx,JSON.stringify({source:'withdrawal_approval',withdrawal_id:String(withdrawal.id),payout_verified:false})])
      }
      const updated = await client.query(
        'UPDATE withdrawal_requests SET status = $1, admin_note = COALESCE($2, admin_note), updated_at = NOW() WHERE id = $3 RETURNING *',
        [status, rejectionNote || null, withdrawalId]
      )
      // The locked pending -> decision transition serializes retries. Keep the bell
      // event in the same transaction, but never let a notification failure reverse
      // or obstruct the existing financial decision path.
      await client.query('SAVEPOINT withdrawal_notice')
      try {
        const approved = status === 'approved'
        await client.query(`INSERT INTO notifications (user_id,type,title,content,from_user_name,link)
          SELECT u.id,$2,
            CASE WHEN u.id=$1::uuid THEN $3 ELSE $4 END,
            CASE WHEN u.id=$1::uuid THEN $5 ELSE $6 END,
            'WEAVE Administrations',
            CASE WHEN u.id=$1::uuid THEN '/wallet/deposit-withdraw' ELSE '/admin/control-center' END
          FROM users u WHERE COALESCE(u.is_active,true)=true
            AND (u.id=$1::uuid OR u.role='admin')`,
          [withdrawal.user_id, approved ? 'withdrawal_approved' : 'withdrawal_rejected',
            approved ? 'Withdrawal approved' : 'Withdrawal not approved',
            approved ? 'Withdrawal approval recorded' : 'Withdrawal declined',
            approved ? 'Administrations approved your request. This does not confirm an external payout.' : 'Administrations declined your request. Review your wallet or contact Weave support.',
            approved ? 'A withdrawal approval was recorded. Follow the authorized payout procedure; this approval does not confirm an external transfer.' : 'A withdrawal request was declined. No external payout is indicated.'])
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT withdrawal_notice')
        console.error('[withdrawal notice] Could not persist decision alert')
      }
      await client.query('COMMIT')
      return NextResponse.json({ success: true, withdrawal: updated.rows[0], message: status === 'approved' ? 'Withdrawal approved. External payout has not been verified.' : 'Withdrawal declined.' })
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error: any) {
    console.error('Withdrawal verification error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
