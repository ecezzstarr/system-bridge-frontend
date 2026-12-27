import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {validateHostedWebsite,validHostedWebsiteSlug} from '@/lib/file-folder-hosted-website'
import type {WebsiteSql} from '@/lib/file-folder-website-store'

export type MemberWebsite={id:string;name:string;slug:string}
export const WEBSITE_MEMBER_COOKIE='__Secure-weave_site_member'
const SESSION_SECONDS=12*60*60
const hash=(str:string)=>createHash('sha256').update(str).digest('hex')
const derive=(password:string,salt:Buffer)=>new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:32*1024*1024},(e,key)=>e?reject(e):resolve(key)))
const emailValue=(value:unknown)=>{
  if(typeof value!=='string'||value.length>254)return null
  const email=value.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:null
}
const passwordValue=(value:unknown)=>typeof value==='string'&&value.length>=12&&Buffer.byteLength(value,'utf8')<=72?value:null
export function validMemberToken(token:unknown):token is string{return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token)}

export async function readMemberWebsite(sql:WebsiteSql,slug:string):Promise<MemberWebsite|null>{
  if(!validHostedWebsiteSlug(slug))return null
  const [row]=await sql`SELECT w.id,w.published_content FROM client_hosted_websites w JOIN users u
    ON u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
    WHERE w.public_slug=${slug} AND w.published_content IS NOT NULL AND w.members_enabled=true LIMIT 1`
  const checked=validateHostedWebsite(row?.published_content)
  return checked.ok?{id:String(row.id),slug,name:checked.draft.name}:null
}

async function rateLimit(sql:WebsiteSql,site:MemberWebsite){
  // One durable row per tenant, so random email attempts cannot grow a table.
  // Rate limit applies before any costly password hashing.
  const rows=await sql`INSERT INTO client_website_auth_limits(website_id,window_start,attempts) VALUES(${site.id}::uuid,now(),1)
    ON CONFLICT(website_id) DO UPDATE SET
      attempts=CASE WHEN client_website_auth_limits.window_start<=now()-interval '10 minutes' THEN 1 ELSE client_website_auth_limits.attempts+1 END,
      window_start=CASE WHEN client_website_auth_limits.window_start<=now()-interval '10 minutes' THEN now() ELSE client_website_auth_limits.window_start END
    WHERE client_website_auth_limits.window_start<=now()-interval '10 minutes' OR client_website_auth_limits.attempts<30
    RETURNING attempts`
  return Boolean(rows.length)
}
async function createSession(sql:WebsiteSql,site:MemberWebsite,memberId:string){
  const token=randomBytes(32).toString('base64url')
  const rows=await sql`INSERT INTO client_website_member_sessions(website_id,member_id,token_hash,expires_at)
    SELECT ${site.id}::uuid,m.id,${hash(token)}, now()+interval '12 hours'
    FROM client_website_members m JOIN client_hosted_websites w ON w.id=m.website_id
    JOIN users u ON u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
    WHERE m.website_id=${site.id}::uuid AND m.id=${memberId}::uuid AND w.members_enabled=true AND w.published_content IS NOT NULL RETURNING id`
  return rows.length?token:null
}

export async function registerWebsiteMember(sql:WebsiteSql,site:MemberWebsite,input:{email:unknown;name:unknown;password:unknown;consent:unknown}){
  const email=emailValue(input.email),pass=passwordValue(input.password)
  const name=typeof input.name==='string'&&input.name.length<=100?input.name.trim():''
  if(!email||!pass||!name||input.consent!=='yes')return {error:'Provide a name and email, a password of at least 12 characters and consent to the site owner seeing your account details.'}
  if(!await rateLimit(sql,site))return {error:'Too many account attempts. Please wait before trying again.',limited:true}
  const salt=randomBytes(16)
  const digest='scrypt:'+salt.toString('hex')+':'+(await derive(pass,salt)).toString('hex')
  const [member]=await sql`INSERT INTO client_website_members(website_id,email,display_name,password_digest)
    SELECT w.id,${email},${name},${digest} FROM client_hosted_websites w
    JOIN users u ON u.id=w.client_id AND u.file_number=w.file_number AND u.role='client' AND u.is_active=true
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
    WHERE w.id=${site.id}::uuid AND w.members_enabled=true AND w.published_content IS NOT NULL
      AND (SELECT count(*) FROM client_website_members WHERE website_id=w.id)<250
    ON CONFLICT(website_id,email) DO NOTHING RETURNING id`
  if(!member)return {error:'Unable to create an account. If you already registered, sign in.'}
  const token=await createSession(sql,site,String(member.id))
  return token?{token}:{error:'Account created, but sign-in is unavailable. Try signing in later.'}
}

export async function loginWebsiteMember(sql:WebsiteSql,site:MemberWebsite,input:{email:unknown;password:unknown}){
  const email=emailValue(input.email),password=passwordValue(input.password)
  if(!email||!password)return {error:'Email or password was not accepted.'}
  if(!await rateLimit(sql,site))return {error:'Too many account attempts. Please wait before trying again.',limited:true}
  const [member]=await sql`SELECT id,password_digest FROM client_website_members
    WHERE website_id=${site.id}::uuid AND email=${email} LIMIT 1`
  const stored=typeof member?.password_digest==='string'?/^scrypt:([0-9a-f]{32}):([0-9a-f]{128})$/.exec(member.password_digest):null
  // Do the same costly operation for a non-existent account.
  const salt=stored?Buffer.from(stored[1],'hex'):Buffer.alloc(16)
  const target=stored?Buffer.from(stored[2],'hex'):Buffer.alloc(64)
  if(!timingSafeEqual(await derive(password,salt),target)||!stored||!member)return {error:'Email or password was not accepted.'}
  const token=await createSession(sql,site,String(member.id))
  return token?{token}:{error:'Sign-in unavailable. Try again later.'}
}
export async function readWebsiteMember(sql:WebsiteSql,site:MemberWebsite,token:string|null){
  if(!validMemberToken(token))return null
  const [member]=await sql`SELECT m.display_name FROM client_website_member_sessions s
    JOIN client_website_members m ON m.id=s.member_id AND m.website_id=s.website_id
    WHERE s.website_id=${site.id}::uuid AND s.token_hash=${hash(token)} AND s.revoked_at IS NULL AND s.expires_at>now() LIMIT 1`
  return member?{name:String(member.display_name)}:null
}
export async function logoutWebsiteMember(sql:WebsiteSql,site:MemberWebsite,token:string|null){
  if(!validMemberToken(token))return
  await sql`UPDATE client_website_member_sessions SET revoked_at=now() WHERE website_id=${site.id}::uuid AND token_hash=${hash(token)} AND revoked_at IS NULL`
}
export function websiteCookie(site:MemberWebsite,token?:string){
  return WEBSITE_MEMBER_COOKIE+'='+(token||'')+'; Path=/web/'+site.slug+'/members; Max-Age='+(token?SESSION_SECONDS:0)+'; Secure; HttpOnly; SameSite=Lax'
}
