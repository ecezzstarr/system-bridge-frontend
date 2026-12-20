import { notifyAdminOrder } from '@/lib/admin-order-notifications'
import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getAuthUser } from '@/lib/auth-api'
import { issueWeaveReceipt } from '@/lib/weave-receipts'

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 })

    if (user.role !== 'client') return NextResponse.json({success:false,error:'Staff withdraw in NGN via OPay. Client withdrawals use TRX only.'},{status:403})

    const { amount, address } = await request.json()
    const amountFlameCoin = Number(amount)
    if (!Number.isFinite(amountFlameCoin) || Math.abs(Math.round(amountFlameCoin*1e6)-amountFlameCoin*1e6)>0.000001 || !address) {
      return NextResponse.json({ success: false, error: 'Amount and TRON address are required' }, { status: 400 })
    }
    if (amountFlameCoin < 10) {
      return NextResponse.json({ success: false, error: 'Minimum withdrawal is 10 TRX' }, { status: 400 })
    }
    if (typeof address !== 'string' || !address.startsWith('T') || address.length !== 34) {
      return NextResponse.json({ success: false, error: 'Invalid TRON wallet address' }, { status: 400 })
    }

    const wallets = await sql`
      SELECT id,balance_trx FROM wallets WHERE user_id=${user.id}::uuid AND is_primary=true
    `
    const currentBalance = Number(wallets[0]?.balance_trx || 0)
    if (!wallets[0]) return NextResponse.json({ success: false, error: 'Wallet not found' }, { status: 404 })
    if (currentBalance < amountFlameCoin) {
      return NextResponse.json({ success: false, error: 'Insufficient TRX balance' }, { status: 400 })
    }

    const pending = await sql`
      SELECT COALESCE(SUM(amount_trx),0)::numeric AS total
      FROM withdrawal_requests
      WHERE user_id=${user.id}::uuid AND status IN ('pending','approved')
    `
    const reserved = Number(pending[0]?.total || 0)
    if (currentBalance - reserved < amountFlameCoin) {
      return NextResponse.json({ success: false, error: 'Available balance is already reserved by pending withdrawals' }, { status: 409 })
    }

    const reference = `WD-${user.id.substring(0, 8)}-${Date.now()}`
    const [withdrawal] = await sql`
      INSERT INTO withdrawal_requests
        (user_id,amount_trx,wallet_address,status,admin_note,created_at,updated_at)
      VALUES
        (${user.id}::uuid,${amountFlameCoin},${address},'pending',${reference},NOW(),NOW())
      RETURNING id
    `

    await notifyAdminOrder({orderId:String(withdrawal.id),event:'placed',department:'client',subject:'External TRX withdrawal request',detail:`${user.name||user.username||user.role} requested withdrawal of ${amountFlameCoin.toLocaleString()} TRX. Administrations approval required`,adminPath:'/admin/control-center',actorId:user.id,actorName:user.name||user.role})

    const receipt = await issueWeaveReceipt({
      userId: user.id,
      kind: 'withdrawal',
      source: 'wallet_tron_withdrawal',
      sourceId: reference,
      amount: amountFlameCoin,
      currency: 'TRX',
      status: 'pending',
      description: 'External TRON withdrawal request',
      metadata: { destination: address, reference },
    })
    return NextResponse.json({
      success: true,
      message: 'Withdrawal request submitted',
      reference,
      receipt,
      availableBalance: currentBalance - reserved - amountFlameCoin,
    })
  } catch (error: any) {
    console.error('Withdrawal error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Withdrawal failed' }, { status: 500 })
  }
}
