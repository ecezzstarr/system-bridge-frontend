import { NextRequest, NextResponse } from 'next/server'
import { getPool, sql } from '@/lib/db'
import { resolveClientToken } from '@/lib/client-vault'
import { ensureEnterpriseDreamSchema } from '@/lib/enterprise-dream'
import { getLegionReferralCandidate } from '@/lib/legion-referral'
import { ensureLegionEmploymentSchema } from '@/lib/legion-employment'
import { getInstalledCapabilityTotals } from '@/lib/client-growth-world'
import { recordSystemEvent } from '@/lib/system-events'
import {notifyUser} from '@/lib/deposit-notifications'
import { getClientMonthlyStanding } from '@/lib/client-monthly-subscription'
import { ensureAgenticBridgerPurchaseTable, getAgenticBridgerPurchase } from '@/lib/agentic-bridger-purchase'

async function resolveClient(request:NextRequest){
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null
  return resolveClientToken(token,sql)
}

async function getEnterprise(clientId:string){
  const [enterprise]=await sql`
    SELECT a.*
    FROM enterprise_applications a
    WHERE a.client_id=${clientId}::uuid AND a.status='approved'
      AND EXISTS(
        SELECT 1 FROM client_built_systems q
        WHERE q.client_id=a.client_id AND q.file_number=a.file_number
          AND q.system_type='legion_quarters' AND q.status='active'
      )
    LIMIT 1
  `
  return enterprise
}

async function capacityState(clientId:string){
  const capability=await getInstalledCapabilityTotals(sql,clientId)
  const capacity=Math.max(3,3+Math.floor(Number(capability.legionCapacityBonus||0)))
  const [count]=await sql`SELECT COUNT(*)::int AS count FROM enterprise_legions WHERE client_id=${clientId}::uuid AND active=true AND employment_status='active'`
  return {capacity,count:Number(count?.count||0)}
}

export async function GET(request:NextRequest){
  const clientId=await resolveClient(request)
  if(!clientId)return NextResponse.json({success:false,error:'Client login required'},{status:401})
  await ensureEnterpriseDreamSchema(sql)
  await ensureLegionEmploymentSchema(sql)
  await ensureAgenticBridgerPurchaseTable()
  const enterprise=await getEnterprise(clientId)
  if(!enterprise)return NextResponse.json({success:false,error:'Build and activate Legion Quarters inside an approved enterprise before recruiting Legions.'},{status:409})

  const capacity=await capacityState(clientId)
  const monthlyStanding=await getClientMonthlyStanding(clientId)
  const candidates=await sql`
    SELECT u.id,u.name,u.username,u.role,u.subscription_status,u.subscription_expiry,
           EXISTS(
             SELECT 1 FROM legion_lifestyle_applications la
             WHERE la.applicant_user_id=u.id AND la.client_id=${clientId}::uuid AND la.status='pending'
           ) AS pending_with_client
    FROM users u
    WHERE u.role IN ('agent','bridger')
      AND COALESCE(u.is_active,true)=true
      AND (
        u.role='agent'
        OR EXISTS(SELECT 1 FROM bridger_agentic_purchases abp WHERE abp.user_id=u.id)
      )
      AND NOT EXISTS(
        SELECT 1 FROM enterprise_legions l
        WHERE l.source_user_id=u.id AND l.active=true AND l.employment_status='active'
      )
    ORDER BY u.role,u.name NULLS LAST,u.username
    LIMIT 200
  `

  const applications=await sql`
    SELECT la.*,u.name,u.username,u.email,u.role,a.enterprise_name
    FROM legion_lifestyle_applications la
    JOIN users u ON u.id=la.applicant_user_id
    JOIN enterprise_applications a ON a.id=la.enterprise_application_id
    WHERE la.client_id=${clientId}::uuid AND la.status IN ('pending','offered')
    ORDER BY CASE WHEN la.direction='candidate_application' THEN 0 ELSE 1 END,la.created_at DESC
  `

  const legions=await sql`
    SELECT l.id,l.source_user_id,l.name,l.source_role,l.function_title,l.profit_participation,l.sales_code,l.accepted_at,
           COUNT(o.id)::int AS orders,
           COUNT(o.id) FILTER(WHERE o.payment_status='received')::int AS paid_orders
    FROM enterprise_legions l
    LEFT JOIN client_store_orders o ON o.legion_id=l.id
    WHERE l.client_id=${clientId}::uuid AND l.active=true AND l.employment_status='active'
    GROUP BY l.id
    ORDER BY l.accepted_at DESC NULLS LAST,l.created_at DESC
  `

  const referralCandidate=await getLegionReferralCandidate(sql,clientId,String(enterprise.file_number),String(enterprise.id))
  return NextResponse.json({success:true,enterprise,capacity,candidates,applications,legions,referralCandidate,subscriptionActive:monthlyStanding.active},
    {headers:{'Cache-Control':'private, no-store'}})
}

export async function POST(request:NextRequest){
  const clientId=await resolveClient(request)
  if(!clientId)return NextResponse.json({success:false,error:'Client login required'},{status:401})
  await ensureEnterpriseDreamSchema(sql)
  await ensureLegionEmploymentSchema(sql)
  await ensureAgenticBridgerPurchaseTable()
  const enterprise=await getEnterprise(clientId)
  if(!enterprise)return NextResponse.json({success:false,error:'Legion Quarters are required before recruitment.'},{status:409})
  const monthlyStanding=await getClientMonthlyStanding(clientId)
  if(!monthlyStanding.active)return NextResponse.json({success:false,error:'Renew your 600 System Switch Client monthly subscription before recruiting new Legions.'},{status:403})
  const capacity=await capacityState(clientId)
  if(capacity.count>=capacity.capacity)return NextResponse.json({success:false,error:'Legion Quarter capacity is full.'},{status:409})

  const body=await request.json().catch(()=>({}))
  const action=String(body.action||'invite')

  if(action==='invite'||action==='invite_referral'){
    const userId=String(body.userId||'')
    const functionTitle=String(body.functionTitle||'Enterprise Legion').trim().slice(0,255)||'Enterprise Legion'
    const profitParticipation=String(body.profitParticipation||'').trim().slice(0,4000)||null
    if(!profitParticipation||profitParticipation.length<5)return NextResponse.json({success:false,error:'Specify earnings, commission or profit participation terms before offering exclusive Legion employment.'},{status:400})
    const note=String(body.note||'').trim().slice(0,2000)||null
    // Re-resolve the purchase on the server. Never switch recipients if the
    // Client's copy of the referral is stale or the Bridger is no longer eligible.
    if(action==='invite_referral'){
      const referral=await getLegionReferralCandidate(sql,clientId,String(enterprise.file_number),String(enterprise.id))
      if(!referral||referral.id!==userId)return NextResponse.json({success:false,error:'Your referring Bridger is no longer available for this invitation. Refresh the page.'},{status:409})
      if(referral.pending_with_client)return NextResponse.json({success:true,alreadyPending:true})
    }
    const [candidate]=await sql`
      SELECT u.id,u.name,u.email,u.role
      FROM users u
      WHERE u.id=${userId}::uuid AND u.role IN ('agent','bridger')
        AND COALESCE(u.is_active,true)=true
        AND (
          u.role='agent'
          OR EXISTS(SELECT 1 FROM bridger_agentic_purchases abp WHERE abp.user_id=u.id)
        )
        AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active=true AND l.employment_status='active')
      LIMIT 1
    `
    if(!candidate)return NextResponse.json({success:false,error:'This Agent or Bridger is not currently available for Legion recruitment.'},{status:404})
    // Serialize invitations for the same enterprise so a retry or a second
    // tab cannot create two offers or notify the worker twice.
    const db=await getPool().connect()
    let application
    try{
      await db.query('BEGIN')
      const gate=await db.query(
        `SELECT a.id FROM enterprise_applications a
         WHERE a.id=$1::uuid AND a.client_id=$2::uuid AND a.file_number=$3 AND a.status='approved'
           AND EXISTS(SELECT 1 FROM client_built_systems q
             WHERE q.client_id=a.client_id AND q.file_number=a.file_number
               AND q.system_type='legion_quarters' AND q.status='active')
         FOR UPDATE OF a`,
        [enterprise.id,clientId,enterprise.file_number],
      )
      if(!gate.rows.length){
        await db.query('ROLLBACK')
        return NextResponse.json({success:false,error:'This enterprise is no longer open for recruitment.'},{status:409})
      }
      const existing=await db.query(
        `SELECT id FROM legion_lifestyle_applications
         WHERE applicant_user_id=$1::uuid AND client_id=$2::uuid
           AND enterprise_application_id=$3::uuid AND status IN ('pending','offered') LIMIT 1`,
        [candidate.id,clientId,enterprise.id],
      )
      if(existing.rows[0]){
        await db.query('COMMIT')
        return NextResponse.json({success:true,applicationId:existing.rows[0].id,alreadyPending:true})
      }
      const inserted=await db.query(
        `INSERT INTO legion_lifestyle_applications
         (applicant_user_id,applicant_role,client_id,enterprise_application_id,file_number,direction,status,note,function_title,profit_participation)
         VALUES($1::uuid,$2,$3::uuid,$4::uuid,$5,'client_invite','pending',$6,$7,$8)
         RETURNING *`,
        [candidate.id,candidate.role,clientId,enterprise.id,enterprise.file_number,note,functionTitle,profitParticipation],
      )
      application=inserted.rows[0]
      await db.query('COMMIT')
    }catch(error){
      await db.query('ROLLBACK').catch(()=>{})
      console.error('[Legion invitation]',error)
      return NextResponse.json({success:false,error:'Unable to save the invitation. Please try again.'},{status:503})
    }finally{db.release()}
    await recordSystemEvent({eventType:'legion_invitation_created',actorId:clientId,actorRole:'client',subjectType:'user',subjectId:String(candidate.id),source:'enterprise-dream',payload:{enterpriseName:enterprise.enterprise_name,functionTitle,fromVerifiedReferral:action==='invite_referral'}})
      .catch(error=>console.error('[Legion invitation event]',error))
    if(action==='invite_referral'){
      await notifyUser(String(candidate.id),{
        type:'legion_invitation_created',title:'A Client invited you to become their Legion',
        content:'Review the Client’s written offer in Lifestyle. Your position will not change unless you choose to accept.',
        link:'/weave/lifestyles/legion',fromUserId:clientId,fromUserName:'Client',
      }).catch(error=>console.error('[Legion referral notification]',error))
    }
    return NextResponse.json({success:true,application},{status:201})
  }

  if(action==='accept_application'){
    const applicationId=String(body.applicationId||'')
    const functionTitle=String(body.functionTitle||'Enterprise Legion').trim().slice(0,255)||'Enterprise Legion'
    const profitParticipation=String(body.profitParticipation||'').trim().slice(0,4000)||null
    if(!profitParticipation||profitParticipation.length<5)return NextResponse.json({success:false,error:'Specify earnings, commission or profit participation terms before offering exclusive Legion employment.'},{status:400})
    const [application]=await sql`
      SELECT la.*,u.name,u.email,u.role,u.subscription_status,u.subscription_expiry,u.is_subscription_exempt
      FROM legion_lifestyle_applications la
      JOIN users u ON u.id=la.applicant_user_id
      WHERE la.id=${applicationId}::uuid
        AND la.client_id=${clientId}::uuid
        AND la.direction='candidate_application'
        AND la.status='pending'
      LIMIT 1
    `
    if(!application)return NextResponse.json({success:false,error:'Legion application not found.'},{status:404})
    const accessCurrent=String(application.role)==='agent'||Boolean(await getAgenticBridgerPurchase(String(application.applicant_user_id)))
    if(!accessCurrent)return NextResponse.json({success:false,error:'The Bridger applicant must own Agentic-Bridger to receive a Legion employment offer.'},{status:409})
    const currentCapacity=await capacityState(clientId)
    if(currentCapacity.count>=currentCapacity.capacity)return NextResponse.json({success:false,error:'Legion Quarter capacity is full.'},{status:409})
    // Applying expresses interest in the enterprise, not agreement to
    // employment terms later chosen by the Client. Send a final written offer;
    // exclusivity starts only after the candidate explicitly accepts it.
    const [offer]=await sql`
      UPDATE legion_lifestyle_applications
      SET status='offered',function_title=${functionTitle},
          profit_participation=${profitParticipation},updated_at=NOW()
      WHERE id=${application.id}::uuid
        AND client_id=${clientId}::uuid
        AND direction='candidate_application' AND status='pending'
      RETURNING *
    `
    if(!offer)return NextResponse.json({success:false,error:'Application changed before terms could be offered.'},{status:409})
    await recordSystemEvent({eventType:'legion_terms_offered',actorId:clientId,actorRole:'client',subjectType:'enterprise_application',subjectId:String(offer.id),source:'enterprise-dream',payload:{enterpriseName:enterprise.enterprise_name,functionTitle,profitParticipation}})
    await notifyUser(String(application.applicant_user_id),{
      type:'legion_terms_offered',title:'Client enterprise employment offer',
      content:`${enterprise.enterprise_name} offered you ${functionTitle} with agreed earnings terms. Review and accept the terms in Enterprise Legions; your original role remains active until you accept.`,
      link:'/weave/lifestyles/legion',fromUserId:clientId,fromUserName:'Client',
    })
    return NextResponse.json({success:true,application:offer,awaitingWorkerAcceptance:true},{status:201})
  }

  return NextResponse.json({success:false,error:'Unsupported recruitment action.'},{status:400})
}
