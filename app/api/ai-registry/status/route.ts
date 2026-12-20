import {dotConfig} from '@/lib/hope-dot'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { FLAME_INSTITUTION } from '@/lib/company-flame'
import { creativeAvailability } from '@/lib/weave-creative-production'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store' }
  const authUser = await getAuthUser(request)
  if (!authUser || authUser.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers })
  }

  const { provider, types } = FLAME_INSTITUTION
  const creative = creativeAvailability(authUser.role)
  const riverToolConfigured = [process.env.OPENAI_API_KEY, process.env.GOOGLE_AI_KEY, process.env.GEMINI_API_KEY].some(key => Boolean(key?.trim()))
  const agents = [
    {
      id: 'eight', name: types.eight.name,
      description: 'Administrations’ Flame for development and release evidence. Changes still require workshop authorization.',
      status: 'Native workshop available',
    },
    {
      id: 'river', name: types.river.name,
      description: 'Interaction and authorized outreach. A conversation tool being configured does not verify live calling.',
      status: riverToolConfigured ? 'Conversation tool configured' : 'Conversation tool not configured',
    },
    {
      id: 'echo', name: types.echo.name,
      description: 'Personal workspace companion for role-scoped guidance and supported operations. Uses the account’s prepaid Flame allowance.',
      status: 'Native workspace available',
    },
    {
      id: 'file-folder', name: types.file_folder.name,
      description: 'Technical operations inside a Client’s File Folder, within the owner’s authorization.',
      status: 'Native owner-scoped operations available',
    },
  ]

  return NextResponse.json({
    success: true, provider, agents,
    creative: { dot: Boolean(dotConfig()), image: creative.image, text: creative.text },
  }, { headers })
}
