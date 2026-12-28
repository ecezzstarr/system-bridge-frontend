import crypto from 'node:crypto'
import { normalizeFileFolderTrxReference } from '@/lib/file-folder-payment-reference'
import { fileFolderCheckoutReady } from '@/lib/file-folder-checkout-readiness'
import { recordCompanyFormationMovement } from '@/lib/company-formation-movement'
import { notifyAdminOrder } from '@/lib/admin-order-notifications'
import { NextRequest, NextResponse } from 'next/server'
import { neon } from '@/lib/pg-neon'
import { getPool } from '@/lib/db'
import { ensureClientFileFolderSchema } from '@/lib/client-file-folder'
import { FILE_FOLDER_PRICING, fileFolderTierLabel, getFileFolderTier, isValidFileFolderAmount } from '@/lib/file-folder-pricing'
import { requireWorkshopAuthorization } from '@/lib/workshop-auth'
import { recordSystemEvent } from '@/lib/system-events'
import { requireApiUser } from '@/lib/api-auth'
import { issueWeaveReceipt } from '@/lib/weave-receipts'
import { getPublicFlameMovementAttribution, publicFlameMovementCodeFromRequest, recordPublicFlameMovementEvent } from '@/lib/public-flame-movement'
import { provisionPurchasedFileFolderCustomerDoor } from '@/lib/client-customer-door-provisioning'

const sql = neon(process.env.DATABASE_URL!)
function validPrice(value: unknown, tier?: string | null) { const amount = Number(value); return isValidFileFolderAmount(amount, tier) && amount <= 100000000 }
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const purchaseId = searchParams.get('purchaseId')?.trim() || ''
    const bridgeCode = searchParams.get('bridgeCode')?.trim() || ''

    if (!purchaseId) return NextResponse.json({ error: 'purchaseId is required' }, { status: 400 })

    const [purchase] = await sql`
      SELECT id,file_number,client_id,buyer_name,buyer_email,buyer_phone,amount_trx,file_folder_tier,status,bridge_code,created_at,confirmed_at
      FROM file_folder_purchases
      WHERE id=${purchaseId}::uuid
      LIMIT 1
    `
    if (!purchase) return NextResponse.json({ error: 'File Folder purchase not found' }, { status: 404 })

    if (bridgeCode) {
      if (!purchase.bridge_code || purchase.bridge_code !== bridgeCode) {
        return NextResponse.json({ error: 'Purchase does not belong to this Bridge crossing' }, { status: 403 })
      }
    } else {
      const user = await requireApiUser(request)
      if (!user || !purchase.client_id || String(purchase.client_id) !== String(user.id)) {
        return NextResponse.json({ error: 'Purchase access denied' }, { status: 403 })
      }
    }

    const amountFlameCoin = Number(purchase.amount_trx || 0)
    const fileFolderTier = getFileFolderTier(amountFlameCoin, purchase.file_folder_tier) || getFileFolderTier(amountFlameCoin)
    const confirmed = purchase.status === 'confirmed' && Boolean(purchase.file_number)
    return NextResponse.json({
      success: true,
      purchase: {
        id: purchase.id,
        status: purchase.status,
        fileNumber: purchase.file_number || null,
        amountFlameCoin: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusFlameCoin : amountFlameCoin,
        amountTrx: amountFlameCoin,
        usdtReference: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusUsdt : null,
        fileFolderTier,
        confirmedAt: purchase.confirmed_at || null,
      },
      crossing: confirmed ? {
        ready: true,
        registerUrl: `/client/register?fileNumber=${encodeURIComponent(purchase.file_number)}`,
        systemSwitchUrl: '/client/system-switch',
      } : {
        ready: false,
      },
    })
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Unable to read File Folder purchase' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid File Folder purchase request.' }, { status: 400 })
    if (body.paymentMethod != null && body.paymentMethod !== 'trx' && body.paymentMethod !== 'usdt') return NextResponse.json({ error: 'Choose TRX or USDT on the TRON network.' }, { status: 400 })
    const paymentMethod = body.paymentMethod === 'usdt' ? 'usdt' : 'trx'
    const paymentReference = normalizeFileFolderTrxReference(body.paymentReference)
    if (!paymentReference) return NextResponse.json({ error: 'Paste a 64-character TRON transaction hash (TxID), or a TRONSCAN transaction link. The hash is for manual Administrations verification.' }, { status: 400 })
    const publicCrossing = request.nextUrl?.pathname === '/api/public/file-folder/purchase'
    if (!await fileFolderCheckoutReady()) return NextResponse.json({error:'File Folder checkout is temporarily unavailable. Do not send another payment; contact Administrations if you already paid.'},{status:503})
    const fileNumber = typeof body.fileNumber === 'string' && body.fileNumber.trim() ? body.fileNumber.trim().toUpperCase() : null
    const rawAmount = body.amountFlameCoin ?? body.amountTrx
    // Do not infer a payment amount from an absent/empty field or accept a
    // value that cannot be transferred exactly at native TRX precision.
    if ((typeof rawAmount !== 'number' && typeof rawAmount !== 'string') ||
        !/^\d+(?:\.\d{1,6})?$/.test(String(rawAmount)) ||
        (body.amountFlameCoin != null && body.amountTrx != null && Number(body.amountFlameCoin) !== Number(body.amountTrx))) {
      return NextResponse.json({error:'Enter the exact original TRX amount, with at most six decimal places. Do not send another payment.'},{status:400})
    }
    const amountFlameCoin = Number(rawAmount)
    const requestedTier = typeof body.fileFolderTier === 'string' ? body.fileFolderTier.trim().toLowerCase() : null
    if(body.fileFolderTier != null && !['standard','pro','premium','plus'].includes(requestedTier || ''))
      return NextResponse.json({error:'Choose a valid File Folder tier before submitting the original payment proof.'},{status:400})
    const fileFolderTier = getFileFolderTier(amountFlameCoin, requestedTier)
    let usdtQuote:import('@/lib/file-folder-usdt-quote').FileFolderUsdtQuote|null=null
    if(paymentMethod==='usdt'){
      if(!publicCrossing)return NextResponse.json({error:'Use the public File Folder checkout for USDT payments.'},{status:400})
      const quotes=await import('@/lib/file-folder-usdt-quote')
      if(!await quotes.usdtCheckoutSchemaReady())return NextResponse.json({error:'USDT checkout is temporarily unavailable. Retain any original proof.'},{status:503})
      usdtQuote=quotes.readFileFolderUsdtQuote(body.quoteToken)
      if(!usdtQuote||usdtQuote.tier!==fileFolderTier||usdtQuote.amountTrx!==amountFlameCoin)return NextResponse.json({error:'A matching issued USDT quote is required. Do not pay again; contact Forensics if the original quote was lost.'},{status:400})
    }

    const buyerName = typeof body.buyerName === 'string' ? body.buyerName.trim() : null
    const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim() : null
    const buyerPhone = typeof body.buyerPhone === 'string' ? body.buyerPhone.trim() : null
    const user = await requireApiUser(request)
    if (user && user.role !== 'client') {
      return NextResponse.json({
        error: publicCrossing
          ? 'This device is signed into a staff account. Open the public File Folder checkout in a separate guest browser session and submit the original transaction hash. No second payment is needed.'
          : "File Folder ownership and private System Switch access belong to Clients. Staff positions support Client movement without entering another Client's private File Folder.",
      }, { status: 403 })
    }
    const clientId = user?.role === 'client' ? user.id : null
    const movementCode = publicFlameMovementCodeFromRequest(request)
    const movementAttribution = await getPublicFlameMovementAttribution(movementCode)
    const movementBridgerId = movementAttribution?.referral_owner_role === 'bridger'
      ? String(movementAttribution.referral_owner_id)
      : null
    if (!clientId && (!buyerName || !buyerPhone)) {
      return NextResponse.json({
        error: 'Prospect name and phone are required so Administrations can issue the File Number after payment verification.',
      }, { status: 400 })
    }
    if(publicCrossing&&body.bridgeCode!=null&&(typeof body.bridgeCode!=='string'||!/^[A-Za-z0-9_-]{8,32}$/.test(body.bridgeCode)))return NextResponse.json({error:'The original referral is invalid. Keep your payment hash and do not pay again.'},{status:400})
    const bridgeCode = typeof body.bridgeCode === 'string' ? body.bridgeCode.trim().slice(0,32) : null
    if(usdtQuote&&(usdtQuote.bridgeCode||null)!==bridgeCode)return NextResponse.json({error:'The original USDT quote belongs to a different referral. Keep your original proof.'},{status:400})
    // A previously committed public checkout can be recovered even if its short-
    // lived referral later expires. Only the exact original hash, return key,
    // amount, tier and crossing match. No new proof is admitted by this read.
    if(publicCrossing&&bridgeCode&&fileFolderTier&&typeof body.returnToken==='string'&&/^[A-Za-z0-9_-]{43}$/.test(body.returnToken)){
      const {rows:[prior]}=await getPool().query(`SELECT p.id,p.status,p.file_number,p.amount_trx,p.file_folder_tier,p.payment_method${usdtQuote?',p.amount_usdt,p.payment_quote':''}
        FROM file_folder_purchases p JOIN public_file_folder_purchase_access a ON a.purchase_id=p.id
        WHERE lower(trim(p.payment_reference))=$1 AND a.token_hash=$2 AND p.amount_trx=$3
        AND p.file_folder_tier=$4 AND p.payment_method=$5 AND p.bridge_code=$6 LIMIT 1`,
        [paymentReference,crypto.createHash('sha256').update(body.returnToken).digest('hex'),amountFlameCoin,fileFolderTier,paymentMethod,bridgeCode])
      if(prior&&(!usdtQuote||(prior.payment_quote?.id===usdtQuote.id&&Number(prior.amount_usdt)===usdtQuote.amountUsdt)))return NextResponse.json({success:true,purchase:{id:prior.id,status:prior.status,fileNumber:prior.file_number,amountFlameCoin:Number(prior.amount_trx),amountTrx:Number(prior.amount_trx),fileFolderTier:prior.file_folder_tier,paymentAsset:prior.payment_method==='usdt'?'USDT':'TRX',amountUsdt:prior.amount_usdt==null?null:Number(prior.amount_usdt)},accessToken:body.returnToken,message:'Original File Folder purchase recovered. No additional payment is needed.'})
    }
    let directBridgerId: string | null = null
    let providerKey: string | null = null
    let providerName: string | null = null
    let flameName: string | null = null
    let flameExternalId: string | null = null
    if (bridgeCode) {
      // Both native Bridger Bridge AI paths and ChatGPT/Flame crossings must
      // validate against their actual database owner before purchase. Never
      // infer the Bridger from an Agent referral code or a URL shape.
      const [bridgerPath] = await sql`
        SELECT b.bridger_id
        FROM bridge_ais b
        JOIN users u ON u.id=b.bridger_id
        WHERE b.bridge_code=${bridgeCode}
          AND b.status='active'
          AND u.role IN ('bridger','admin')
          AND u.is_active=true
        LIMIT 1
      `
      if(bridgerPath){
        directBridgerId=String(bridgerPath.bridger_id)
      }else{
        let [trustedCrossing] = await sql`
          SELECT provider_key,provider_name,flame_name,flame_external_id
          FROM chatgpt_bridge_sessions
          WHERE code=${bridgeCode} AND expires_at>NOW()
          LIMIT 1
        `
        // Only a valid signed USDT quote from within this original referral's
        // lifetime may submit delayed proof; Forensics still checks the chain.
        if(!trustedCrossing&&usdtQuote&&usdtQuote.bridgeCode===bridgeCode){
          const [quotedCrossing]=await sql`SELECT provider_key,provider_name,flame_name,flame_external_id
            FROM chatgpt_bridge_sessions WHERE code=${bridgeCode}
              AND created_at<=${new Date(usdtQuote.issuedAt).toISOString()}::timestamptz
              AND expires_at>=${new Date(usdtQuote.expiresAt).toISOString()}::timestamptz LIMIT 1`
          trustedCrossing=quotedCrossing
        }
        if(!trustedCrossing) return NextResponse.json({error:'Bridge crossing not found or inactive'},{status:400})
        providerKey=trustedCrossing.provider_key||null
        providerName=trustedCrossing.provider_name||null
        flameName=trustedCrossing.flame_name||null
        flameExternalId=trustedCrossing.flame_external_id||null
      }
    }
    if (!validPrice(amountFlameCoin, requestedTier) || !fileFolderTier) {
      return NextResponse.json({
        error: `Choose Standard from ${FILE_FOLDER_PRICING.standardMinimumFlameCoin.toLocaleString()} to ${FILE_FOLDER_PRICING.standardMaximumFlameCoin.toLocaleString()} TRX, an explicitly negotiated Pro sale from ${FILE_FOLDER_PRICING.proNegotiatedMinimumFlameCoin.toLocaleString()} up to below ${FILE_FOLDER_PRICING.premiumFlameCoin.toLocaleString()} TRX (normal Pro starting value ${FILE_FOLDER_PRICING.proStartingFlameCoin.toLocaleString()}), or Premium at exactly ${FILE_FOLDER_PRICING.premiumFlameCoin.toLocaleString()} TRX; Plus is ${FILE_FOLDER_PRICING.plusFlameCoin.toLocaleString()} TRX priced at ${FILE_FOLDER_PRICING.plusTrx.toLocaleString()} TRX (reference ${FILE_FOLDER_PRICING.plusUsdt.toLocaleString()} USDT).`,
      }, { status: 400 })
    }
    if (fileNumber) {
      const [folder] = await sql`SELECT * FROM client_file_folders WHERE file_number=${fileNumber} LIMIT 1`
      if (!folder) return NextResponse.json({ error: 'File Folder not found' }, { status: 404 })
      if (folder.client_id) return NextResponse.json({ error: 'File Folder is already active' }, { status: 409 })
    }
    // The same native TRX transfer must never fund a wallet and a File Folder.
    const paymentLock = await getPool().connect()
    let record:any
    const suppliedToken = typeof body.returnToken === 'string' && /^[A-Za-z0-9_-]{43}$/.test(body.returnToken) ? body.returnToken : null
    const accessToken = publicCrossing ? suppliedToken || crypto.randomBytes(32).toString('base64url') : null
    try {
      await paymentLock.query('BEGIN')
      await paymentLock.query('SELECT pg_advisory_xact_lock(hashtext($1))',['client-tron:'+paymentReference])
      const existing=await paymentLock.query('SELECT id FROM file_folder_purchases WHERE LOWER(trim(payment_reference))=$1 LIMIT 1',[paymentReference])
      const deposit=await paymentLock.query("SELECT id FROM deposits WHERE method='tron' AND lower(trim(receipt_data))=$1 AND status IN ('pending','approved') LIMIT 1",[paymentReference])
      const orderTable=await paymentLock.query("SELECT to_regclass('weave_flame_coin_orders') AS name")
      const order=orderTable.rows[0]?.name?await paymentLock.query("SELECT id FROM weave_flame_coin_orders WHERE payment_method IN ('trx','usdt') AND lower(trim(bank_reference))=$1 LIMIT 1",[paymentReference]):{rows:[]}
      const bridgeTable=await paymentLock.query("SELECT to_regclass('bridge_deposits') AS name")
      const bridge=bridgeTable.rows[0]?.name?await paymentLock.query("SELECT id FROM bridge_deposits WHERE lower(trim(tx_hash))=$1 AND status IN ('pending','approved') LIMIT 1",[paymentReference]):{rows:[]}
      const crossRail=await import('@/lib/file-folder-usdt-conflicts')
      const otherUsdt=(usdtQuote||await crossRail.usdtConflictSchemaReady(paymentLock))?await crossRail.findUsdtFeeConflict(paymentLock,paymentReference):false
      if (existing.rows.length && accessToken && suppliedToken) {
        const resumed=await paymentLock.query(`SELECT p.id,p.status,p.file_number,p.amount_trx,p.file_folder_tier,p.payment_method${usdtQuote?',p.amount_usdt,p.payment_quote':''}
           FROM file_folder_purchases p JOIN public_file_folder_purchase_access a ON a.purchase_id=p.id
           WHERE p.id=$1::uuid AND a.token_hash=$2 AND p.amount_trx=$3 AND p.file_folder_tier=$4 AND p.payment_method=$5 AND p.bridge_code IS NOT DISTINCT FROM $6`,
           [existing.rows[0].id,crypto.createHash('sha256').update(accessToken).digest('hex'),amountFlameCoin,fileFolderTier,paymentMethod,bridgeCode])
        if(resumed.rows[0]&&(!usdtQuote||(resumed.rows[0].payment_quote?.id===usdtQuote.id&&Number(resumed.rows[0].amount_usdt)===usdtQuote.amountUsdt))) {
          await paymentLock.query('COMMIT')
          const prior=resumed.rows[0]
          return NextResponse.json({success:true,purchase:{id:prior.id,status:prior.status,fileNumber:prior.file_number,amountFlameCoin:Number(prior.amount_trx),amountTrx:Number(prior.amount_trx),fileFolderTier:prior.file_folder_tier,paymentAsset:prior.payment_method==='usdt'?'USDT':'TRX',amountUsdt:prior.amount_usdt==null?null:Number(prior.amount_usdt)},accessToken,message:'Original File Folder purchase recovered. No additional payment is needed.'})
        }
      }
      if(existing.rows.length||deposit.rows.length||bridge.rows.length||order.rows.length||otherUsdt){
        await paymentLock.query('ROLLBACK')
        return NextResponse.json({error:'Payment reference already recorded'}, {status:409})
      }
      const inserted=usdtQuote?await paymentLock.query(`INSERT INTO file_folder_purchases (file_number,client_id,buyer_name,buyer_email,buyer_phone,amount_trx,file_folder_tier,payment_method,payment_reference,bridge_code,provider_key,provider_name,flame_name,flame_external_id,bridger_id,movement_code,amount_ngn,status,amount_usdt,payment_quote) VALUES ($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::uuid,$16,NULL,'pending_admin_confirmation',$17,$18::jsonb) RETURNING *`,[fileNumber,clientId||null,buyerName,buyerEmail,buyerPhone,amountFlameCoin,fileFolderTier,paymentMethod,paymentReference,bridgeCode,providerKey,providerName,flameName,flameExternalId,directBridgerId||movementBridgerId,movementAttribution?.movement_code||null,usdtQuote.amountUsdt,JSON.stringify(usdtQuote)]):await paymentLock.query(`INSERT INTO file_folder_purchases (file_number,client_id,buyer_name,buyer_email,buyer_phone,amount_trx,file_folder_tier,payment_method,payment_reference,bridge_code,provider_key,provider_name,flame_name,flame_external_id,bridger_id,movement_code,amount_ngn,status)
        VALUES ($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::uuid,$16,NULL,'pending_admin_confirmation') RETURNING *`,
        [fileNumber,clientId||null,buyerName,buyerEmail,buyerPhone,amountFlameCoin,fileFolderTier,paymentMethod,paymentReference,bridgeCode,providerKey,providerName,flameName,flameExternalId,directBridgerId||movementBridgerId,movementAttribution?.movement_code||null])
      record=inserted.rows[0]
      if(accessToken) await paymentLock.query('INSERT INTO public_file_folder_purchase_access (purchase_id,token_hash) VALUES ($1::uuid,$2)',[record.id,crypto.createHash('sha256').update(accessToken).digest('hex')])
      await paymentLock.query('COMMIT')
    }catch(error){await paymentLock.query('ROLLBACK').catch(()=>{});throw error}
    finally{paymentLock.release()}
    const tierLabel = fileFolderTierLabel(fileFolderTier)
    await notifyAdminOrder({orderId:String(record.id),event:'placed',department:directBridgerId||movementBridgerId?'bridger':'client',subject:'File Folder purchase awaiting verification',detail:`${buyerName} requested ${tierLabel} File Folder for ${usdtQuote?usdtQuote.amountUsdt.toLocaleString('en-US',{maximumFractionDigits:6})+' USDT (TRC-20)':amountFlameCoin.toLocaleString()+' TRX'} through ${bridgeCode?'Bridge AI':'public crossing'}. Verify payment before Client activation`,adminPath:'/admin/control-center?section=bridge',actorId:directBridgerId||movementBridgerId||clientId||null,actorName:'Bridge of Radiance'})
    await recordCompanyFormationMovement('file_folder_payment_submitted',String(record.id))
      .catch(error=>console.error('[File Folder formation notification]',error))
    await recordSystemEvent({ eventType: 'file_folder_purchased', actorId: clientId, subjectType: 'file_folder_purchase', subjectId: String(record.id), source: 'bridge-file-folder', payload: { fileNumber, amountFlameCoin, fileFolderTier, paymentMethod, paymentReference } })
    const receipt = clientId ? await issueWeaveReceipt({ userId: clientId, kind: 'purchase', source: 'file_folder', sourceId: String(record.id), amount: usdtQuote?.amountUsdt??amountFlameCoin, currency: usdtQuote?'USDT':'TRX', status: 'pending', description: `${tierLabel} File Folder purchase submitted`, metadata: { fileNumber, fileFolderTier, paymentMethod, paymentReference, plusFlameCoinValue: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusFlameCoin : null, plusUsdtReference: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusUsdt : null } }).catch(error=>{console.error('[File Folder pending receipt]',error);return null}) : null
    try {
      await recordPublicFlameMovementEvent({
        movementCode,
        eventType: 'file_folder_purchase',
        userId: clientId,
        subjectId: String(record.id),
        metadata: { amountFlameCoin, fileFolderTier, bridgerId: directBridgerId || movementBridgerId },
      })
    } catch (movementError) {
      console.error('[Public Flame Movement] File Folder attribution failed:', movementError)
    }
    return NextResponse.json({
      success: true,
      purchase: {
        id: record.id,
        status: record.status,
        fileNumber: record.file_number || null,
        amountFlameCoin: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusFlameCoin : Number(record.amount_trx || amountFlameCoin),
        amountTrx: Number(record.amount_trx || amountFlameCoin),
        paymentAsset: usdtQuote?'USDT':'TRX',amountUsdt:usdtQuote?.amountUsdt??null,
        usdtReference: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusUsdt : null,
        fileFolderTier,
      },
      receipt,
      ...(accessToken ? { accessToken, publicCrossing: { purchaseId: record.id } } : {}),
      fileFolderTier,
      crossing: { ready: false },
      message: `${tierLabel} File Folder payment recorded. Administrations will verify the payment and issue the File Number. ${fileFolderTier === 'plus' ? 'Plus includes completed working systems and an immediately ready Customer Door upon Client activation.' : 'The included Customer Door construction will then start.'}`,
    }, { status: 201 })
  } catch (error: any) { console.error('[File Folder purchase]',error); return NextResponse.json({ error: 'Unable to record or recover File Folder purchase. Retain your payment reference and retry; do not pay again.' }, { status: 503 }) }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireWorkshopAuthorization(request)
  if (!auth.authorized) return auth.response
  try {
    await ensureClientFileFolderSchema(sql)
    const body = await request.json()
    const purchaseId = typeof body.purchaseId === 'string' ? body.purchaseId : ''
    const fileNumber = typeof body.fileNumber === 'string' && body.fileNumber.trim() ? body.fileNumber.trim().toUpperCase() : ''
    const clientId = typeof body.clientId === 'string' ? body.clientId : ''
    const clientName = typeof body.clientName === 'string' ? body.clientName : ''
    if (!purchaseId || !fileNumber || !clientId || !clientName) return NextResponse.json({ error: 'purchaseId, fileNumber, clientId and clientName are required' }, { status: 400 })
    const [targetClient] = await sql`SELECT id,role FROM users WHERE id=${clientId}::uuid AND role='client' LIMIT 1`
    if (!targetClient) return NextResponse.json({ error: 'File Folder can only be assigned to a Client account' }, { status: 400 })
    const [purchase] = await sql`SELECT * FROM file_folder_purchases WHERE id=${purchaseId}::uuid LIMIT 1`
    if(purchase?.payment_method==='usdt')return NextResponse.json({error:'USDT purchases must be verified through the Forensics payment queue.'},{status:409})
    if (!purchase) return NextResponse.json({ error: 'Purchase record not found' }, { status: 404 })
    if (purchase.status === 'confirmed') return NextResponse.json({ error: 'Purchase is already confirmed' }, { status: 409 })
    const [folder] = await sql`SELECT * FROM client_file_folders WHERE file_number=${fileNumber} LIMIT 1`
    if (!folder) return NextResponse.json({ error: 'File Folder not found. Create/issue the File Number first.' }, { status: 404 })
    if (folder.client_id && String(folder.client_id) !== String(clientId)) return NextResponse.json({ error: 'File Folder is already assigned' }, { status: 409 })
    const [claimed] = await sql`UPDATE client_file_folders SET client_id=${clientId}::uuid,client_name=${clientName},status='active',claimed_at=COALESCE(claimed_at,NOW()),updated_at=NOW() WHERE file_number=${fileNumber} AND (client_id IS NULL OR client_id=${clientId}::uuid) RETURNING *`
    if (!claimed) return NextResponse.json({ error: 'File Folder could not be activated' }, { status: 409 })

    const customerDoor = await provisionPurchasedFileFolderCustomerDoor({
      sql,
      clientId,
      fileNumber,
      clientName,
    })

    const [confirmed] = await sql`UPDATE file_folder_purchases SET file_number=${fileNumber},client_id=${clientId}::uuid,status='confirmed',confirmed_at=NOW(),confirmed_by=${auth.session.user.id}::uuid WHERE id=${purchaseId}::uuid RETURNING *`
    await recordSystemEvent({ eventType: 'file_number_issued', actorId: auth.session.user.id, actorRole: 'admin', subjectType: 'client_file_folder', subjectId: fileNumber, source: 'admin-file-folder', payload: { purchaseId, clientId } })
    await recordSystemEvent({ eventType: 'client_registered', actorId: clientId, actorRole: 'client', subjectType: 'client_file_folder', subjectId: fileNumber, source: 'bridge-file-folder', payload: { purchaseId } })
    await recordSystemEvent({
      eventType: 'customer_door_construction_started',
      actorId: clientId,
      actorRole: 'client',
      subjectType: 'customer_door_build',
      subjectId: customerDoor.buildId,
      source: 'file-folder-purchase',
      payload: {
        purchaseId,
        fileNumber,
        publicPath: customerDoor.publicPath,
        parts: customerDoor.parts,
        completesAt: customerDoor.completesAt,
        durationMinutes: customerDoor.durationMinutes,
        boostOptional: customerDoor.boostOptional,
      },
    })
    return NextResponse.json({ success: true, folder: claimed, purchase: confirmed, customerDoor, aiProviderAllocation: null })
  } catch (error: any) { return NextResponse.json({ error: error?.message || 'Unable to confirm File Folder purchase' }, { status: 500 }) }
}
