type ReferralCandidate = { id: string; name: string; pending_with_client: boolean }

/** The latest confirmed purchase for this Client's exact enterprise File Number. */
export async function getLegionReferralCandidate(
  sql: any, clientId: string, fileNumber: string, enterpriseApplicationId: string,
): Promise<ReferralCandidate | null> {
  const [schema] = await sql`SELECT to_regclass('public.file_folder_purchases')::text AS purchases`
  if (!schema?.purchases) return null // Legacy File Folders may predate purchase attribution.
  const [candidate] = await sql`
    WITH verified_purchase AS (
      SELECT to_jsonb(p)->>'bridger_id' AS bridger_id
      FROM file_folder_purchases p
      WHERE p.client_id=${clientId}::uuid AND p.file_number=${fileNumber}
        AND p.status='confirmed' AND p.confirmed_at IS NOT NULL
      ORDER BY p.confirmed_at DESC, p.created_at DESC, p.id DESC
      LIMIT 1
    )
    SELECT u.id,COALESCE(NULLIF(TRIM(u.name),''),NULLIF(TRIM(u.username),''),'Your Bridger') AS name,
      EXISTS (
        SELECT 1 FROM legion_lifestyle_applications la
        WHERE la.applicant_user_id=u.id AND la.client_id=${clientId}::uuid
          AND la.enterprise_application_id=${enterpriseApplicationId}::uuid
          AND la.status IN ('pending','offered')
      ) AS pending_with_client
    FROM verified_purchase p
    JOIN users u ON u.id=p.bridger_id::uuid
    WHERE u.role='bridger' AND COALESCE(u.is_active,true)=true
      AND EXISTS(SELECT 1 FROM bridger_agentic_purchases abp WHERE abp.user_id=u.id)
      AND NOT EXISTS (
        SELECT 1 FROM enterprise_legions l
        WHERE l.source_user_id=u.id AND l.active=true AND l.employment_status='active'
      )
  `
  return candidate ? { id: String(candidate.id), name: candidate.name, pending_with_client: candidate.pending_with_client } : null
}
