import { notifyAdminOrder } from '@/lib/admin-order-notifications'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { flameCoinToNgn, isStaffCurrencyRole } from '@/lib/flame-coin'
import { getTrxPaymentNgnRate } from '@/lib/trx-payment'
import { WORLD_RULES } from '@/lib/world/constants'
import { reserveWalletWithdrawal } from '@/lib/wallet-withdrawals'

export async function POST(request: NextRequest) {
  const authedUser = await getAuthUser(request)
  if (!authedUser) {
    return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 })
  }
  if (!isStaffCurrencyRole(authedUser.role)) {
    return NextResponse.json(
      { success: false, error: 'OPay withdrawal is reserved for admin, agent, and bridger accounts. This account is not enabled for OPay withdrawal.' },
      { status: 403 },
    )
  }

  const body = await request.json().catch(() => ({}))
  const amountFlameCoin = Number(body.amount)
  const bankName = String(body.bankName || '').trim().slice(0, 120)
  const accountNumber = String(body.accountNumber || '').trim().slice(0, 40)
  const accountName = String(body.accountName || '').trim().slice(0, 160)

  if (!Number.isFinite(amountFlameCoin) || Math.abs(Math.round(amountFlameCoin*1e6)-amountFlameCoin*1e6)>0.000001 || amountFlameCoin < 10 || !bankName || !accountNumber || !accountName) {
    return NextResponse.json(
      { success: false, error: 'Valid amount, bank name, account number, and account name are required. Minimum withdrawal is 10 TRX.' },
      { status: 400 },
    )
  }

  let rate: number
  let source: string
  try {
    const quote = await getTrxPaymentNgnRate()
    rate = Number(quote.rateNgnPerTrx || 0)
    source = quote.source
    if (source !== 'live' || !Number.isFinite(rate) || rate <= 0) throw new Error('Withdrawal rate unavailable')
  } catch (error) {
    console.error('OPay withdrawal rate error:', error)
    return NextResponse.json({ success: false, error: 'Withdrawal conversion rate is temporarily unavailable' }, { status: 503 })
  }

  const grossNgn = flameCoinToNgn(amountFlameCoin, rate)
  const amountNgn = Math.round(grossNgn * (1 - WORLD_RULES.PLATFORM_FEE_PERCENT / 100) * 100) / 100
  const userId = authedUser.id
  const reference = 'WD-OPAY-' + userId.substring(0, 8) + '-' + Date.now()
  const payoutDetails = JSON.stringify({ bankName, accountNumber, accountName })

  const reservation=await reserveWalletWithdrawal({userId,amountTrx:amountFlameCoin,
    method:'opay',walletAddress:accountNumber,reference,amountNgn,payoutDetails,
    receiptMetadata:{bankName,accountNumber,accountName,amountNgn,rateUsed:rate,rateSource:source,platformFeePercent:WORLD_RULES.PLATFORM_FEE_PERCENT}})
  if(!reservation.ok)return NextResponse.json({success:false,error:reservation.error,balance:reservation.balance,reserved:reservation.reserved},{status:reservation.status})
  if(['agent','bridger'].includes(authedUser.role))await notifyAdminOrder({orderId:reservation.id,event:'placed',department:authedUser.role as 'agent'|'bridger',subject:'OPay withdrawal approval request',detail:'A staff withdrawal is awaiting Administrations approval. Review the protected withdrawal queue.',adminPath:'/admin/control-center'})
  return NextResponse.json({
    success: true,
    message: 'Withdrawal request submitted: ' + amountFlameCoin + ' TRX approx NGN ' + amountNgn.toLocaleString() + ' via OPay',
    reference,
    receipt:reservation.receipt,
    rateUsed: rate,
    rateSource: source,
    platformFeePercent: WORLD_RULES.PLATFORM_FEE_PERCENT,
    amountNgn,
    availableBalance: reservation.availableBalance,
  })
}
