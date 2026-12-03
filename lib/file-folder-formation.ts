import {getPool} from '@/lib/db'

export const FORMATION_KINDS=['all','legion_report','order','settlement','system','construction'] as const
export type FormationKind=typeof FORMATION_KINDS[number]
export type FormationFilter={kind:FormationKind;query:string;beforeAt:string|null;beforeKey:string|null}
export function formationFilter(params:URLSearchParams):FormationFilter{
  const kind=params.get('kind')||'all'
  if(!FORMATION_KINDS.includes(kind as FormationKind))throw Error('Invalid formation category')
  const beforeAt=params.get('beforeAt'),beforeKey=params.get('beforeKey')
  if(Boolean(beforeAt)!==Boolean(beforeKey))throw Error('Invalid formation cursor')
  if(beforeAt&&(!Number.isFinite(Date.parse(beforeAt))||!beforeKey||! /^(legion_report|order|settlement|system|construction):[0-9a-f-]{36}$/i.test(beforeKey)))throw Error('Invalid formation cursor')
  return {kind:kind as FormationKind,query:(params.get('q')||'').trim().slice(0,160),beforeAt,beforeKey}
}

/**
 * A durable view over authoritative File Folder records, not a copy of private
 * conversations or a new financial ledger. Each source is independently
 * owner and File Number scoped. No browser activity or inferred feeling.
 */
export async function getFileFolderFormation(clientId:string,fileNumber:string,filter:FormationFilter){
  const db=getPool()
  const result=await db.query(`
    WITH events AS (
      SELECT 'legion_report:'||m.id::text AS key,'legion_report' AS kind,
        m.created_at AS at,'Legion reported work' AS title,
        m.kind::text AS detail,'self_reported' AS evidence
      FROM client_file_folder_presence_movements m
      WHERE m.client_id=$1::uuid AND m.file_number=$2
      UNION ALL
      SELECT 'order:'||o.id::text,'order',o.created_at,
        'Customer Door order recorded','Order record; payment not established','recorded'
      FROM client_store_orders o JOIN client_business_stores s ON s.id=o.store_id
      WHERE s.client_id=$1::uuid AND s.file_number=$2
      UNION ALL
      SELECT 'settlement:'||p.id::text,'settlement',p.created_at,
        'Customer Door funds settled','Funded settlement record','verified'
      FROM client_customer_door_settlements p
      JOIN client_business_stores s ON s.id=p.store_id AND s.client_id=p.client_id
      WHERE p.client_id=$1::uuid AND s.file_number=$2
      UNION ALL
      SELECT 'system:'||b.id::text,'system',b.activated_at,
        'Operating system commissioned',COALESCE(b.title,'Operating system'),'verified'
      FROM client_built_systems b
      WHERE b.client_id=$1::uuid AND b.file_number=$2 AND b.activated_at IS NOT NULL
      UNION ALL
      SELECT 'construction:'||b.id::text,'construction',b.started_at,
        'Construction started',COALESCE(b.title,'Construction'),'recorded'
      FROM client_file_folder_builds b
      WHERE b.client_id=$1::uuid AND b.file_number=$2 AND b.started_at IS NOT NULL
    )
    SELECT key,kind,at,title,detail,evidence,
      to_char(at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM events
    WHERE at IS NOT NULL
      AND ($3='all' OR kind=$3)
      AND ($4='' OR strpos(lower(title||' '||detail||' '||kind),lower($4))>0)
      AND ($5::timestamptz IS NULL OR (at,key)<($5::timestamptz,$6::text))
    ORDER BY at DESC,key DESC LIMIT 51
  `,[clientId,fileNumber,filter.kind,filter.query,filter.beforeAt,filter.beforeKey])
  const rows=result.rows.slice(0,50)
  const last=rows[rows.length-1]
  return {records:rows.map(({cursor_at,...r})=>({...r,at:new Date(r.at).toISOString()})),
    next:result.rows.length>50&&last?{beforeAt:String(last.cursor_at),beforeKey:String(last.key)}:null,
    source:'authoritative_file_folder_records',storage:'source_records',
    note:'Reports are self-reported; orders are not proof of payment. History includes retained source records, not private conversations or inferred feelings.'}
}
