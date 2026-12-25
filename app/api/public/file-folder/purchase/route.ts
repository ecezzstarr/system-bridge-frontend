import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { neon } from '@/lib/pg-neon'
import { POST as submitFileFolderPurchase } from '@/app/api/bridge/file-folder/purchase/route'
import { FILE_FOLDER_PRICING, getFileFolderTier } from '@/lib/file-folder-pricing'
import { requireApiUser } from '@/lib/api-auth'
import { activatePurchasedFileFolderForClient } from '@/lib/file-folder-purchase-activation'

const sql = neon(process.env.DATABASE_URL!)

function tokenHash(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

async function verifyPurchaseAccess(purchaseId: string, accessToken: string) {
  const [access] = await sql`
    SELECT purchase_id
    FROM public_file_folder_purchase_access
    WHERE purchase_id=${purchaseId}::uuid
      AND token_hash=${tokenHash(accessToken)}
    LIMIT 1
  `
  return Boolean(access)
}

async function readPurchase(purchaseId: string) {
  const [purchase] = await sql`
    SELECT
      id,
      file_number,
      client_id,
      buyer_name,
      buyer_email,
      buyer_phone,
      amount_trx,payment_method,
      file_folder_tier,
      status,
      created_at,
      confirmed_at
    FROM file_folder_purchases
    WHERE id=${purchaseId}::uuid
    LIMIT 1
  `
  if(purchase?.payment_method==='usdt'){const [payment]=await sql`SELECT amount_usdt FROM file_folder_purchases WHERE id=${purchaseId}::uuid`;return {...purchase,amount_usdt:payment?.amount_usdt}}
  return purchase || null
}

function purchaseResponse(purchase: any, clientOwnsPurchase = false) {
  const amountFlameCoin = Number(purchase.amount_trx || 0)
  const fileFolderTier = getFileFolderTier(amountFlameCoin, purchase.file_folder_tier) || getFileFolderTier(amountFlameCoin)
  const confirmed = purchase.status === 'confirmed' && Boolean(purchase.file_number)

  return {
    success: true,
    purchase: {
      id: purchase.id,
      status: purchase.status,
      fileNumber: purchase.file_number || null,
      amountFlameCoin: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusFlameCoin : amountFlameCoin,
      amountTrx: amountFlameCoin,
      paymentAsset: purchase.payment_method==='usdt'?'USDT':'TRX',
      amountUsdt: purchase.amount_usdt==null?null:Number(purchase.amount_usdt),
      usdtReference: fileFolderTier === 'plus' ? FILE_FOLDER_PRICING.plusUsdt : null,
      fileFolderTier,
      confirmedAt: purchase.confirmed_at || null,
    },
    crossing: confirmed
      ? clientOwnsPurchase
        ? {
            ready: true,
            clientActive: true,
            systemSwitchUrl: '/client/system-switch',
          }
        : {
            ready: true,
            clientActive: false,
            registerUrl: `/client/register?fileNumber=${encodeURIComponent(purchase.file_number)}`,
          }
      : { ready: false },
  }
}

export async function POST(request: NextRequest) {
  // The shared purchase transaction creates the private return key atomically.
  // Never create a payment record and then attempt a second independent token write.
  return submitFileFolderPurchase(request)
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const purchaseId = searchParams.get('purchaseId')?.trim() || ''
    const accessToken = searchParams.get('accessToken')?.trim() || ''

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(purchaseId) || !/^[A-Za-z0-9_-]{43}$/.test(accessToken)) {
      return NextResponse.json({ error: 'purchaseId and accessToken are required' }, { status: 400 })
    }

    if (!(await verifyPurchaseAccess(purchaseId, accessToken))) {
      return NextResponse.json({ error: 'Purchase access denied' }, { status: 403 })
    }

    const purchase = await readPurchase(purchaseId)
    if (!purchase) return NextResponse.json({ error: 'File Folder purchase not found' }, { status: 404 })

    const user = await requireApiUser(request)
    const clientOwnsPurchase = Boolean(
      user?.role === 'client' && purchase.client_id && String(purchase.client_id) === String(user.id)
    )

    return NextResponse.json(
      purchaseResponse(purchase, clientOwnsPurchase),
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error: any) {
    console.error('[public file-folder purchase GET]', error)
    return NextResponse.json({ error: 'Unable to read purchase status. Retain your original proof and do not pay again.' }, { status: 503 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const purchaseId = typeof body.purchaseId === 'string' ? body.purchaseId.trim() : ''
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : ''

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(purchaseId) || !/^[A-Za-z0-9_-]{43}$/.test(accessToken)) {
      return NextResponse.json({ error: 'purchaseId and accessToken are required' }, { status: 400 })
    }

    if (!(await verifyPurchaseAccess(purchaseId, accessToken))) {
      return NextResponse.json({ error: 'Purchase access denied' }, { status: 403 })
    }

    const user = await requireApiUser(request)
    if (!user || user.role !== 'client') {
      return NextResponse.json({ error: 'Client login required to attach this purchase' }, { status: 401 })
    }

    let purchase = await readPurchase(purchaseId)
    if (!purchase) return NextResponse.json({ error: 'File Folder purchase not found' }, { status: 404 })

    if (purchase.client_id && String(purchase.client_id) !== String(user.id)) {
      return NextResponse.json({ error: 'This File Folder purchase is already attached to another Client' }, { status: 409 })
    }

    if (!purchase.client_id) {
      const [claimed] = await sql`
        UPDATE file_folder_purchases
        SET client_id=${user.id}::uuid
        WHERE id=${purchaseId}::uuid
          AND client_id IS NULL
        RETURNING *
      `
      if (!claimed) return NextResponse.json({error:"This purchase was claimed concurrently. Sign in to the original Client account."},{status:409})
      purchase = claimed
    }

    if (purchase.status === 'confirmed' && purchase.file_number) {
      await activatePurchasedFileFolderForClient({
        sql,
        clientId: String(user.id),
        fileNumber: String(purchase.file_number),
        clientName: user.name || purchase.buyer_name || 'Client',
        purchaseId,
      })
      purchase = await readPurchase(purchaseId)
    }

    return NextResponse.json(
      purchaseResponse(purchase, true),
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error: any) {
    console.error('[public file-folder purchase PATCH]', error)
    return NextResponse.json({ error: error?.message || 'Unable to attach File Folder purchase to Client' }, { status: 500 })
  }
}
