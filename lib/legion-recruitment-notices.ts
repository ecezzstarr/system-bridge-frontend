import {getPool} from '@/lib/db'

type Recruitment={
  direction:'candidate_application'|'client_invite'
  clientId:string
  enterpriseId:string
  applicantId:string
  applicantRole:string
  note:string|null
  functionTitle?:string
  profitParticipation?:string
}

// Call only after the owning route has authenticated and checked Lifestyle,
// Client standing, capacity, and any required written employment terms.
export async function recordLegionRecruitment(input:Recruitment){
  const db=await getPool().connect().catch(()=>null)
  if(!db)return {kind:'failed' as const}
  const invite=input.direction==='client_invite'
  try{
    await db.query('BEGIN')
    // Share the lock across the two authenticated directions. A pending
    // or offered relationship stays open and retries cannot create another notice.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['legion-recruitment:'+input.applicantId+':'+input.clientId])
    const enterprise=await db.query(`SELECT a.file_number FROM enterprise_applications a JOIN users u ON u.id=a.client_id
      WHERE a.id=$1::uuid AND a.client_id=$2::uuid AND a.status='approved' AND u.role='client' AND u.is_active
      AND EXISTS(SELECT 1 FROM client_built_systems q WHERE q.client_id=a.client_id AND q.file_number=a.file_number
        AND q.system_type='legion_quarters' AND q.status='active') FOR SHARE OF a,u`,[input.enterpriseId,input.clientId])
    const candidate=await db.query(`SELECT u.id FROM users u WHERE u.id=$1::uuid AND u.role=$2 AND u.role IN ('agent','bridger')
      AND u.is_active AND EXISTS(SELECT 1 FROM bridger_agentic_purchases p WHERE p.user_id=u.id)
      AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')
      FOR SHARE OF u`,[input.applicantId,input.applicantRole])
    if(!enterprise.rows[0]||!candidate.rows[0]){
      await db.query('ROLLBACK')
      return {kind:'unavailable' as const}
    }
    const found=await db.query(`SELECT id FROM legion_lifestyle_applications
      WHERE applicant_user_id=$1::uuid AND client_id=$2::uuid AND
        ($4::boolean OR enterprise_application_id=$3::uuid) AND status IN ('pending','offered') LIMIT 1`,
      [input.applicantId,input.clientId,input.enterpriseId,invite])
    if(found.rows[0]){
      await db.query('COMMIT')
      return {kind:'pending' as const,applicationId:found.rows[0].id}
    }
    const result=await db.query(`INSERT INTO legion_lifestyle_applications
      (applicant_user_id,applicant_role,client_id,enterprise_application_id,file_number,direction,status,note,function_title,profit_participation)
      VALUES($1::uuid,$2,$3::uuid,$4::uuid,$5,$6,'pending',$7,$8,$9) RETURNING *`,
      [input.applicantId,input.applicantRole,input.clientId,input.enterpriseId,enterprise.rows[0].file_number,input.direction,
       input.note,input.functionTitle??null,input.profitParticipation??null])
    await db.query(`INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
      VALUES($1::uuid,$2,$3,$4,'WEAVE',$5)`,invite?[
      input.applicantId,'legion_invitation_created','Legion invitation awaiting review',
      'A Client sent an invitation to their Legion Quarter. Your current role remains unchanged until you choose to accept written terms.',
      '/weave/lifestyles/legion',
    ]:[
      input.clientId,'legion_application_submitted','Legion application awaiting review',
      'A worker applied to your Legion Quarter. Review the application in your enterprise. No employment has started.',
      '/client/enterprise/legions',
    ])
    await db.query('COMMIT')
    return {kind:'recorded' as const,application:result.rows[0]}
  }catch(error){
    await db.query('ROLLBACK').catch(()=>{})
    console.error('[Legion recruitment] transaction failed',{code:(error as {code?:string})?.code||'unavailable'})
    return {kind:'failed' as const}
  }finally{db.release()}
}
