import {createHash} from 'node:crypto'
import type {NextRequest} from 'next/server'
import type {PoolClient} from 'pg'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {resolveClientToken} from '@/lib/client-vault'
import {CJ_DORADO_FILE_NUMBER} from '@/lib/client-file-folder'
import {resolveVerifiedClientFileFolderTier} from '@/lib/client-file-folder-tier'

type Query=Pick<PoolClient,'query'>
type Draft={
  offerType:'product'|'service'|'digital'
  name:string
  price:string
  currency:'NGN'|'USD'|'USDT'
  description:string
}
type Intent={kind:'draft';draft:Draft|null}
export type EchoClientOperationProposal=Draft&{storeId:string;fileNumber:string;doorId:string;workshopId:string}
type Scope={store_id:string;file_number:string;door_id:string;workshop_id:string}
type Outcome={text:string;performed:boolean;sourceId?:string;nextStep?:string}
type Review={text:string;proposal:EchoClientOperationProposal|null}

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const usable=(text:unknown,max:number)=>typeof text==='string'&&text.length>0&&text.length<=max&&!/[\x00-\x1f\x7f]/.test(text)
const refused=(text:string):Outcome=>({text,performed:false})
const unavailable=(text:string):Review=>({text,proposal:null})
const instructions='Use: Save Customer Door draft: product | Orange soap | 4500 NGN | Hand-cut orange soap'
function validDraft(draft:Draft){
  return ['product','service','digital'].includes(draft.offerType)&&usable(draft.name,255)&&usable(draft.description,4000)&&
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(draft.price)&&['NGN','USD','USDT'].includes(draft.currency)
}

export function echoClientOperationIntent(message:string):Intent|null{
  const match=/^(?:save (?:a )?customer door (?:offer )?draft|draft (?:a )?customer door offer)(?:\s*:\s*([\s\S]+))?$/i.exec(message.trim())
  if(!match)return null
  const parts=String(match[1]||'').split('|').map(part=>part.trim())
  if(parts.length!==4)return {kind:'draft',draft:null}
  const [type,name,pricePart,description]=parts
  const priceMatch=/^(\d+(?:\.\d+)?)\s+(NGN|USD|USDT)$/i.exec(pricePart)
  if(!priceMatch)return {kind:'draft',draft:null}
  const draft:Draft={offerType:type.toLowerCase() as Draft['offerType'],name,price:priceMatch[1],currency:priceMatch[2].toUpperCase() as Draft['currency'],description}
  return {kind:'draft',draft:validDraft(draft)?draft:null}
}

let draftColumnReady:Promise<unknown>|undefined
export async function prepareEchoClientOperation(connection?:Query){
  const db=connection||getPool()
  const {rows:[row]}=await db.query("SELECT to_regclass('client_store_items') AS name")
  if(!row?.name)return
  if(!draftColumnReady)draftColumnReady=db.query(
    'ALTER TABLE client_store_items ADD COLUMN IF NOT EXISTS echo_private_draft boolean NOT NULL DEFAULT false'
  ).catch(error=>{draftColumnReady=undefined;throw error})
  await draftColumnReady
}

function tag(db:Query,readOnly=false){
  return async (parts:TemplateStringsArray,...params:unknown[])=>{
    const statement=parts.map((part,index)=>index?'$'+index+part:part).join('')
    // The shared tier resolver updates old schema compatibility columns.
    // Those are allowed during review, but never inside the debit transaction.
    if(readOnly&&/^\s*ALTER TABLE file_folder_purchases ADD COLUMN IF NOT EXISTS /i.test(statement))return []
    return (await db.query(statement,params)).rows
  }
}

async function scope(db:Query,userId:string,lock:boolean){
  const result=await db.query<Scope>(`
    SELECT s.id AS store_id,u.file_number,d.id AS door_id,w.id AS workshop_id
    FROM users u
    JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number AND f.status='active'
      AND f.workshop_type<>'pending_personalization'
    JOIN client_system_workshops w ON w.client_id=u.id AND w.file_number=u.file_number
    JOIN client_business_stores s ON s.client_id=u.id AND s.file_number=u.file_number
    JOIN client_built_systems d ON d.client_id=u.id AND d.file_number=u.file_number
      AND d.system_type='customer_door' AND d.status='active'
    WHERE u.id=$1::uuid AND u.role='client' AND u.is_active=true
    ORDER BY d.id,w.id LIMIT 1${lock?' FOR UPDATE OF u,f,w,s,d':''}
  `,[userId])
  const owner=result.rows[0]
  if(!owner)return null
  const {rows:[catalog]}=await db.query("SELECT to_regclass('public.pro_file_folder_activations') AS name")
  const activation=catalog?.name?(await db.query(`
    SELECT status FROM pro_file_folder_activations WHERE client_id=$1::uuid AND file_number=$2 LIMIT 1${lock?' FOR SHARE':''}
  `,[userId,owner.file_number])).rows[0]:null
  if(activation?.status==='active')return owner
  if(!activation&&owner.file_number!==CJ_DORADO_FILE_NUMBER)return owner
  const tier=await resolveVerifiedClientFileFolderTier(tag(db,lock),{
    clientId:userId,fileNumber:owner.file_number,proActivation:activation||{status:'awaiting_preparation'},
  })
  return tier==='premium'||tier==='plus'?owner:null
}

async function validClient(request:NextRequest,userId:string,db:Query){
  if(!uuid.test(userId)||request.signal.aborted)return false
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null
  return await resolveClientToken(token,tag(db))===userId
}

export async function reviewEchoClientOperation(request:NextRequest,userId:string,intent:Intent):Promise<Review>{
  if(!intent.draft||!validDraft(intent.draft))return unavailable(instructions+'. Currency may be NGN, USD or USDT. Nothing was saved.')
  const user=await getAuthUser(request)
  if(user?.role!=='client'||user.id!==userId)return unavailable('Sign in as the Client who owns this active File Folder.')
  const db=await getPool().connect()
  try{
    if(!await validClient(request,userId,db))return unavailable('Sign in as the Client who owns this active File Folder.')
    const owner=await scope(db,userId,false)
    if(!owner)return unavailable('An active, verified File Folder, working Client workshop, Business Store and active Customer Door are required. No offer was saved.')
    await prepareEchoClientOperation(db)
    const proposal={...intent.draft,storeId:owner.store_id,fileNumber:owner.file_number,doorId:owner.door_id,workshopId:owner.workshop_id}
    return {proposal,text:'Review this private Customer Door offer draft:\n'+proposal.name+' · '+proposal.offerType+' · '+proposal.price+' '+proposal.currency+'\n'+proposal.description+'\nConfirming saves it disabled. It will not appear to customers, publish an offer, or charge them.'}
  } finally{db.release()}
}

function sourceId(userId:string,requestId:string){
  // A retried confirmed command resolves to the same real item identity.
  const value=createHash('sha256').update('echo-customer-door-draft/v1/'+userId+'/'+requestId).digest('hex').slice(0,32)
  return value.slice(0,8)+'-'+value.slice(8,12)+'-4'+value.slice(13,16)+'-8'+value.slice(17,20)+'-'+value.slice(20)
}

export async function writeEchoClientDraft(db:Query,userId:string,proposal:EchoClientOperationProposal,requestId:string):Promise<Outcome>{
  const owner=await scope(db,userId,true)
  if(!owner||owner.store_id!==proposal.storeId||owner.file_number!==proposal.fileNumber||owner.door_id!==proposal.doorId||owner.workshop_id!==proposal.workshopId){
    return refused('The reviewed Client workshop or Customer Door changed or is no longer available. No offer was saved. Start a fresh review.')
  }
  // Never call the publication endpoint. Its enabled=true insert and store
  // changes are intentionally not part of this offline, non-public edit.
  const id=sourceId(userId,requestId)
  const {rows:[item]}=await db.query<{id:string;enabled:boolean}>(`
    INSERT INTO client_store_items(id,store_id,name,description,price,currency,offer_type,enabled,echo_private_draft)
    SELECT $1::uuid,$2::uuid,$3,$4,$5::numeric,$6,$7,false,true
    WHERE NOT EXISTS (
      SELECT 1 FROM client_store_items WHERE store_id=$2::uuid AND enabled=false AND echo_private_draft=true
        AND name=$3 AND description=$4 AND price=$5::numeric AND currency=$6 AND offer_type=$7
    )
    ON CONFLICT(id) DO NOTHING RETURNING id,enabled
  `,[id,proposal.storeId,proposal.name,proposal.description,proposal.price,proposal.currency,proposal.offerType])
  if(!item)return refused('No new offer was saved. This request was already processed or that private draft already exists.')
  return {text:'Saved “'+proposal.name+'” as a private Customer Door draft. The offer is disabled and not visible to customers.',
    performed:true,sourceId:item.id,nextStep:'In your private File Folder, open Customer Door → Offers & customer orders → Private drafts. Nothing was published and no customer was charged.'}
}

export async function executeEchoClientOperation(request:NextRequest,userId:string,proposal:EchoClientOperationProposal,options:{requestId:string;db?:PoolClient}):Promise<Outcome>{
  if(!proposal||!validDraft(proposal)||!uuid.test(options.requestId)||!uuid.test(proposal.storeId)||!uuid.test(proposal.doorId)||!uuid.test(proposal.workshopId)||!usable(proposal.fileNumber,120)){
    return refused('The reviewed draft could not be verified. No offer was saved.')
  }
  // Flame owns the transaction that joins this operation to its receipt and
  // prepaid debit. Do not submit when that transaction was not supplied.
  if(!options.db)return refused('A verified Flame operation is required. No offer was saved.')
  if(!await validClient(request,userId,options.db))return refused('Only the verified owner of this Client File Folder can save its private draft.')
  return writeEchoClientDraft(options.db,userId,proposal,options.requestId)
}
