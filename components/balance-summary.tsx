'use client'

import { useUsdValue } from '@/components/usd-value'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Lock } from 'lucide-react'
import { SYSTEM_SWITCH_NAME, displayCurrencyName } from '@/lib/flame-coin'

export interface BalanceSummaryProps {
  available: number | string | null
  locked: number | string | null
  currency?: string
}

export function BalanceSummary({ available, locked, currency = SYSTEM_SWITCH_NAME }: BalanceSummaryProps) {
  const usd = useUsdValue()
  const safeAvailable = available == null || !Number.isFinite(Number(available)) ? null : Number(available)
  const safeLocked = locked == null || !Number.isFinite(Number(locked)) ? null : Number(locked)
  const total = safeAvailable == null || safeLocked == null ? null : safeAvailable + safeLocked
  const amount = (value:number|null) => value==null?'Unavailable':value.toLocaleString(undefined,{
    minimumFractionDigits:2,maximumFractionDigits:6,
  })

  const display = (value: number | null) => displayCurrencyName(currency) === SYSTEM_SWITCH_NAME
    ? usd(value) : `${amount(value)} ${displayCurrencyName(currency)}`

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card className="border-primary/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Available Balance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{display(safeAvailable)}</div>
          <p className="text-xs text-muted-foreground mt-1">{displayCurrencyName(currency) === 'TRX' && safeAvailable !== null ? amount(safeAvailable)+' TRX · ' : ''}Ready to use</p>
        </CardContent>
      </Card>

      <Card className="border-primary/20">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Lock className="h-4 w-4" />
            Locked in Escrow
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-yellow-600">{display(safeLocked)}</div>
          <p className="text-xs text-muted-foreground mt-1">{displayCurrencyName(currency) === 'TRX' && safeLocked !== null ? amount(safeLocked)+' TRX · ' : ''}In active transactions</p>
        </CardContent>
      </Card>

      <Card className="border-primary/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Total Balance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-primary">{display(total)}</div>
          <p className="text-xs text-muted-foreground mt-1">{displayCurrencyName(currency) === 'TRX' && total !== null ? amount(total)+' TRX · ' : ''}Available + Locked</p>
        </CardContent>
      </Card>
    </div>
  )
}
