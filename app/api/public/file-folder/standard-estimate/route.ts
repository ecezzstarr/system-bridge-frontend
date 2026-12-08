import { NextResponse } from 'next/server'
import { FILE_FOLDER_PRICING } from '@/lib/file-folder-pricing'
import { flameCoinToNgn } from '@/lib/flame-coin'
import { getTrxPaymentNgnRate } from '@/lib/trx-payment'

export async function GET() {
  const amountTrx = FILE_FOLDER_PRICING.standardMinimumFlameCoin
  const rate = await getTrxPaymentNgnRate()
  const amountNgn = flameCoinToNgn(amountTrx, rate.rateNgnPerTrx)
  if (!Number.isFinite(amountNgn) || amountNgn < 1) {
    return NextResponse.json({ error: 'Naira estimate unavailable.' }, { status: 503 })
  }

  // This is informational only. It does not create a payment, reservation or purchase.
  return NextResponse.json({ amountTrx, amountNgn, source: rate.source }, {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' },
  })
}
