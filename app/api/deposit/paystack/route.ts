import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool } from '@/lib/db'
import { getTrxPaymentNgnRate } from '@/lib/trx-payment'
import { ngnToFlameCoin, isStaffCurrencyRole } from '@/lib/flame-coin'
import { createPaystackReference, initializePaystackTransaction } from '@/lib/paystack'
import { getPaystackConfig } from '@/lib/paystack-config'
import { notifyDepositSubmitted } from '@/lib/deposit-notifications'
import {standardPaystackWalletAvailability} from '@/lib/standard-paystack-wallet-eligibility'

export const dynamic = 'force-dynamic'

/** Authenticated user's Paystack payment history; display status without assuming payment. */
export async function GET(request: NextRequest) {
  const user = await getAuthUser(request)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const result = await getPool().query(
      `SELECT d.id,d.amount_usd,d.amount_trx,d.method,d.currency,d.status,d.receipt_data,
         d.created_at,d.verified_at,
         EXISTS(
           SELECT 1 FROM ledger_entries l
           WHERE l.user_id=d.user_id AND l.entry_type='deposit' AND l.amount>0
             AND l.metadata->>'deposit_id'=d.id::text
             AND l.metadata->>'event_type'='paystack.manual_admin_credit'
         ) AS manual_credited
       FROM deposits d WHERE d.user_id=$1::uuid AND d.method='paystack'
       ORDER BY d.created_at DESC LIMIT 30`,
      [user.id],
    )
    return NextResponse.json({ success: true, deposits: result.rows }, {
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' },
    })
  } catch (error) {
    console.error('[Paystack deposit history]', error)
    return NextResponse.json({ error: 'Deposit history is temporarily unavailable' }, { status: 503 })
  }
}

export async function POST(request: NextRequest) {
  const user = await getAuthUser(request)
  if (!user) return NextResponse.json({error:'Unauthorized'},{status:401})
  const standardClient=user.role==='client'
  if (!isStaffCurrencyRole(user.role)&&!standardClient) return NextResponse.json({error:'Paystack wallet funding is not available for this position.'},{status:403})
  let providerAttempted=false
  try {
    if(standardClient){
      const availability=await standardPaystackWalletAvailability(user.id)
      if(!availability.eligible)return NextResponse.json({checkoutState:'not_created',error:'Paystack funding requires an active verified Standard File Folder.'},{status:403})
      if(!availability.available)return NextResponse.json({checkoutState:'not_created',error:'Standard Paystack deposit is unavailable. No checkout was created.'},{status:503})
    }
    const body = await request.json()
    const requestId=standardClient&&typeof body?.requestId==='string'?body.requestId.toLowerCase():null
    if(standardClient&&(!requestId||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId)))return NextResponse.json({checkoutState:'not_created',error:'A valid unique checkout request is required.'},{status:400})
    const amountNgn = Number(body?.amount)
    const amountKobo = Math.round(amountNgn * 100)
    if (!Number.isFinite(amountNgn) || amountNgn < 1 || amountNgn > 100000000 ||
        !Number.isSafeInteger(amountKobo) || Math.abs(amountNgn * 100 - amountKobo) > 0.000001) {
      return NextResponse.json({error:'Enter a valid NGN amount (minimum ₦1, maximum ₦100,000,000, up to two decimals).'}, {status:400})
    }
    if (!user.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) return NextResponse.json({error:'A valid email is required on your Weave account for Paystack checkout.'},{status:400})
    const {rateNgnPerTrx,source:rateSource}=await getTrxPaymentNgnRate()
    if(rateSource!=='live') return NextResponse.json({checkoutState:'not_created',error:'Live TRX/NGN rate unavailable. No checkout was created. Try again later.'},{status:503})
    const flameCoin=ngnToFlameCoin(amountNgn,rateNgnPerTrx)
    if (!Number.isFinite(flameCoin)||flameCoin<=0) return NextResponse.json({error:'This amount cannot produce a valid TRX credit.'},{status:400})
    const reference=standardClient?`STANDARD-${requestId}`:createPaystackReference(user.role.toUpperCase())
    const pool=getPool()
    const config=await getPaystackConfig()
    const origin=(config.publicOrigin||process.env.WEAVE_PUBLIC_ORIGIN||new URL(request.url).origin).replace(/\/$/,'')
    if (!origin.startsWith('https://')) throw new Error('WEAVE_PUBLIC_ORIGIN must use HTTPS')
    if(standardClient&&(!config.configured||config.mode!=='live'||!config.verifiedAt||!config.secretKey.startsWith('sk_live_')||origin!=='https://weavingsystem.online'))return NextResponse.json({checkoutState:'not_created',error:'Standard Paystack configuration is unavailable.'},{status:503})
    // One statement prevents an orphaned pending request if the ledger write fails.
    const insertSql=
      `WITH request AS (
         INSERT INTO deposits(user_id,amount_usd,amount_trx,status,method,currency,receipt_data,created_at,updated_at)
         VALUES($1::uuid,$2,$3,'pending','paystack','NGN',$4,NOW(),NOW()) RETURNING id
       )
       INSERT INTO ledger_entries(user_id,entry_type,amount,currency,description,metadata)
       SELECT $1::uuid,'deposit',0,'TRX','Paystack deposit pending payment verification',
         $5::jsonb || jsonb_build_object('deposit_id',request.id) FROM request
       RETURNING metadata->>'deposit_id' AS id`
    const params=[user.id,amountNgn,flameCoin,reference,JSON.stringify({payment_method:'Paystack',reference,ngn_amount:amountNgn,amount_kobo:amountKobo,rate_ngn_per_trx:rateNgnPerTrx,rate_source:rateSource,status:'pending',...(standardClient?{funding_scope:'standard_internal_wallet',request_id:requestId}: {})})]
    // Serialize a Standard checkout reference across requests. Never issue two
    // provider charge links for the same attempt, including interrupted requests.
    let inserted
    if(standardClient){
      const conn=await pool.connect()
      try{
        await conn.query('BEGIN')
        await conn.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[reference])
        const prior=await conn.query("SELECT id,user_id FROM deposits WHERE method='paystack' AND receipt_data=$1",[reference])
        if(prior.rowCount){
          await conn.query('COMMIT')
          return NextResponse.json({checkoutState:'unknown',error:'This checkout was already recorded. Review your wallet history before creating a new payment.'},{status:409})
        }
        inserted=await conn.query(insertSql,params)
        await conn.query('COMMIT')
      }catch(error){await conn.query('ROLLBACK').catch(()=>{});throw error}finally{conn.release()}
    }else inserted=await pool.query(insertSql,params)
    try {
      providerAttempted=true
      const checkout=await initializePaystackTransaction({
        email:user.email,amountKobo:amountKobo,reference,requireLive:standardClient,...(standardClient?{expectedLiveKeySha256:process.env.WEAVE_STANDARD_PAYSTACK_MERCHANT_KEY_SHA256}:{}),
        callbackUrl:origin+'/api/deposit/paystack/verify',
        metadata:{deposit_id:inserted.rows[0].id,user_id:user.id,user_role:user.role,...(standardClient?{funding_scope:'standard_internal_wallet'}:{}),flame_coin_amount:flameCoin,rate_ngn_per_trx:rateNgnPerTrx,rate_source:rateSource,custom_fields:[{display_name:'Weave deposit ID',variable_name:'weave_deposit_id',value:inserted.rows[0].id},{display_name:standardClient?'Weave internal TRX-denominated credit':'TRX credit',variable_name:'flame_coin_amount',value:String(flameCoin)}]},
      })
      await notifyDepositSubmitted({
        depositorId:user.id,
        depositorName:user.name||user.username||user.email,
        role:standardClient?'Standard Client':user.role==='admin'?'Administrations':user.role==='bridger'?'Bridger':'Agent',
        depositId:String(inserted.rows[0].id),
        rail:'PAYSTACK',
        amountLabel:'₦'+amountNgn.toLocaleString(),
        secondaryLabel:flameCoin.toLocaleString()+' TRX pending Paystack confirmation',
        adminLink:'/admin/control-center#deposits',
      })
      return NextResponse.json({success:true,depositId:inserted.rows[0].id,reference,amountNgn,trxAmount:flameCoin,flameCoin,paymentLink:checkout.authorizationUrl,status:'pending'})
    } catch(error) {
      // A broken handoff does not prove that the provider rejected the request.
      // Preserve the pending reference for owner reconciliation and webhooks.
      await pool.query(
        "INSERT INTO ledger_entries(user_id,entry_type,amount,currency,description,metadata) VALUES($1::uuid,'deposit',0,'TRX','Paystack checkout status unconfirmed',$2::jsonb)",
        [user.id,JSON.stringify({deposit_id:inserted.rows[0].id,payment_method:'Paystack',reference,ngn_amount:amountNgn,amount_kobo:amountKobo,status:'initialization_unknown'})],
      )
      throw error
    }
  } catch(error) {
    console.error('[Paystack deposit initialization]',error)
    return NextResponse.json(providerAttempted
      ? {checkoutState:'unknown',error:'Check deposit history before trying again.'}
      : {checkoutState:'not_created',error:'Checkout was not created. Please try again later.'},{status:503})
  }
}
