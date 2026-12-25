import { fileFolderCheckoutReady } from '@/lib/file-folder-checkout-readiness'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { NextResponse } from 'next/server'
import { FILE_FOLDER_PRICING } from '@/lib/file-folder-pricing'
import { WORLD_RULES } from '@/lib/world/constants'

export async function GET() {
  try {
    const shield=await getDivineShieldState()
    if (shield.active || !await fileFolderCheckoutReady()) return NextResponse.json({error:'Checkout is temporarily unavailable. Do not send TRX until it reopens.'},{status:503})
  } catch { return NextResponse.json({error:'Checkout is temporarily unavailable. Do not send TRX until it reopens.'},{status:503}) }
  const policy=await import('@/lib/file-folder-usdt-quote')
  const usdtAllowed=policy.usdtCheckoutEnabled()&&await policy.usdtCheckoutSchemaReady().catch(()=>false)
  const premiumPriceFlameCoin = FILE_FOLDER_PRICING.premiumFlameCoin
  const standardMinimumFlameCoin = FILE_FOLDER_PRICING.standardMinimumFlameCoin
  const standardMaximumFlameCoin = FILE_FOLDER_PRICING.standardMaximumFlameCoin
  const proStartingFlameCoin = FILE_FOLDER_PRICING.proStartingFlameCoin
  const proNegotiatedMinimumFlameCoin = FILE_FOLDER_PRICING.proNegotiatedMinimumFlameCoin

  return NextResponse.json({
    success: true,
    fundingAsset: 'TRX',
    creditedAsset: 'TRX',
    valuationCurrency: 'USD',
    companyTrxWallet: WORLD_RULES.COMPANY_TRX_WALLET,
    depositWallet: WORLD_RULES.COMPANY_TRX_WALLET,
    plus: {priceFlameCoin:FILE_FOLDER_PRICING.plusFlameCoin,quoteRequired:true,checkoutEnabled:false},
    premium: {
      priceFlameCoin: premiumPriceFlameCoin,
      requiredTrx: premiumPriceFlameCoin,
      fixed: true,
    },
    pro: {
      startingFlameCoin: proStartingFlameCoin,
      negotiatedMinimumFlameCoin: proNegotiatedMinimumFlameCoin,
      maximumExclusiveFlameCoin: premiumPriceFlameCoin,
      startingTrx: proStartingFlameCoin,
      negotiatedMinimumTrx: proNegotiatedMinimumFlameCoin,
      maximumExclusiveTrx: premiumPriceFlameCoin,
      fixed: false,
      negotiated: true,
    },
    standard: {
      minimumFlameCoin: standardMinimumFlameCoin,
      maximumFlameCoin: standardMaximumFlameCoin,
      minimumTrx: standardMinimumFlameCoin,
      maximumTrx: standardMaximumFlameCoin,
      fixed: false,
    },

    // Compatibility aliases for older clients. Canonical callers should use
    // standard/pro/premium above instead of inferring a tier from these values.
    standardPriceFlameCoin: standardMaximumFlameCoin,
    minimumProspectPriceFlameCoin: proNegotiatedMinimumFlameCoin,
    standardPriceTrx: standardMaximumFlameCoin,
    minimumProspectPriceTrx: proNegotiatedMinimumFlameCoin,
    requiredTrx: premiumPriceFlameCoin,
    depositMethods: usdtAllowed?['TRX','USDT']:['TRX'],
  })
}
