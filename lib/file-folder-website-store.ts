import { randomBytes } from 'node:crypto'
import { resolveVerifiedClientFileFolderTier } from '@/lib/client-file-folder-tier'
import { hostedWebsiteSlugBase, validateHostedWebsite, validHostedWebsiteSlug, type HostedWebsiteDraft } from '@/lib/file-folder-hosted-website'

export type WebsiteSql = (strings:TemplateStringsArray,...values:any[])=>Promise<any[]>
export type WebsiteOwner={clientId:string;fileNumber:string}
const publicRow=(row:any)=>row?{
  slug:String(row.public_slug),draft:row.draft_content as HostedWebsiteDraft,
  published:Boolean(row.published_content),publishedAt:row.published_at||null,
  revision:Number(row.revision),membersEnabled:row.members_enabled===true,unpublishedChanges:row.unpublished_changes===true,
}:null

/** Active Client ownership is checked using existing account and File Folder records.
 * No runtime migrations and no entitlement inferred from supplied identifiers. */
export async function resolveWebsiteOwner(sql:WebsiteSql,clientId:string):Promise<WebsiteOwner|null>{
  const [row]=await sql`SELECT u.id,u.file_number FROM users u
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
    WHERE u.id=${clientId}::uuid AND u.role='client' AND u.is_active=true AND f.status='active' LIMIT 1`
  if(!row?.file_number)return null
  const [table]=await sql`SELECT to_regclass('pro_file_folder_activations') AS name`
  if(table?.name){
    const [activation]=await sql`SELECT status FROM pro_file_folder_activations WHERE file_number=${row.file_number} LIMIT 1`
    if(activation && activation.status!=='active'){
      // A pending Pro enrollment locks only Pro. A separately verified
      // Premium or Plus owner must retain their existing Website Studio.
      // Use the canonical entitlement rules in strictly read-only mode.
      const tier=await resolveVerifiedClientFileFolderTier(sql,{
        clientId:String(row.id),fileNumber:String(row.file_number),
        proActivation:{status:String(activation.status)},readOnly:true,
      })
      if(tier!=='premium'&&tier!=='plus')return null
    }
  }
  return {clientId:String(row.id),fileNumber:String(row.file_number)}
}

export async function getWebsiteDraft(sql:WebsiteSql,owner:WebsiteOwner){
  const [row]=await sql`SELECT public_slug,draft_content,published_content,published_at,revision,members_enabled,
    published_content IS DISTINCT FROM draft_content AS unpublished_changes
    FROM client_hosted_websites WHERE client_id=${owner.clientId}::uuid AND file_number=${owner.fileNumber} LIMIT 1`
  return publicRow(row)
}

/** Owner-only runtime instrument: no drafts, member identities, or credentials. */
export async function getWebsiteOperatingStatus(sql:WebsiteSql,owner:WebsiteOwner){
  const [row]=await sql`SELECT public_slug,published_content IS NOT NULL AS published,
    published_at,members_enabled,published_content IS DISTINCT FROM draft_content AS unpublished_changes,
    (SELECT COUNT(*)::int FROM client_website_members m WHERE m.website_id=w.id) AS member_count
    FROM client_hosted_websites w WHERE client_id=${owner.clientId}::uuid AND file_number=${owner.fileNumber} LIMIT 1`
  if(!row)return {state:'not_started' as const,publicPath:null,membersOpen:false,memberCount:0,unpublishedChanges:false}
  const published=row.published===true&&validHostedWebsiteSlug(row.public_slug)
  return {state:published?'published' as const:'private_draft' as const,
    publicPath:published?'/web/'+row.public_slug:null,membersOpen:published&&row.members_enabled===true,
    memberCount:Number(row.member_count)||0,unpublishedChanges:row.unpublished_changes===true}
}

/** A Client may deliberately use a saved project as a private website brief.
 * The project is scoped to the authenticated File Folder; not a deployment binding. */
export async function getWebsiteProjectBrief(sql:WebsiteSql,owner:WebsiteOwner,id:string){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null
  const [row]=await sql`SELECT title,purpose FROM client_file_folder_platform_projects
    WHERE id=${id}::uuid AND client_id=${owner.clientId}::uuid AND file_number=${owner.fileNumber} LIMIT 1`
  return row?{title:String(row.title).slice(0,100),purpose:String(row.purpose||'').slice(0,1800)}:null
}

export async function saveWebsiteDraft(sql:WebsiteSql,owner:WebsiteOwner,draft:HostedWebsiteDraft,revision:number){
  const checked=validateHostedWebsite(draft)
  if(!checked.ok)throw new Error(checked.error)
  const json=JSON.stringify(checked.draft)
  if(revision===0){
    const slug=hostedWebsiteSlugBase(checked.draft.name)+'-'+randomBytes(6).toString('hex')
    const [row]=await sql`INSERT INTO client_hosted_websites(client_id,file_number,public_slug,draft_content)
      SELECT u.id,u.file_number,${slug},${json}::jsonb FROM users u JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
      WHERE u.id=${owner.clientId}::uuid AND u.file_number=${owner.fileNumber} AND u.role='client' AND u.is_active=true AND f.status='active'
      ON CONFLICT (client_id,file_number) DO NOTHING
      RETURNING public_slug,draft_content,published_content,published_at,revision,members_enabled,true AS unpublished_changes`
    return publicRow(row)
  }
  const [row]=await sql`UPDATE client_hosted_websites w SET draft_content=${json}::jsonb,revision=revision+1,updated_at=now()
    WHERE w.client_id=${owner.clientId}::uuid AND w.file_number=${owner.fileNumber} AND w.revision=${revision}
      AND EXISTS(SELECT 1 FROM users u JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
      WHERE u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true AND f.status='active')
    RETURNING public_slug,draft_content,published_content,published_at,revision,members_enabled,published_content IS DISTINCT FROM draft_content AS unpublished_changes`
  return publicRow(row)
}

export async function changeWebsitePublication(sql:WebsiteSql,owner:WebsiteOwner,revision:number,publish:boolean){
  const [row]=await sql`UPDATE client_hosted_websites w SET
    published_content=CASE WHEN ${publish} THEN draft_content ELSE NULL END,
    published_at=CASE WHEN ${publish} THEN now() ELSE NULL END,
    revision=revision+1,updated_at=now()
    WHERE w.client_id=${owner.clientId}::uuid AND w.file_number=${owner.fileNumber} AND w.revision=${revision}
      AND EXISTS(SELECT 1 FROM users u JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
      WHERE u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true AND f.status='active')
    RETURNING public_slug,draft_content,published_content,published_at,revision,members_enabled,published_content IS DISTINCT FROM draft_content AS unpublished_changes`
  return publicRow(row)
}

/** This public boundary deliberately reads ONLY the published content snapshot.
 * Client IDs, unpublished drafts, account details and private systems never leave the query. */
export async function readPublishedWebsite(sql:WebsiteSql,slug:string):Promise<{draft:HostedWebsiteDraft;membersEnabled:boolean}|null>{
  if(!validHostedWebsiteSlug(slug))return null
  const [row]=await sql`SELECT w.published_content,w.members_enabled FROM client_hosted_websites w
    JOIN users u ON u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
    WHERE w.public_slug=${slug} AND w.published_content IS NOT NULL LIMIT 1`
  const checked=validateHostedWebsite(row?.published_content)
  return checked.ok?{draft:checked.draft,membersEnabled:row.members_enabled===true}:null
}

export async function changeWebsiteMembers(sql:WebsiteSql,owner:WebsiteOwner,revision:number,enabled:boolean){
  const [row]=await sql`UPDATE client_hosted_websites w SET members_enabled=${enabled},revision=revision+1,updated_at=now()
    WHERE w.client_id=${owner.clientId}::uuid AND w.file_number=${owner.fileNumber} AND w.revision=${revision}
      AND EXISTS(SELECT 1 FROM users u JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
      WHERE u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true AND f.status='active')
    RETURNING public_slug,draft_content,published_content,published_at,revision,members_enabled,published_content IS DISTINCT FROM draft_content AS unpublished_changes`
  return publicRow(row)
}
export async function websiteMemberDirectory(sql:WebsiteSql,owner:WebsiteOwner){
  return sql`SELECT m.display_name,m.email,m.created_at FROM client_website_members m
    JOIN client_hosted_websites w ON w.id=m.website_id
    WHERE w.client_id=${owner.clientId}::uuid AND w.file_number=${owner.fileNumber}
    ORDER BY m.created_at DESC LIMIT 100`
}

/** Public catalogue: only published snapshots from active Client folders.
 * Never select draft content, owner identity, member records or credentials. */
export async function listPublishedWebsiteDirectory(sql:WebsiteSql){
  const rows=await sql`SELECT w.public_slug,w.published_content - 'heroImage' - 'heroImageAlt' AS published_content,w.members_enabled,
      COALESCE(left(w.published_content->>'heroImage',23)='data:image/webp;base64,',false) AS has_hero_image
    FROM client_hosted_websites w
    JOIN users u ON u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
    WHERE w.published_content IS NOT NULL ORDER BY w.published_at DESC LIMIT 120`
  return rows.flatMap(row=>{
    const checked=validateHostedWebsite(row.published_content)
    if(!validHostedWebsiteSlug(row.public_slug)||!checked.ok)return []
    return [{slug:String(row.public_slug),name:checked.draft.name,headline:checked.draft.headline,theme:checked.draft.theme,membersEnabled:row.members_enabled===true,hasHeroImage:row.has_hero_image===true}]
  })
}
