import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { sql } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const identity = await getAuthUser(request)
    if (!identity?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Company reserve authority belongs to Administration.
    const userResult = await sql`SELECT role FROM users WHERE id = ${identity.id}::uuid`
    const user = userResult[0]
    if (user?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden - Administrations access required' }, { status: 403 })
    }

    const companyWalletResult = await sql`
      SELECT w.id,w.tron_address,w.balance_trx,w.balance_usdt FROM wallets w
      JOIN users u ON w.user_id = u.id
      WHERE u.role = 'admin'
      ORDER BY w.created_at ASC
      LIMIT 1
    `

    // Get platform wallet (system wallet where all funds are stored)
    const platformWalletResult = await sql`
      SELECT w.id,w.tron_address,w.balance_trx,w.balance_usdt FROM wallets w
      JOIN users u ON w.user_id = u.id
      WHERE u.name = 'PLATFORM_WALLET'
      LIMIT 1
    `

    const companyWallet = companyWalletResult[0]
    const platformWallet = platformWalletResult[0]
    
    // Get locked funds in escrow (platform wallet funds)
    const escrowStats = await sql`
      SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total_locked
      FROM escrow
      WHERE status = 'locked' AND currency = 'Flame Coin'
    `

    // Get total transaction count
    const txStats = await sql`
      SELECT COUNT(*) as total_transactions
      FROM transactions
      WHERE currency = 'Flame Coin' AND status = 'completed'
    `

    // Get recent sweeps from platform wallet to company wallet
    const recentSweeps = await sql`
      SELECT * FROM transactions
      WHERE type = 'sweep' AND currency = 'Flame Coin' AND status = 'completed'
      ORDER BY completed_at DESC
      LIMIT 10
    `

    return NextResponse.json({
      companyWallet: {
        id: companyWallet?.id,
        address: companyWallet?.tron_address,
        trx: parseFloat(companyWallet?.balance_trx) || 0,
        usdt: parseFloat(companyWallet?.balance_usdt) || 0,
      },
      platformWallet: {
        id: platformWallet?.id,
        address: platformWallet?.tron_address,
        trx: parseFloat(platformWallet?.balance_trx) || 0,
        usdt: parseFloat(platformWallet?.balance_usdt) || 0,
      },
      stats: {
        totalLocked: parseFloat((escrowStats as any[])[0]?.total_locked || 0),
        totalTransactions: parseInt((txStats as any[])[0]?.total_transactions || 0),
        lastSweep: (recentSweeps as any[])[0]?.completed_at || null,
      },
      recentSweeps: (recentSweeps as any[]).map((tx: any) => ({
        id: tx.id,
        amount: tx.amount,
        from: tx.from_address,
        to: tx.to_address,
        completedAt: tx.completed_at,
      })),
    })
  } catch (error: unknown) {
    console.error('[WEAVE] Fund wall error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
