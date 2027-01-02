import { NextRequest, NextResponse } from 'next/server'

import { runFileFolderSalesManager } from '@/lib/file-folder-sales-manager'
import { hasWeaveSchedulerAuthority } from '@/lib/weave-scheduler-auth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authorized = await hasWeaveSchedulerAuthority(request, {
    workflowPath: '.github/workflows/weave-file-folder-sales-manager.yml',
  })
  if (!authorized) return NextResponse.json({ error: 'Unauthorized scheduler' }, { status: 401 })

  try {
    const result = await runFileFolderSalesManager()
    // Scheduler logs receive only aggregate outcome, never internal action keys,
    // owner identities or prospect references.
    return NextResponse.json({success:true,enabled:result.enabled,status:result.status,
      confirmedSales:result.metrics.confirmedSales,remainingSales:result.metrics.remainingSales,
      reviewMovements: result.echo?.actions.length??0})
  } catch (error: any) {
    console.error('[file-folder-sales-manager cron] failed', error)
    return NextResponse.json({ error: 'Sales manager run could not be verified. Review the private Administrations records.' }, { status: 503 })
  }
}
