import { recordCompanyFormationMovement } from '@/lib/company-formation-movement'
import { NextRequest, NextResponse } from 'next/server'
import { sql, getPool } from '@/lib/db'

import { WORLD_RULES } from '@/lib/world/constants'
import { FILE_FOLDER_PRICING, fileFolderTierLabel, getFileFolderTier } from '@/lib/file-folder-pricing'
import { notifyDepositSubmitted } from '@/lib/deposit-notifications'

const COMPANY_TRX_WALLET = WORLD_RULES.COMPANY_TRX_WALLET

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params
    const body = await request.json()

    const {
      sessionId,
      prospectId,
      name,
      phone,
      amountFlameCoin,
      tierTrx,
      txHash,
    } = body

    if (!name?.trim() || !phone?.trim()) {
      return NextResponse.json(
        { error: 'Name and phone are required' },
        { status: 400 }
      )
    }

    if (!txHash || typeof txHash !== 'string' || ! /^[0-9a-f]{64}$/i.test(txHash.trim())) {
      return NextResponse.json(
        { error: 'A 64-character TRX transaction hash is required' },
        { status: 400 }
      )
    }

    const submittedAmount = Number(amountFlameCoin ?? tierTrx)
    const fileFolderTier = submittedAmount === FILE_FOLDER_PRICING.premiumFlameCoin
      ? getFileFolderTier(submittedAmount, 'premium')
      : getFileFolderTier(submittedAmount, 'pro')

    if (!fileFolderTier) {
      return NextResponse.json(
        {
          error: 'Invalid Pro or Premium File Folder amount',
          proNegotiatedMinimum: FILE_FOLDER_PRICING.proNegotiatedMinimumFlameCoin,
          proStartingPrice: FILE_FOLDER_PRICING.proStartingFlameCoin,
          premiumPrice: FILE_FOLDER_PRICING.premiumFlameCoin,
          currency: 'TRX',
          valuationCurrency: 'USD',
        },
        { status: 400 }
      )
    }

    const bridges = await sql`
      SELECT
        b.id,
        b.bridge_code,
        b.bridger_id
      FROM bridge_ais b
      WHERE b.bridge_code = ${code}
        AND b.status = 'active'
      LIMIT 1
    `

    if (bridges.length === 0) {
      return NextResponse.json(
        { error: 'Bridge not found or inactive' },
        { status: 404 }
      )
    }

    const bridge = bridges[0]

    /*
     * Bridge prospect sales are Pro or Premium.
     * Pro normally starts at 6,500 TRX and may be negotiated down to 3,000.
     * Premium is exactly 35,800 TRX.
     */
    const hash=txHash.trim().toLowerCase()
    const paymentLock=await getPool().connect()
    let result:any[]
    try {
      await paymentLock.query('BEGIN')
      await paymentLock.query('SELECT pg_advisory_xact_lock(hashtext($1))',['client-tron:'+hash])
      const bank=await paymentLock.query("SELECT id FROM deposits WHERE method='tron' AND lower(trim(receipt_data))=$1 AND status IN ('pending','approved') LIMIT 1",[hash])
      const existingBridge=await paymentLock.query("SELECT id FROM bridge_deposits WHERE lower(trim(tx_hash))=$1 AND status IN ('pending','approved') LIMIT 1",[hash])
      const orderTable=await paymentLock.query("SELECT to_regclass('weave_flame_coin_orders') AS name")
      const order=orderTable.rows[0]?.name?await paymentLock.query("SELECT id FROM weave_flame_coin_orders WHERE payment_method='trx' AND lower(trim(bank_reference))=$1 LIMIT 1",[hash]):{rows:[]}
      const purchaseTable=await paymentLock.query("SELECT to_regclass('file_folder_purchases') AS name")
      const purchase=purchaseTable.rows[0]?.name?await paymentLock.query("SELECT id FROM file_folder_purchases WHERE lower(trim(payment_reference))=$1 LIMIT 1",[hash]):{rows:[]}
      if(bank.rows.length||existingBridge.rows.length||purchase.rows.length||order.rows.length){
        await paymentLock.query('ROLLBACK')
        return NextResponse.json({error:'Payment reference already recorded'},{status:409})
      }
      const inserted=await paymentLock.query(`INSERT INTO bridge_deposits (id,bridge_id,bridger_id,session_id,outreach_id,prospect_name,prospect_phone,tier_trx,status,tx_hash,company_wallet,created_at,updated_at)
        VALUES (gen_random_uuid(),$1::uuid,$2,$3,$4,$5,$6,$7,'pending',$8,$9,NOW(),NOW()) RETURNING id`,
        [bridge.id,bridge.bridger_id||null,sessionId||null,prospectId||null,name.trim(),phone.trim(),submittedAmount,hash,COMPANY_TRX_WALLET])
      result=inserted.rows
      await paymentLock.query('COMMIT')
    }catch(error){await paymentLock.query('ROLLBACK').catch(()=>{});throw error}
    finally{paymentLock.release()}

    const tierLabel = fileFolderTierLabel(fileFolderTier)
    await notifyDepositSubmitted({
      depositorId: null,
      depositorName: name.trim(),
      role: 'Prospect Client',
      depositId: result[0].id,
      rail: 'BRIDGE_TRX',
      amountLabel: `${submittedAmount.toLocaleString()} TRX`,
      secondaryLabel: `${tierLabel} File Folder`,
      adminLink: '/admin/control-center#bridge',
    })

    await recordCompanyFormationMovement('bridge_payment_submitted',String(result[0].id))
      .catch(error=>console.error('[Bridge formation notification]',error))

    return NextResponse.json({
      success: true,
      depositId: result[0].id,
      amount: submittedAmount,
      fileFolderTier,
      currency: 'TRX',
      fundingAsset: 'TRX',
      valuationCurrency: 'USD',
      status: 'pending',
      companyWallet: COMPANY_TRX_WALLET,
      message:
        `${tierLabel} TRX File Folder payment submitted for administrator verification. Payment is recorded in TRX.`,
    })
  } catch (error: any) {
    console.error('[bridge deposit] error:', error)

    return NextResponse.json(
      { error: 'Failed to submit File Folder payment' },
      { status: 500 }
    )
  }
}
