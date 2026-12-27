import { FILE_FOLDER_PRICING as prices, getFileFolderTier, type FileFolderTier } from './file-folder-pricing'

export const transferWarning = 'Transfers are irreversible. Verify the asset, TRON network and full address in your wallet. Ignore payment addresses sent by message. Never share a seed phrase. Already paid? Keep your original hash and do not pay again.'

export function exactTrx(value: string) {
  return /^\d+(?:\.\d{1,6})?$/.test(value)
}

export function formatTransfer(amount: number) {
  return amount.toLocaleString('en-US', {maximumFractionDigits: 6})
}

export type CheckoutCatalog = {
  success?: boolean
  fundingAsset?: string
  depositMethods?: string[]
  companyTrxWallet?: string
  depositWallet?: string
  standard?: {minimumTrx: number; maximumTrx: number}
  premium?: {requiredTrx: number}
  pro?: {negotiatedMinimumTrx: number; maximumExclusiveTrx: number}
  plus?: {checkoutEnabled: boolean; quoteRequired: boolean; requiredTrx?: number}
  referralExpiresAt?: string
}

export function receivingAddress(catalog: CheckoutCatalog | null, tier: FileFolderTier, amount: number,
  asset: 'trx' | 'usdt' = 'trx', referral = false) {
  if (catalog?.success !== true || catalog.fundingAsset !== 'TRX' ||
      !Array.isArray(catalog.depositMethods) || !catalog.depositMethods.includes(asset.toUpperCase()) ||
      getFileFolderTier(amount,tier) !== tier) return ''
  const address = catalog.companyTrxWallet
  if (typeof address !== 'string' || !/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address) ||
      (catalog.depositWallet != null && catalog.depositWallet !== address)) return ''
  if (referral && !(Date.parse(catalog.referralExpiresAt || '') > Date.now())) return ''
  switch (tier) {
    case 'standard':
      return catalog.standard?.minimumTrx === prices.standardMinimumFlameCoin &&
        catalog.standard.maximumTrx === prices.standardMaximumFlameCoin ? address : ''
    case 'premium':
      return catalog.premium?.requiredTrx === amount ? address : ''
    case 'pro':
      return catalog.pro?.negotiatedMinimumTrx === prices.proNegotiatedMinimumFlameCoin &&
        catalog.pro.maximumExclusiveTrx === prices.proMaximumExclusiveFlameCoin ? address : ''
    case 'plus':
      // A price reference alone does not authorize an unquoted transfer.
      return asset === 'usdt' || (catalog.plus?.checkoutEnabled === true &&
        catalog.plus.quoteRequired === false && catalog.plus.requiredTrx === amount) ? address : ''
    default: return ''
  }
}
