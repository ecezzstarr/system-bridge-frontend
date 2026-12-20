/** Wallet units are denominated in TRX. Legacy identifiers retain their
 * original numeric values; no token issuance or on-chain reserve is implied. */
export const TRX_CURRENCY = 'TRX'
/** @deprecated Monetary label only; the System Switch platform keeps its name. */
export const SYSTEM_SWITCH_NAME = TRX_CURRENCY
/** @deprecated Historical identifier; display TRX instead. */
export const FLAME_COIN_NAME = SYSTEM_SWITCH_NAME
export const FLAME_COIN_CODE = 'FLAME_COIN'
/** Persisted wallet/ledger code is unchanged for backwards compatibility. */
export const SYSTEM_SWITCH_ACCOUNTING_CODE = FLAME_COIN_CODE

/** Map old receipt and ledger labels only at presentation time. */
export function displayCurrencyName(value: string | null | undefined): string {
  const code = String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
  return ['FLAME_COIN', 'FLAMECOIN', 'SYSTEM_SWITCH', 'TRX'].includes(code) ? SYSTEM_SWITCH_NAME : String(value || '')
}

export function trxToFlameCoin(trxAmount: number): number {
  if (!Number.isFinite(trxAmount) || trxAmount < 0) return 0
  return Math.round(trxAmount * 1_000_000) / 1_000_000
}

export function flameCoinToTrx(flameCoinAmount: number): number {
  if (!Number.isFinite(flameCoinAmount) || flameCoinAmount < 0) return 0
  return Math.round(flameCoinAmount * 1_000_000) / 1_000_000
}

export function ngnToFlameCoin(amountNgn: number, rateNgnPerTrx: number): number {
  if (!Number.isFinite(amountNgn) || amountNgn < 0) return 0
  if (!Number.isFinite(rateNgnPerTrx) || rateNgnPerTrx <= 0) return 0
  return Math.round((amountNgn / rateNgnPerTrx) * 1_000_000) / 1_000_000
}

export function flameCoinToNgn(flameCoinAmount: number, rateNgnPerTrx: number): number {
  if (!Number.isFinite(flameCoinAmount) || flameCoinAmount < 0) return 0
  if (!Number.isFinite(rateNgnPerTrx) || rateNgnPerTrx <= 0) return 0
  return Math.round(flameCoinAmount * rateNgnPerTrx * 100) / 100
}

export function formatSystemSwitch(amount: number): string {
  return Number(amount || 0).toLocaleString() + ' ' + SYSTEM_SWITCH_NAME
}
/** @deprecated Existing callers continue to work. */
export const formatFlameCoin = formatSystemSwitch

export const isTrxCurrency = (value: string | null | undefined) => displayCurrencyName(value) === TRX_CURRENCY
export const isStaffCurrencyRole = (role: string | null | undefined) => role === "admin" || role === "bridger" || role === "agent"
export const ngnToTrxUnits = ngnToFlameCoin
export const trxUnitsToNgn = flameCoinToNgn
