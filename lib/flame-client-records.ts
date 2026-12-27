import {getFileFolderDb} from '@/lib/client-file-folder'
import {resolveClientToken} from '@/lib/client-vault'
import {resolveWebsiteOwner} from '@/lib/file-folder-website-store'
import type {NextRequest} from 'next/server'

type QueryKind='check_customer_door'|'check_customer_orders_day'|'check_installed_parts'|'check_module_connections'
const count=(v:unknown)=>{const n=Number(v);if(v===null||v===undefined||!Number.isSafeInteger(n)||n<0)throw Error('Invalid recorded count');return n}
const label=(v:unknown)=>String(v??'Unlabelled record').replace(/[\r\n\x00-\x1f]/g,' ').slice(0,100)
export function clientOrderDay(day:string,now=new Date()){
 const date=day==='today'||day==='yesterday'?new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-(day==='yesterday'?1:0))):new Date(day+'T00:00:00.000Z')
 if(!Number.isFinite(date.getTime())||(!['today','yesterday'].includes(day)&&date.toISOString().slice(0,10)!==day))return null
 return {label:date.toISOString().slice(0,10),from:date.toISOString(),until:new Date(date.getTime()+86400000).toISOString()}
}
/** Read-only narrow evidence: never invoke the initializing File Folder snapshot.
 * No raw customer identity/contact/wallet, financial amount, or member information. */
export async function readFlameClientRecords(request:NextRequest,kind:QueryKind,day?:string):Promise<string|null>{
 const sql=getFileFolderDb()
 const clientId=await resolveClientToken(request.headers.get('authorization')?.replace(/^Bearer\s+/i,'').trim()||null,sql)
 if(!clientId)return null
 // Same conservative explicitly active owner gate as Website Studio.
 const owner=await resolveWebsiteOwner(sql,clientId)
 if(!owner)return null
 const {fileNumber}=owner
 if(kind==='check_installed_parts'){
  const rows=await sql`SELECT p.item_key,COALESCE(i.name,p.item_key) AS name,b.title,b.status,p.effect_type,SUM(p.quantity)::text AS quantity
   FROM client_file_folder_build_parts p JOIN client_file_folder_builds b ON b.id=p.build_id AND b.client_id=p.client_id AND b.file_number=p.file_number
   LEFT JOIN weave_file_folder_items i ON i.item_key=p.item_key
   WHERE p.client_id=${clientId}::uuid AND p.file_number=${fileNumber}
   GROUP BY p.item_key,i.name,b.id,b.title,b.status,p.effect_type ORDER BY b.title,p.item_key,p.effect_type LIMIT 31`
  const list=rows.slice(0,30).map(r=>label(r.title)+' ('+label(r.status)+'): '+count(r.quantity)+' × '+label(r.name)+' ['+label(r.effect_type)+']')
  return 'Recorded parts and applied effects: '+(list.length?list.join('; '):'none recorded')+(rows.length>30?'; additional records exist in File Folder':'')+'. Applied effects, including boosters, do not establish a working live system. Unused inventory and consumed construction kits are separate.'
 }
 if(kind==='check_module_connections'){
  const rows=await sql`SELECT c.status,s.title AS source_title,t.title AS target_title,COUNT(*) OVER()::text AS total,COUNT(*) FILTER (WHERE c.status='active') OVER()::text AS active
    FROM client_file_folder_system_connections c
    JOIN client_built_systems s ON s.id=c.source_system_id AND s.client_id=c.client_id AND s.file_number=c.file_number
    JOIN client_built_systems t ON t.id=c.target_system_id AND t.client_id=c.client_id AND t.file_number=c.file_number
    WHERE c.client_id=${clientId}::uuid AND c.file_number=${fileNumber} ORDER BY c.created_at DESC LIMIT 31`
  const list=rows.slice(0,30).map(r=>label(r.source_title)+' → '+label(r.target_title)+' ('+label(r.status)+')')
  return 'Recorded system connections: '+(rows.length?count(rows[0].total)+' total, '+count(rows[0].active)+' active. ':'0 total, 0 active. ')+(list.length?list.join('; '):'none recorded')+(rows.length>30?'; additional records exist in File Folder':'')+'. An active route is not proof of successful processing. Review the original system connections.'
 }
 const shops=await sql`SELECT id FROM client_business_stores WHERE client_id=${clientId}::uuid AND file_number=${fileNumber} LIMIT 2`
 if(shops.length!==1)return shops.length===0?'No Customer Door store has been recorded for this File Folder. Orders cannot be inspected yet.':null
 const storeId=String(shops[0].id)
 if(kind==='check_customer_orders_day'){
  const span=clientOrderDay(day||'')
  if(!span)return null
  const rows=await sql`SELECT COALESCE(i.name,'Unlabelled offer') AS offer, o.status, o.payment_status, COUNT(*)::text AS amount
    FROM client_store_orders o LEFT JOIN client_store_items i ON i.id=o.item_id AND i.store_id=o.store_id
    WHERE o.store_id=${storeId}::uuid AND o.created_at>=${span.from}::timestamptz AND o.created_at<${span.until}::timestamptz
    GROUP BY 1,2,3 ORDER BY 1,2,3 LIMIT 31`
  const list=rows.slice(0,30).map(r=>count(r.amount)+' × '+label(r.offer)+' (order: '+label(r.status)+', payment record: '+label(r.payment_status)+')')
  return 'Customer Door orders created on '+span.label+' (UTC): '+(list.length?list.join('; '):'none recorded')+(rows.length>30?'; additional groups exist in Customer Door':'')+'. Recorded order and payment statuses are not proof of received funds, fulfillment or profit.'
 }
 const [summary]=await sql`SELECT (SELECT COUNT(*)::text FROM client_store_items WHERE store_id=${storeId}::uuid AND enabled=true) AS offers,
  (SELECT COUNT(*)::text FROM client_store_orders WHERE store_id=${storeId}::uuid) AS orders`
 return 'Customer Door: '+count(summary.offers)+' recorded enabled offers, '+count(summary.orders)+' recorded orders. These records do not establish public availability, payment, fulfillment or profit. Inspect Customer Door to manage them.'
}
