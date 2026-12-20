import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { sql } from '@/lib/db'
import { WORLD_RULES } from '@/lib/world/constants'
import { notifyDepositSubmitted } from '@/lib/deposit-notifications'
import { flameCoinMethodEnabled } from '@/lib/weave-flame-coin-sales'
import { submitClientTronDeposit } from '@/lib/client-trx-deposits'

export const dynamic='force-dynamic'

export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user||user.role!=='client')return NextResponse.json({error:'Client login required'},{status:403})
  try{
    const deposits=await sql`
      SELECT id,amount_trx,amount_usd,method,currency,status,receipt_data,created_at,updated_at,verified_at
      FROM deposits WHERE user_id=${user.id}::uuid AND method IN ('tron','paystack')
      ORDER BY created_at DESC LIMIT 30
    `
    return NextResponse.json({success:true,deposits,fundingEnabled:flameCoinMethodEnabled('trx'),companyTrxWallet:flameCoinMethodEnabled('trx')?WORLD_RULES.COMPANY_TRX_WALLET:null},{headers:{'Cache-Control':'private, no-store'}})
  }catch(error){console.error('[client TRX deposit history]',error);return NextResponse.json({error:'Deposit history unavailable'},{status:503})}
}
export async function POST(request:NextRequest) {
  const user=await getAuthUser(request)
  if(!user||user.role!=='client')return NextResponse.json({error:'Client login required. Staff use Paystack.'},{status:403})
  if(!flameCoinMethodEnabled('trx'))return NextResponse.json({error:'Client TRX funding awaits Company payment authorization and wallet ownership verification.'},{status:503})
  try {
    const body=await request.json()
    const result=await submitClientTronDeposit(user.id,body?.amountTrx,body?.txHash)
    if(!result.existing)await notifyDepositSubmitted({
      depositorId:user.id,depositorName:user.name||user.username||user.email,role:'Client',
      depositId:String(result.id),rail:'TRX',amountLabel:result.amount.toLocaleString()+' TRX',
      secondaryLabel:'Submitted for blockchain and ownership verification; no credit yet.',
      adminLink:'/admin/client-deposits',
    }).catch(error=>console.error('[TRX deposit notification]',error))
    return NextResponse.json({success:true,depositId:result.id,status:'pending',amountTrx:result.amount,
      companyTrxWallet:WORLD_RULES.COMPANY_TRX_WALLET},{status:result.existing?200:201})
  }catch(error){
    const message=error instanceof Error?error.message:'Unable to record TRX deposit'
    const invalid=/transaction (hash|ID)|TRX amount|already recorded/i.test(message)
    if(!invalid)console.error('[Client TRX deposit]',error)
    return NextResponse.json({error:invalid?message:'TRX deposit is temporarily unavailable. No credit was applied.'},{status:invalid?400:503})
  }
}
