import type { NextRequest } from 'next/server'
import type { PoolClient } from 'pg'
import { getAuthUser } from '@/lib/auth-api'
import { ensureAgilitySchema } from '@/lib/agility'
import { ensureAgentDistributionSchema } from '@/lib/agent-distribution'
import { getPool, sql } from '@/lib/db'
import { formatWeaveFoodCartonQuantity, isValidWeaveFoodCartonQuantity } from '@/lib/weave-food-economics'

type ReceivedIntent={outlet:string;cartons:number;placementRef:string|null}
export type EchoStabilityReceivedProposal={
  outletId:string;outletName:string;placementId:string;stockOrderId:string;variantId:string;
  cartons:number;packages:number;suppliedAt:string;
}
type Review={text:string;proposal:EchoStabilityReceivedProposal|null}
type Outcome={text:string;performed:boolean;sourceId?:string;nextStep?:string}
type Query=Pick<PoolClient,'query'>
type Placement={
  id:string;outlet_id:string;outlet_name:string;order_id:string;variant_id:string;carton_count:string;
  package_count:number;supplied_at:string;receipt_at:string|null;exact:boolean;
}

const UUID=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const REF=/^#([\da-f]{8})$/i
const WORDS:Record<string,number>={half:.5,one:1,a:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10}
const unavailable=(text:string):Review=>({text,proposal:null})
const denied=(text:string):Outcome=>({text,performed:false})

export function echoStabilityReceivedIntent(message:string):ReceivedIntent|null{
  const text=message.trim().replace(/[.!?]+$/,'')
  const match=/^(?:(?:record|confirm) (?:that )?)(?:outlet )?(.{1,180}?) received (\d+(?:\.\d+)?|half|a half|(?:one|a|two|three|four|five|six|seven|eight|nine|ten)(?: and a half)?) cartons?(?: (?:on|for) placement (#?[a-f0-9-]{8,36}))?$/i.exec(text)
  if(!match)return null
  const quantity=match[2].toLowerCase()
  const cartons=/^\d/.test(quantity)?Number(quantity):quantity==='a half'?.5:quantity.endsWith(' and a half')?WORDS[quantity.slice(0,-11)]+.5:WORDS[quantity]
  const placementRef=match[3]?.toLowerCase()||null
  if(!isValidWeaveFoodCartonQuantity(cartons)||placementRef&&!REF.test(placementRef)&&!UUID.test(placementRef))return null
  return {outlet:match[1].trim(),cartons,placementRef}
}

let receiptSchema:Promise<unknown>|undefined
export function ensureDistributionOutletReceiptSchema(){
  if(!receiptSchema)receiptSchema=sql`CREATE TABLE IF NOT EXISTS agent_distribution_outlet_receipts (
    placement_id uuid PRIMARY KEY REFERENCES agility_outlet_placements(id) ON DELETE CASCADE,
    agent_id uuid NOT NULL REFERENCES users(id),
    carton_count numeric(6,1) NOT NULL CHECK (carton_count>0 AND carton_count*2=trunc(carton_count*2)),
    package_count integer NOT NULL CHECK (package_count>0),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
  )`.catch(error=>{receiptSchema=undefined;throw error})
  return receiptSchema
}

export async function prepareEchoStabilityReceived(){
  await ensureAgilitySchema()
  await ensureAgentDistributionSchema()
  await ensureDistributionOutletReceiptSchema()
}

const describe=(record:EchoStabilityReceivedProposal)=>
  formatWeaveFoodCartonQuantity(record.cartons)+' ('+record.packages+' packs of '+record.variantId+') at '+record.outletName

const selectPlacement=`SELECT p.id,o.id AS outlet_id,o.name AS outlet_name,p.order_id,p.variant_id,
  p.carton_count,p.package_count,to_char(p.supplied_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS supplied_at,
  r.recorded_at::text AS receipt_at`
const owned=`FROM agility_outlet_placements p
  JOIN agent_distribution_outlets o ON o.id=p.outlet_id AND o.agent_id=p.agent_id
  JOIN agility_stock_orders s ON s.id=p.order_id AND s.agent_id=p.agent_id
  LEFT JOIN agent_distribution_outlet_receipts r ON r.placement_id=p.id AND r.agent_id=p.agent_id
  WHERE p.agent_id=$1::uuid`

export async function reviewStabilityPlacement(db:Query,userId:string,intent:ReceivedIntent):Promise<Review>{
  const outletRef=REF.exec(intent.outlet)?.[1]||null
  const placementRef=REF.exec(intent.placementRef||'')?.[1]||intent.placementRef
  const {rows}=await db.query<Placement>(`${selectPlacement},(lower(trim(o.name))=lower($2)) AS exact ${owned}
    AND p.carton_count=$3
    AND (CASE WHEN $4::boolean THEN lower(left(o.id::text,8))=lower($2) ELSE strpos(lower(trim(o.name)),lower($2))=1 END)
    AND ($5::text IS NULL OR p.id::text=$5 OR lower(left(p.id::text,8))=$5)
    ORDER BY exact DESC,p.supplied_at DESC,p.id LIMIT 7`,[userId,outletRef||intent.outlet,intent.cartons,Boolean(outletRef),placementRef])
  const exact=rows.filter(row=>row.exact)
  const matches=exact.length?exact:rows
  if(!matches.length)return unavailable('No matching existing Distribution placement was found for that outlet and whole-placement quantity. Nothing was recorded. Check your Distribution records before reporting receipt.')
  if(matches.length>1)return unavailable('More than one of your placements matches. Add “for placement #reference” using one of these records:\n'+matches.slice(0,6).map(row=>row.outlet_name+' · '+row.variant_id+' · #'+row.id.slice(0,8)).join('\n')+'\nNothing was recorded.')
  const row=matches[0]
  if(row.receipt_at)return unavailable('Outlet receipt is already recorded for placement #'+row.id.slice(0,8)+'. Nothing new was recorded.')
  const proposal:EchoStabilityReceivedProposal={
    outletId:row.outlet_id,outletName:row.outlet_name,placementId:row.id,stockOrderId:row.order_id,
    variantId:row.variant_id,cartons:Number(row.carton_count),packages:Number(row.package_count),suppliedAt:row.supplied_at,
  }
  return {text:'Confirm you know the outlet actually received '+describe(proposal)+' for placement #'+row.id.slice(0,8)+'. This records your acknowledgement on the existing placement only. It will not move stock, record a sale, change payment terms or credit money.',proposal}
}

export async function reviewEchoStabilityReceived(request:NextRequest,userId:string,intent:ReceivedIntent):Promise<Review>{
  const user=await getAuthUser(request)
  if(user?.role!=='agent'||user.id!==userId)return unavailable('Only the Agent who owns the Distribution placement can record its receipt.')
  if(!isValidWeaveFoodCartonQuantity(intent.cartons))return unavailable('Enter a valid whole-placement quantity in half-carton steps.')
  await prepareEchoStabilityReceived()
  const db=await getPool().connect()
  try{return await reviewStabilityPlacement(db,userId,intent)}
  finally{db.release()}
}

export async function writeStabilityReceipt(db:Query,userId:string,proposal:EchoStabilityReceivedProposal):Promise<Outcome>{
  const {rows:[row]}=await db.query<Placement>(`${selectPlacement} ${owned}
    AND p.id=$2::uuid FOR UPDATE OF p,o`,[userId,proposal.placementId])
  if(!row||row.outlet_id!==proposal.outletId||row.outlet_name!==proposal.outletName||row.order_id!==proposal.stockOrderId
    ||row.variant_id!==proposal.variantId||Number(row.carton_count)!==proposal.cartons
    ||Number(row.package_count)!==proposal.packages||row.supplied_at!==proposal.suppliedAt){
    return denied('The reviewed placement changed or is no longer yours. Nothing was recorded. Start a fresh review.')
  }
  if(row.receipt_at)return denied('This placement already has an outlet receipt. Nothing new was recorded.')
  const {rows:[receipt]}=await db.query<{placement_id:string}>(`INSERT INTO agent_distribution_outlet_receipts
    (placement_id,agent_id,carton_count,package_count)
    SELECT p.id,p.agent_id,p.carton_count,p.package_count
    FROM agility_outlet_placements p WHERE p.id=$2::uuid AND p.agent_id=$1::uuid
    ON CONFLICT(placement_id) DO NOTHING RETURNING placement_id`,[userId,proposal.placementId])
  if(!receipt)return denied('Nothing new was recorded. This placement may already have an outlet receipt.')
  return {text:'Recorded your acknowledgement that the outlet received '+describe(proposal)+'. No stock, sale or payment record was changed.',
    performed:true,sourceId:receipt.placement_id,nextStep:'See the acknowledgement on the placement in Distribution. Record actual sales or collections separately when they occur.'}
}

export async function executeEchoStabilityReceived(request:NextRequest,userId:string,proposal:EchoStabilityReceivedProposal,options:{requestId:string;db?:PoolClient}):Promise<Outcome>{
  if(!UUID.test(options.requestId)||!UUID.test(proposal.placementId)||!UUID.test(proposal.outletId)||!UUID.test(proposal.stockOrderId)
    ||!isValidWeaveFoodCartonQuantity(proposal.cartons)||!Number.isSafeInteger(proposal.packages)||proposal.packages<1){
    return denied('The reviewed placement could not be verified. Nothing was recorded.')
  }
  const user=await getAuthUser(request)
  if(user?.role!=='agent'||user.id!==userId)return denied('Only the Agent who owns the Distribution placement can record its receipt.')
  if(request.signal.aborted)return denied('The request was interrupted. No receipt was written.')
  if(options.db)return writeStabilityReceipt(options.db,userId,proposal)
  await prepareEchoStabilityReceived()
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    const outcome=await writeStabilityReceipt(db,userId,proposal)
    await db.query('COMMIT')
    return outcome
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  finally{db.release()}
}
