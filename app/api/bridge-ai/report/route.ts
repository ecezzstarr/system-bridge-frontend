import { NextRequest, NextResponse } from 'next/server'
import { neon } from '@/lib/pg-neon'
import { resolveClientToken } from '@/lib/client-vault'
import { ensureClientWorkshopSchema } from '@/lib/client-system-workshop'

async function clientIdFromRequest(request: NextRequest) {
 const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || null
 return resolveClientToken(token)
}

export async function POST(request: NextRequest) {
  const clientId = await clientIdFromRequest(request)
  if (!clientId) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    const sql = neon(process.env.DATABASE_URL!)
    await ensureClientWorkshopSchema(sql)
    const [client] = await sql`SELECT id, name, file_number, referred_by_bridger_id AS assigned_bridger_id FROM users WHERE id=${clientId}::uuid LIMIT 1`
    if (!client) return NextResponse.json({ error: 'Client not found' }, { status: 404 })

    const messages = await sql`
      SELECT position, sender_type, created_at
      FROM client_messages WHERE client_id=${clientId}::uuid
      ORDER BY created_at DESC LIMIT 60
    `
    if (!messages.length) return NextResponse.json({ success: true, message: 'No interaction record is available yet.', report: null })

    // Native, source-grounded account report. Counts are observed messages,
    // not inferred obligations, needs, customer revenue or verified outcomes.
    const clientMessages=messages.filter(m=>m.sender_type==='client').length
    const bridgeReplies=messages.filter(m=>m.sender_type==='bridge_ai').length
    const companyMessages=messages.length-clientMessages-bridgeReplies
    const summary=messages.length+' recent recorded interactions for this File Folder: '+clientMessages+' Client messages, '+bridgeReplies+' Bridge Flame replies and '+companyMessages+' other recorded role messages. Broader semantic analysis is not commissioned.'
    const insights=['Recorded message counts do not establish work completion, approval or income.']
    const recommended=['Review the original authorized conversation and any open workshop operations to identify the next verified movement.']
    const [report] = await sql`
      INSERT INTO bridge_ai_reports (client_id,file_number,bridger_id,report_type,summary,insights,recommended_actions,source_message_count)
      VALUES (${client.id}::uuid,${client.file_number || null},${client.assigned_bridger_id || null},'interaction_insight',${summary},${JSON.stringify(insights)}::jsonb,${JSON.stringify(recommended)}::jsonb,${messages.length})
      RETURNING *
    `
    return NextResponse.json({ success: true, report })
  } catch (error: any) {
    console.error('Bridge AI report error:', error)
    return NextResponse.json({ error: error.message || 'Bridge AI report failed' }, { status: 500 })
  }
}
