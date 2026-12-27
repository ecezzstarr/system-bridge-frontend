import { NextRequest,NextResponse } from 'next/server'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { fileFolderCheckoutReady } from '@/lib/file-folder-checkout-readiness'
import { getFileFolderUsdtQuote,signFileFolderUsdtQuote } from '@/lib/file-folder-usdt-quote'
import { getFileFolderTier } from '@/lib/file-folder-pricing'

export async function GET(request:NextRequest){
  const headers={'Cache-Control':'private, no-store'}
  try{
    if((await getDivineShieldState()).active||!await fileFolderCheckoutReady())throw Error('Checkout unavailable')
    const amount=Number(request.nextUrl.searchParams.get('amountTrx')),requested=request.nextUrl.searchParams.get('tier')
    const tier=getFileFolderTier(amount,requested)
    if(!tier||tier!==requested)return NextResponse.json({error:'Choose a valid File Folder amount and tier.'},{status:400,headers})
    const quote=await getFileFolderUsdtQuote(amount,tier)
    return NextResponse.json({quote,quoteToken:signFileFolderUsdtQuote(quote)},{headers})
  }catch{return NextResponse.json({error:'USDT checkout quote unavailable. Do not send payment until an exact quote is shown.'},{status:503,headers})}
}
