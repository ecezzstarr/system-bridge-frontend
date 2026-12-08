import {trustedMutationOrigin} from '@/lib/request-origin'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool, sql } from '@/lib/db'
import { ensureRegionalManagerCommissionSchema } from '@/lib/regional-manager-commission'
import { ensureManagerEmploymentTable } from '@/lib/manager-employment'
import { ensureRegionalOperationsSchema } from '@/lib/regional-manager-operations'

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const privateHeaders={'Cache-Control':'private, no-store'}

export async function GET(request: NextRequest) {
  const admin = await getAuthUser(request)
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'Administrations access required' }, { status: 403 })
  }
  await ensureRegionalManagerCommissionSchema()
  if(request.nextUrl.searchParams.get('view')==='team_setup'){
    try{
      await ensureManagerEmploymentTable()
      const [managers,leads,[available]]=await Promise.all([
        sql`SELECT rm.user_id AS id,u.name FROM weave_regional_manager_appointments rm
          JOIN users u ON u.id=rm.user_id AND u.is_active=true AND u.role IN ('agent','bridger')
          WHERE rm.status='active' AND rm.source_role IN ('agent','bridger')
          ORDER BY u.name,u.id LIMIT 250`,
        sql`SELECT me.user_id AS id,u.name,a.regional_manager_user_id AS manager_id
          FROM manager_employment me
          JOIN users u ON u.id=me.user_id AND u.is_active=true AND u.role IN ('agent','bridger')
          LEFT JOIN weave_regional_manager_distribution_managers a ON a.distribution_manager_user_id=me.user_id AND a.status='active'
          WHERE me.status IN ('probation','active') ORDER BY u.name,u.id LIMIT 500`,
        sql`SELECT to_regclass('public.weave_distribution_assistants') AS assistants`,
      ])
      const assistants=available?.assistants?await sql`SELECT a.user_id AS id,a.manager_user_id AS lead_id,u.name
        FROM weave_distribution_assistants a JOIN users u ON u.id=a.user_id
        WHERE a.status='approved' AND u.is_active=true AND u.role IN ('agent','bridger')
          AND a.manager_user_id=ANY(${leads.map(item=>item.id)}::uuid[])
        ORDER BY u.name,u.id`:[]
      return NextResponse.json({managers,leads,assistants},{headers:privateHeaders})
    }catch{
      return NextResponse.json({error:'Unable to verify the appointed regional team.'},{status:503,headers:privateHeaders})
    }
  }
  const [appointments, assignments] = await Promise.all([
    sql`
      SELECT rm.user_id, u.name, u.email, rm.source_role, rm.status, rm.appointed_at, rm.updated_at,
        COUNT(member.bridger_user_id)::int AS assigned_bridgers
      FROM weave_regional_manager_appointments rm
      JOIN users u ON u.id=rm.user_id
      LEFT JOIN weave_regional_manager_bridgers member
        ON member.regional_manager_user_id=rm.user_id AND member.status='active'
      GROUP BY rm.user_id,u.name,u.email,rm.source_role,rm.status,rm.appointed_at,rm.updated_at
      ORDER BY rm.appointed_at DESC
    `,
    sql`
      SELECT member.bridger_user_id, bridger.name AS bridger_name, bridger.email AS bridger_email,
        member.regional_manager_user_id, manager.name AS regional_manager_name,
        member.status, member.assigned_at
      FROM weave_regional_manager_bridgers member
      JOIN users bridger ON bridger.id=member.bridger_user_id
      JOIN users manager ON manager.id=member.regional_manager_user_id
      ORDER BY member.assigned_at DESC
    `,
  ])
  const distributionManagerAssignments = await sql`
    SELECT member.distribution_manager_user_id, lead.name AS distribution_manager_name,
      lead.email AS distribution_manager_email, lead.role AS source_role,
      member.regional_manager_user_id, manager.name AS regional_manager_name,
      member.status, member.assigned_at
    FROM weave_regional_manager_distribution_managers member
    JOIN users lead ON lead.id=member.distribution_manager_user_id
    JOIN users manager ON manager.id=member.regional_manager_user_id
    ORDER BY member.assigned_at DESC
  `
  return NextResponse.json({ success: true, appointments, assignments, distributionManagerAssignments })
}

export async function POST(request: NextRequest) {
  const admin = await getAuthUser(request)
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'Administrations access required' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const action = body?.action
  if (!['appoint', 'assign_bridger', 'assign_distribution_manager', 'unassign_distribution_manager', 'end_appointment', 'unassign_bridger'].includes(action)) {
    return NextResponse.json({ error: 'Unsupported Regional Manager action' }, { status: 400 })
  }

  await ensureRegionalManagerCommissionSchema()
  if (action === 'appoint') {
    const userId = String(body?.userId || '')
    const [candidate] = await sql`
      SELECT id, role, is_active FROM users WHERE id=${userId}::uuid LIMIT 1
    `
    if (!candidate || !candidate.is_active || !['bridger', 'agent'].includes(String(candidate.role))) {
      return NextResponse.json({ error: 'Ordinary Regional Managers must be active Bridgers or Agents; the Pro Regional Manager position is separate.' }, { status: 422 })
    }
    const [appointment] = await sql`
      INSERT INTO weave_regional_manager_appointments (user_id, source_role, status, updated_at)
      VALUES (${userId}::uuid, ${String(candidate.role)}, 'active', NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        source_role=EXCLUDED.source_role, status='active', updated_at=NOW()
      RETURNING *
    `
    return NextResponse.json({ success: true, appointment })
  }

  if (action === 'assign_distribution_manager') {
    const starter=body?.requireUnassigned===true
    if(starter&&!trustedMutationOrigin(request))return NextResponse.json({error:'Use the Weave workspace to confirm the team.'},{status:403,headers:privateHeaders})
    await ensureManagerEmploymentTable()
    const userId = String(body?.userId || '')
    const regionalManagerId = String(body?.regionalManagerId || '')
    if(starter&&(!UUID.test(userId)||!UUID.test(regionalManagerId)||userId.toLowerCase()===regionalManagerId.toLowerCase()))
      return NextResponse.json({error:'Choose two different appointed people.'},{status:422,headers:privateHeaders})
    const client = await getPool().connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT pg_advisory_xact_lock(hashtext('weave_regional_manager_distribution_manager_capacity'))")
      const lead = await client.query(`
        SELECT me.user_id FROM manager_employment me
        JOIN users u ON u.id=me.user_id
        WHERE me.user_id=$1::uuid AND me.status IN ('probation','active')
          AND u.is_active=true AND u.role IN ('agent','bridger')
        LIMIT 1 FOR UPDATE
      `, [userId])
      const appointment = await client.query(`
        SELECT rm.user_id FROM weave_regional_manager_appointments rm
        JOIN users u ON u.id=rm.user_id AND u.is_active=true AND u.role IN ('agent','bridger')
        WHERE rm.user_id=$1::uuid AND rm.status='active' AND rm.source_role IN ('bridger','agent')
        LIMIT 1 FOR SHARE OF rm,u
      `, [regionalManagerId])
      if (!lead.rows.length || !appointment.rows.length) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'Select an active lead Distribution Manager and an appointed Regional Manager.' }, { status: 422 })
      }
      if(starter){
        const existing=await client.query(`SELECT * FROM weave_regional_manager_distribution_managers
          WHERE distribution_manager_user_id=$1::uuid AND status='active' FOR UPDATE`,[userId])
        const assignment=existing.rows[0]
        if(assignment){
          if(String(assignment.regional_manager_user_id).toLowerCase()!==regionalManagerId.toLowerCase()){
            await client.query('ROLLBACK')
            return NextResponse.json({error:'This lead already works in another region. This setup does not move them.'},{status:409,headers:privateHeaders})
          }
          await client.query('COMMIT')
          return NextResponse.json({success:true,assignment,alreadyAssigned:true},{headers:privateHeaders})
        }
      }
      const capacity = await client.query(`
        SELECT COUNT(*)::int AS occupied FROM weave_regional_manager_distribution_managers
        WHERE regional_manager_user_id=$1::uuid AND status='active'
          AND distribution_manager_user_id<>$2::uuid
      `, [regionalManagerId, userId])
      if (Number(capacity.rows[0]?.occupied || 0) >= 10) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'This Regional Manager already oversees ten lead Distribution Managers.' }, { status: 409 })
      }
      const assigned = await client.query(`
        INSERT INTO weave_regional_manager_distribution_managers
          (distribution_manager_user_id,regional_manager_user_id,assigned_by,status,assigned_at,updated_at)
        VALUES ($1::uuid,$2::uuid,$3::uuid,'active',NOW(),NOW())
        ON CONFLICT (distribution_manager_user_id) DO UPDATE SET
          regional_manager_user_id=EXCLUDED.regional_manager_user_id,
          assigned_by=EXCLUDED.assigned_by,status='active',assigned_at=NOW(),updated_at=NOW()
        RETURNING *
      `, [userId, regionalManagerId, admin.id])
      await client.query('COMMIT')
      return NextResponse.json({ success: true, assignment: assigned.rows[0] })
    } catch (error) {
      try { await client.query('ROLLBACK') } catch {}
      throw error
    } finally {
      client.release()
    }
  }

  if (action === 'unassign_distribution_manager') {
    const userId = String(body?.userId || '')
    const [assignment] = await sql`
      UPDATE weave_regional_manager_distribution_managers SET status='ended',updated_at=NOW()
      WHERE distribution_manager_user_id=${userId}::uuid AND status='active' RETURNING *
    `
    if (!assignment) return NextResponse.json({ error: 'Active lead Distribution Manager assignment not found' }, { status: 404 })
    return NextResponse.json({ success: true, assignment })
  }

  if (action === 'assign_bridger') {
    const userId = String(body?.userId || '')
    const regionalManagerId = String(body?.regionalManagerId || '')
    const [bridger] = await sql`
      SELECT id FROM users WHERE id=${userId}::uuid AND role='bridger' AND is_active=true LIMIT 1
    `
    const [appointment] = await sql`
      SELECT user_id FROM weave_regional_manager_appointments
      WHERE user_id=${regionalManagerId}::uuid AND status='active' LIMIT 1
    `
    if (!bridger || !appointment) {
      return NextResponse.json({ error: 'Select an active Bridger and an appointed Regional Manager.' }, { status: 422 })
    }
    const [assignment] = await sql`
      INSERT INTO weave_regional_manager_bridgers
        (bridger_user_id,regional_manager_user_id,assigned_by,status,assigned_at,updated_at)
      VALUES (${userId}::uuid,${regionalManagerId}::uuid,${admin.id}::uuid,'active',NOW(),NOW())
      ON CONFLICT (bridger_user_id) DO UPDATE SET
        regional_manager_user_id=EXCLUDED.regional_manager_user_id,
        assigned_by=EXCLUDED.assigned_by,status='active',assigned_at=NOW(),updated_at=NOW()
      RETURNING *
    `
    return NextResponse.json({ success: true, assignment })
  }

  if (action === 'end_appointment') {
    await ensureRegionalOperationsSchema()
    const userId = String(body?.userId || '')
    const [appointment] = await sql`
      UPDATE weave_regional_manager_appointments SET status='ended',updated_at=NOW()
      WHERE user_id=${userId}::uuid AND status='active' RETURNING *
    `
    if (!appointment) return NextResponse.json({ error: 'Active Regional Manager appointment not found' }, { status: 404 })
    await sql`
      UPDATE weave_regional_manager_bridgers SET status='ended',updated_at=NOW()
      WHERE regional_manager_user_id=${userId}::uuid AND status='active'
    `
    await sql`
      UPDATE weave_regional_manager_distribution_managers SET status='ended',updated_at=NOW()
      WHERE regional_manager_user_id=${userId}::uuid AND status='active'
    `
    await sql`
      UPDATE weave_regional_manager_food_distribution_leads SET status='ended',updated_at=NOW()
      WHERE regional_manager_user_id=${userId}::uuid AND status='active'
    `
    await sql`
      UPDATE weave_regional_manager_agents SET status='ended',updated_at=NOW()
      WHERE regional_manager_user_id=${userId}::uuid AND status='active'
    `
    return NextResponse.json({ success: true, appointment })
  }

  const userId = String(body?.userId || '')
  const [assignment] = await sql`
    UPDATE weave_regional_manager_bridgers SET status='ended',updated_at=NOW()
    WHERE bridger_user_id=${userId}::uuid AND status='active' RETURNING *
  `
  if (!assignment) return NextResponse.json({ error: 'Active Bridger assignment not found' }, { status: 404 })
  return NextResponse.json({ success: true, assignment })
}
