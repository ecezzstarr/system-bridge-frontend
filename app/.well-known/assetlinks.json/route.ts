import { NextResponse } from 'next/server'
import { WEAVE_PUBLIC_DOMAIN } from '@/lib/weave-origin'
import { buildPlayAssociation } from '@/lib/weave-play-association'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  const hostname = request.headers.get('host')?.toLowerCase()
  const statement = hostname === WEAVE_PUBLIC_DOMAIN
    ? buildPlayAssociation(process.env.WEAVE_PLAY_APP_SIGNING_SHA256)
    : null
  if (!statement) {
    return NextResponse.json({ error: 'Android association not configured' }, {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
  return NextResponse.json(statement, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
