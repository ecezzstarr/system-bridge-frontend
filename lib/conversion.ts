/**
 * Compatibility conversion helpers for NGN -> Weave TRX.
 * Wallet units are denominated in TRX, with NGN value following the TRX/NGN reference rate.
 */
import { ngnToFlameCoin } from './flame-coin'
import { WORLD_RULES } from './world/constants'

export function convertNgnToFlameCoin(
  ngnAmount: number,
  rateNgnPerTrx = WORLD_RULES.TRX_PAYMENT_NGN_FALLBACK_RATE
): number {
  return ngnToFlameCoin(ngnAmount, rateNgnPerTrx)
}

export function getExchangeRateInfo() {
  const rate = WORLD_RULES.TRX_PAYMENT_NGN_FALLBACK_RATE
  return {
    rate,
    inverse: 1 / rate,
    source: 'Configured TRX/NGN Reference Rate',
    currency: 'NGN',
    target: 'TRX',
    peg: 'TRX-denominated wallet units',
  }
}
