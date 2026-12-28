import { NextRequest,NextResponse } from 'next/server'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { fileFolderCheckoutReady } from '@/lib/file-folder-checkout-readiness'
import { getFileFolderUsdtQuote,signFileFolderUsdtQuote } from '@/lib/file-folder-usdt-quote'
import {getPool} from '@/lib/db'
import {normalizeFileFolderReferral} from '@/lib/file-folder-referral'
import {readFileFolderReferralExpiry} from '@/lib/file-folder-referral-sales'
import { getFileFolderTier } from '@/lib/file-folder-pricing'

export async function GET(request:NextRequest){
  const headers={'Cache-Control':'private, no-store'}
  try{
    if((await getDivineShieldState()).active||!await fileFolderCheckoutReady())throw Error('Checkout unavailable')
    const rawAmount=request.nextUrl.searchParams.get('amountTrx'),requested=request.nextUrl.searchParams.get('tier')
    if(!rawAmount||!/^\d+(?:\.\d{1,6})?$/.test(rawAmount))return NextResponse.json({error:'Choose an exact TRX amount with at most six decimal places.'},{status:400,headers})
    const amount=Number(rawAmount)
    const tier=getFileFolderTier(amount,requested)
    if(!tier||tier!==requested)return NextResponse.json({error:'Choose a valid File Folder amount and tier.'},{status:400,headers})
    const params=request.nextUrl.searchParams
    const code=normalizeFileFolderReferral(params.get('bridgeCode'))
    const expiry=params.has('bridgeCode')?(code?await readFileFolderReferralExpiry(getPool(),code):null):null
    if(params.has('bridgeCode')&&!expiry)return NextResponse.json({error:'This referral is no longer available. Keep any paid proof and do not send another payment.'},{status:409,headers})
    const plain=await getFileFolderUsdtQuote(amount,tier)
    if(expiry&&plain.expiresAt>Date.parse(expiry))return NextResponse.json({error:'This referral will expire before a full quote window. Do not pay; request a fresh referral.'},{status:409,headers})
    const quote={...plain,...(code&&expiry?{bridgeCode:code,referralExpiresAt:Date.parse(expiry)}:{})}
    return NextResponse.json({quote,quoteToken:signFileFolderUsdtQuote(quote)},{headers})
  }catch{return NextResponse.json({error:'USDT checkout quote unavailable. Do not send payment until an exact quote is shown.'},{status:503,headers})}
}
