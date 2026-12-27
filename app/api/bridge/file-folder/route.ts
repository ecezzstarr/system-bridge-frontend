import { fileFolderCheckoutReady } from '@/lib/file-folder-checkout-readiness'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { NextRequest,NextResponse } from 'next/server'
import {getPool} from '@/lib/db'
import {normalizeFileFolderReferral} from '@/lib/file-folder-referral'
import {readFileFolderReferralExpiry} from '@/lib/file-folder-referral-sales'
import { FILE_FOLDER_PRICING } from '@/lib/file-folder-pricing'
import { WORLD_RULES } from '@/lib/world/constants'

export async function GET(request?:NextRequest) {
  let referralExpiresAt:string|null=null
  try {
    const shield=await getDivineShieldState()
    if (shield.active || !await fileFolderCheckoutReady()) return NextResponse.json({error:'Checkout is temporarily unavailable. Do not send TRX until it reopens.'},{status:503})
    const query=request?new URL(request.url).searchParams:null
    if(query?.has('bridgeCode')){const code=normalizeFileFolderReferral(query.get('bridgeCode'));referralExpiresAt=code?await readFileFolderReferralExpiry(getPool(),code):null;if(!referralExpiresAt)return NextResponse.json({error:'This referral is no longer available. Do not send payment. If you already paid, keep the original transaction hash and private return key.'},{status:409,headers:{'Cache-Control':'private, no-store'}})}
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
    ...(referralExpiresAt?{referralExpiresAt}:{}),
  },{headers:{'Cache-Control':'private, no-store'}})
}
