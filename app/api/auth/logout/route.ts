import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

/** Revoke exactly the presented bearer, including during maintenance/suspension.
 * A verified fingerprint can also remove this browser's matching push registration.
 */
export async function POST(request: NextRequest) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token || token.length > 1024) return NextResponse.json({error:'Session token required'}, {status:401,headers:{'Cache-Control':'no-store'}})
  // Older clients send no device marker. Invalid markers never prevent session logout.
  const marker = request.headers.get('X-Weave-Push-Fingerprint')
  const fingerprint = marker && /^[a-f0-9]{64}$/.test(marker) ? marker : null
  try {
    const revoked = await sql`DELETE FROM sessions WHERE token=${token} RETURNING user_id`
    let pushRevoked=false
    if(fingerprint&&revoked[0]?.user_id){
      try{
        // The session itself identifies the owner, not a submitted user id.
        // The SHA-256 covers endpoint and both existing browser keys, so no endpoint/key
        // needs to be logged, returned, stored in localStorage, or sent with logout.
        await sql`DELETE FROM weave_push_subscriptions
          WHERE user_id=${revoked[0].user_id}::uuid
          AND encode(sha256(convert_to(endpoint || chr(10) || p256dh || chr(10) || auth,'UTF8')),'hex')=${fingerprint}`
        pushRevoked=true // exact deletion completed; an already absent registration is fine
      }catch{
        // Hosts without push schema and transient push errors must not roll back logout.
        console.warn('[logout] phone registration cleanup unavailable')
      }
    }
    return NextResponse.json({success:true,pushRevoked}, {headers:{'Cache-Control':'private, no-store'}})
  } catch {
    // Never log bearer, fingerprint, endpoint or keys.
    console.error('[logout] session revocation failed')
    return NextResponse.json({error:'Unable to revoke session'}, {status:503,headers:{'Cache-Control':'no-store'}})
  }
}
