import { notifyAdminOrder } from '@/lib/admin-order-notifications'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { reserveWalletWithdrawal } from '@/lib/wallet-withdrawals'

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

    const reference = `WD-${user.id.substring(0, 8)}-${Date.now()}`
    const reservation=await reserveWalletWithdrawal({userId:user.id,amountTrx:amountFlameCoin,method:'tron',
      walletAddress:address,reference,receiptMetadata:{destination:address}})
    if(!reservation.ok)return NextResponse.json({success:false,error:reservation.error},{status:reservation.status})
    await notifyAdminOrder({orderId:reservation.id,event:'placed',department:'client',subject:'External TRX withdrawal request',
      detail:`A Client requested withdrawal of ${amountFlameCoin.toLocaleString()} TRX. Administrations approval required`,adminPath:'/admin/control-center'})
    return NextResponse.json({
      success: true,
      message: 'Withdrawal request submitted',
      reference,
      receipt:reservation.receipt,
      availableBalance:reservation.availableBalance,
    })
  } catch (error: any) {
    console.error('Withdrawal error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Withdrawal failed' }, { status: 500 })
  }
}
