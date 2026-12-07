import type {NextRequest} from 'next/server'
import {getFileFolderDb} from '@/lib/client-file-folder'
import {resolveClientToken} from '@/lib/client-vault'
import {getProActivationState} from '@/lib/pro-file-folder-activation'
import {resolveVerifiedClientFileFolderTier} from '@/lib/client-file-folder-tier'

type Intent={kind:'list'|'resume'}|{kind:'select';target:string}|{kind:'note';note:string}
type Build={id:string;title:string;status:string;completes_at?:string|Date|null}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const focusPrefix='client-build:'
const confirmedId=(focus:string|null)=>focus?.startsWith(focusPrefix)&&uuid.test(focus.slice(focusPrefix.length))?focus.slice(focusPrefix.length):null

export function echoClientIntent(message:string):Intent|null {
  const input=message.trim()
  if(/^(?:(?:show|list|review)(?: me)?\s+)?(?:my\s+)?(?:file folder |client )?builds\s*[?.!]?$/i.test(input))return {kind:'list'}
  if(/^(?:resume|continue|check)(?:\s+(?:my|the|this|selected|file folder)){0,3}\s+(?:build|work)\s*[?.!]?$/i.test(input))return {kind:'resume'}
  const select=input.match(/^(?:inspect|select|open|review|show(?: me)?)\s+(?:(?:my|the)\s+)?(?:file folder\s+)?build\s+(.+)$/i)
  if(select){
    const target=select[1].trim().replace(/^["“](.+)["”]$/,'$1')
    if(target.length>0&&target.length<=220)return {kind:'select',target}
  }
  const note=input.match(/^(?:save|record|set)\s+(?:(?:my|the)\s+)?build\s+next\s+step\s*:\s*([\s\S]+)$/i)
  if(note&&note[1].trim().length>0&&note[1].trim().length<=500)return {kind:'note',note:note[1].trim()}
  return null
}

const summary=(build:Build)=>{
  const ends=String(build.completes_at||'').trim()
  const date=ends?new Date(ends):null
  const scheduled=build.status==='building'&&date&&Number.isFinite(date.valueOf())?' Scheduled build time: '+date.toISOString().slice(0,16).replace('T',' ')+' UTC.':''
  return `${build.title} — recorded status: ${build.status}.${scheduled}`
}

let notesReady:Promise<unknown>|undefined
async function ensureNotes(sql:ReturnType<typeof getFileFolderDb>){
  if(!notesReady)notesReady=Promise.all([sql`
    CREATE TABLE IF NOT EXISTS echo_client_build_steps(
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      client_id uuid NOT NULL,
      file_number varchar(120) NOT NULL,
      build_id uuid NOT NULL,
      request_id varchar(120) NOT NULL,
      next_step text NOT NULL CHECK(char_length(next_step) BETWEEN 1 AND 500),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(client_id,request_id)
    )
  `,sql`
    CREATE TABLE IF NOT EXISTS echo_client_build_focus(
      client_id uuid PRIMARY KEY,
      file_number varchar(120) NOT NULL,
      build_id uuid NOT NULL
    )
  `]).catch(error=>{notesReady=undefined;throw error})
  await notesReady
}

// Root calls this only after authenticating the account owner; no build
// data is returned to other roles or for replaced/closed folders.
export async function echoClientSnapshot(userId:string,request?:NextRequest){
  if(!uuid.test(userId))return null
  try{
    const sql=getFileFolderDb()
    if(request){
      const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null
      if(await resolveClientToken(token,sql)!==userId)return null
    }
    const [row]=await sql`
      SELECT x.build_id,x.file_number FROM echo_client_build_focus x
      JOIN users u ON u.id=x.client_id AND u.file_number=x.file_number AND u.role='client' AND u.is_active=true
      JOIN client_file_folders f ON f.client_id=x.client_id AND f.file_number=x.file_number AND f.status='active'
      JOIN client_file_folder_builds b ON b.client_id=x.client_id AND b.file_number=x.file_number AND b.id=x.build_id
      WHERE x.client_id=${userId}::uuid LIMIT 1
    `
    if(!row?.build_id)return {focus:null}
    const activation=await getProActivationState(userId,String(row.file_number))
    if(activation&&activation.status!=='active'){
      const tier=await resolveVerifiedClientFileFolderTier(sql,{clientId:userId,fileNumber:String(row.file_number),proActivation:activation})
      if(tier!=='premium'&&tier!=='plus')return {focus:null}
    }
    return {focus:focusPrefix+String(row.build_id)}
  }catch{return {focus:null}}
}

export async function runEchoClient(request:NextRequest,userId:string,intent:NonNullable<ReturnType<typeof echoClientIntent>>,options:{requestId:string;focus:string|null}){
  const respond=(text:string,focus?:string|null)=>({text,performed:false,...(focus===undefined?{}:{focus})})
  try{
    const sql=getFileFolderDb()
    const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null
    if(!uuid.test(userId)||await resolveClientToken(token,sql)!==userId)return respond('Sign in as the File Folder owner before using this workspace.')
    const [folder]=await sql`
      SELECT f.file_number
      FROM users u
      JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
      WHERE u.id=${userId}::uuid AND u.role='client' AND u.is_active=true AND f.status='active'
      LIMIT 1
    `
    if(!folder?.file_number)return respond('An active File Folder owned by this Client account is required.',null)
    const fileNumber=String(folder.file_number)
    const activation=await getProActivationState(userId,fileNumber)
    if(activation&&activation.status!=='active'){
      const tier=await resolveVerifiedClientFileFolderTier(sql,{clientId:userId,fileNumber,proActivation:activation})
      if(tier!=='premium'&&tier!=='plus')return respond('Finish Pro activation in your private File Folder before working with builds here.',null)
    }

    if(intent.kind==='list'){
      const rows=await sql`
        SELECT id,title,status,completes_at FROM client_file_folder_builds
        WHERE client_id=${userId}::uuid AND file_number=${fileNumber}
        ORDER BY created_at DESC,id DESC LIMIT 5
      ` as Build[]
      if(!rows.length)return respond('No builds are recorded in your active File Folder yet.')
      return respond('Recent File Folder builds:\n'+rows.map(build=>'- '+summary(build)+' Building ID: '+build.id).join('\n')+'\nSay “inspect build” followed by its exact name or ID.')
    }

    // Writes must use the exact selected build provided by the conversation.
    // A saved selection is enough to resume a read, not to authorize a write.
    const target=intent.kind==='select'?intent.target
      :intent.kind==='note'?confirmedId(options.focus)
      :confirmedId((await echoClientSnapshot(userId))?.focus||null)
    if(!target)return respond('Select one of your recorded builds first. Say “show my builds”.')
    const byId=uuid.test(target)
    const matches=await sql`
      SELECT id,title,status,completes_at FROM client_file_folder_builds
      WHERE client_id=${userId}::uuid AND file_number=${fileNumber}
        AND (CASE WHEN ${byId} THEN id::text=lower(${target}) ELSE lower(title)=lower(${target}) END)
      ORDER BY created_at DESC,id DESC LIMIT 2
    ` as Build[]
    if(!matches.length)return respond('No matching build is available in your active File Folder.',intent.kind==='select'?undefined:null)
    if(matches.length>1)return respond('More than one build has that name. Say “inspect build” followed by the building ID: '+matches.map(build=>build.id).join(', ')+'.')
    const build=matches[0]
    const focus=focusPrefix+build.id
    await ensureNotes(sql)
    if(intent.kind==='select'){
      await sql`
        INSERT INTO echo_client_build_focus(client_id,file_number,build_id)
        SELECT b.client_id,b.file_number,b.id FROM client_file_folder_builds b
        JOIN users u ON u.id=b.client_id AND u.file_number=b.file_number AND u.role='client' AND u.is_active=true
        JOIN client_file_folders f ON f.client_id=b.client_id AND f.file_number=b.file_number AND f.status='active'
        WHERE b.client_id=${userId}::uuid AND b.file_number=${fileNumber} AND b.id=${build.id}::uuid
        ON CONFLICT(client_id) DO UPDATE SET file_number=EXCLUDED.file_number,build_id=EXCLUDED.build_id
        WHERE (echo_client_build_focus.file_number,echo_client_build_focus.build_id)
          IS DISTINCT FROM (EXCLUDED.file_number,EXCLUDED.build_id)
      `
    }
    if(intent.kind!=='note'){
      const [note]=await sql`
        SELECT next_step FROM echo_client_build_steps
        WHERE client_id=${userId}::uuid AND file_number=${fileNumber} AND build_id=${build.id}::uuid
        ORDER BY id DESC LIMIT 1
      `
      return respond(summary(build)+(note?'\nPrivate next step: '+note.next_step:'\nNo private next step is saved. Say “save build next step: …”.'),focus)
    }

    if(!/^[A-Za-z0-9_.:-]{8,120}$/.test(options.requestId))return respond('No note saved. Start a fresh request from the Echo conversation.',focus)
    // Lock the persisted selection and require an exact match before writing.
    // If another tab selected a different build, either that change precedes
    // this operation and blocks it, or the note commits before the selection.
    const [saved]=await sql`
      WITH selected AS MATERIALIZED (
        SELECT client_id,file_number,build_id FROM echo_client_build_focus
        WHERE client_id=${userId}::uuid AND file_number=${fileNumber} AND build_id=${build.id}::uuid
        FOR UPDATE
      )
      INSERT INTO echo_client_build_steps(client_id,file_number,build_id,request_id,next_step)
      SELECT b.client_id,b.file_number,b.id,${options.requestId},${intent.note}
      FROM selected x
      JOIN client_file_folder_builds b ON b.client_id=x.client_id AND b.file_number=x.file_number AND b.id=x.build_id
      JOIN client_file_folders f ON f.client_id=b.client_id AND f.file_number=b.file_number AND f.status='active'
      JOIN users u ON u.id=b.client_id AND u.file_number=b.file_number AND u.role='client' AND u.is_active=true
      WHERE (SELECT n.next_step FROM echo_client_build_steps n
          WHERE n.client_id=b.client_id AND n.file_number=b.file_number AND n.build_id=b.id
          ORDER BY n.id DESC LIMIT 1) IS DISTINCT FROM ${intent.note}
      ON CONFLICT(client_id,request_id) DO NOTHING
      RETURNING id
    `
    if(saved)return {text:'Saved a private next step for '+build.title+': '+intent.note+'\nThe build status was not changed.',performed:true,focus}
    const current=(await echoClientSnapshot(userId))?.focus||null
    if(current!==focus)return respond('No note was saved because the selected build changed. Reopen the build before saving its next step.')
    const [prior]=await sql`
      SELECT next_step FROM echo_client_build_steps
      WHERE client_id=${userId}::uuid AND file_number=${fileNumber} AND build_id=${build.id}::uuid ORDER BY id DESC LIMIT 1
    `
    if(prior?.next_step===intent.note)return respond('This private next step is already saved for '+build.title+'. The build status was not changed.',focus)
    return respond('No new note was saved. Reopen the build to check its latest private next step.',focus)
  }catch(error){
    if((error as {code?:string})?.code==='42P01')return respond('No File Folder build records are available yet. Open your File Folder to check its current setup.')
    return respond('The File Folder record is temporarily unavailable. No completion, publication or payment was confirmed.')
  }
}
