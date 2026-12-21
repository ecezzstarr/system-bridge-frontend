export type RecoveryState='passed'|'failed'|'unavailable'|'unknown'
export type RecoveryCheck={id:string;label:string;status:RecoveryState;detail:string}
type Right='SELECT'|'INSERT'|'UPDATE'|'DELETE'
type Requirement={relation:string;column:string|null;privilege:Right}
const spec=(relation:string,rights:Partial<Record<Right,string>>):Requirement[]=>
  Object.entries(rights).flatMap(([privilege,list])=>(list||'').split(' ').filter(Boolean)
    .map(column=>({relation,column:column==='*'?null:column,privilege:privilege as Right})))

/** Fixed, deliberately bounded coverage. Every name is code-owned, never supplied by the request. */
export const RECOVERY_CATALOG=[
 {id:'echo-history',label:'Echo conversations and request tracking',requires:[
  ...spec('weave_personal_flame_turns',{SELECT:'id user_id instruction response mode movement conversation_only private_work department_work_role created_at',INSERT:'id user_id instruction response mode movement conversation_only private_work department_work_role',DELETE:'*'}),
  ...spec('weave_echo_department_requests',{SELECT:'id user_id department_role fingerprint finished',INSERT:'id user_id department_role fingerprint',UPDATE:'finished'}),
  ...spec('weave_personal_flame_usage',{SELECT:'user_id usage_day requests',INSERT:'user_id usage_day requests',UPDATE:'requests'}),
 ]},
 {id:'echo-operations',label:'Echo confirmed work records',requires:[
  ...spec('weave_echo_work_operations',{SELECT:'id user_id operation instruction payload units expires_at receipt personal_reflection reflection_version',INSERT:'user_id operation instruction payload units',UPDATE:'receipt personal_reflection reflection_version',DELETE:'*'}),
 ]},
 {id:'flame-usage',label:'Flame allowances and purchase records',requires:[
  ...spec('weave_flame_usage_accounts',{SELECT:'user_id units updated_at',INSERT:'user_id units',UPDATE:'units updated_at'}),
  ...spec('weave_flame_usage_movements',{SELECT:'id user_id kind units status created_at completed_at',INSERT:'id user_id kind units status',UPDATE:'status completed_at'}),
  ...spec('weave_flame_usage_purchases',{SELECT:'id user_id request_id units usd_cents usd_per_trx amount_trx plan_id created_at',INSERT:'id user_id request_id units usd_cents usd_per_trx amount_trx plan_id'}),
 ]},
 {id:'eight-history',label:'Eight conversation history',requires:[
  ...spec('eight_conversations',{SELECT:'user_id role content code_blocks created_at',INSERT:'user_id role content code_blocks'}),
 ]},
 {id:'river-history',label:'River Board conversation history',requires:[
  ...spec('weave_river_board_turns',{SELECT:'id user_id message response created_at',INSERT:'user_id message response'}),
 ]},
 {id:'training',label:'Private paired training records (optional)',requires:[
  ...spec('weave_laptop_pairings',{SELECT:'id code_hash label created_by created_at expires_at used_at',INSERT:'code_hash label created_by expires_at',UPDATE:'used_at'}),
  ...spec('weave_laptop_devices',{SELECT:'id label token_hash created_by created_at expires_at revoked_at last_seen_at snapshot',INSERT:'label token_hash created_by expires_at',UPDATE:'revoked_at last_seen_at snapshot'}),
  ...spec('weave_laptop_jobs',{SELECT:'id device_id operation status requested_by created_at expires_at claimed_at finished_at lease_hash lease_until result_code',INSERT:'device_id operation status requested_by expires_at',UPDATE:'status claimed_at finished_at lease_hash lease_until result_code'}),
  ...spec('weave_laptop_events',{SELECT:'id device_id job_id actor_id event created_at',INSERT:'device_id job_id actor_id event'}),
  ...spec('weave_laptop_training_node',{SELECT:'singleton device_id appointed_by appointed_at',INSERT:'singleton device_id appointed_by',UPDATE:'device_id appointed_by appointed_at'}),
  ...spec('weave_laptop_training_jobs',{SELECT:'id device_id actor_id payload status created_at expires_at lease_hash result claimed_at finished_at',INSERT:'device_id actor_id payload',UPDATE:'payload status expires_at lease_hash result claimed_at finished_at'}),
  ...spec('weave_laptop_training_status',{SELECT:'device_id received_at snapshot',INSERT:'device_id snapshot',UPDATE:'received_at snapshot'}),
 ]},
] as const

const requirements=RECOVERY_CATALOG.flatMap(group=>group.requires.map(row=>({...row,group_id:group.id})))
type CatalogRow={group_id:string;missing:boolean;denied:boolean;row_security:boolean}
type Query=(text:string,values?:unknown[])=>Promise<{rows:unknown[]}>

/** Only reads pg_catalog; does not query application records or use operator input. */
const PROBE_SQL=`
 WITH requirements AS (
   SELECT * FROM pg_catalog.jsonb_to_recordset($1::jsonb)
     AS rules(group_id text,relation text,"column" text,privilege text)
 ), inspected AS (
   SELECT r.*,c.oid,n.oid AS namespace_oid,a.attnum
   FROM requirements r
   LEFT JOIN pg_catalog.pg_class c
     ON c.oid=pg_catalog.to_regclass(pg_catalog.quote_ident(r.relation)) AND c.relkind IN ('r','p')
   LEFT JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname=r."column" AND a.attnum>0 AND NOT a.attisdropped
 )
 SELECT group_id,
   bool_or(oid IS NULL OR ("column" IS NOT NULL AND attnum IS NULL)) AS missing,
   bool_or(CASE WHEN oid IS NULL OR ("column" IS NOT NULL AND attnum IS NULL) THEN false
      WHEN NOT pg_catalog.has_schema_privilege(namespace_oid,'USAGE') THEN true
      WHEN "column" IS NULL THEN NOT pg_catalog.has_table_privilege(oid,privilege)
      ELSE NOT pg_catalog.has_column_privilege(oid,attnum,privilege) END) AS denied,
   bool_or(CASE WHEN oid IS NOT NULL THEN pg_catalog.row_security_active(oid) ELSE false END) AS row_security
 FROM inspected GROUP BY group_id`

function unresolved(status:RecoveryState,detail:string):RecoveryCheck[]{
 return RECOVERY_CATALOG.map(({id,label})=>({id,label,status,detail}))
}

export async function inspectRecoveryDatabase(query:Query):Promise<RecoveryCheck[]>{
 try{
  const ping=await query('SELECT 1 AS reachable')
  if((ping.rows[0] as {reachable?:number}|undefined)?.reachable!==1)throw Error('No verified database response')
 }catch{
  const detail='The application could not verify a response from its configured database.'
  return [{id:'database',label:'Configured database',status:'unavailable',detail},
    ...unresolved('unknown','Database response must be verified first.')]
 }
 const database:RecoveryCheck={id:'database',label:'Configured database',status:'passed',detail:'The application’s selected database connection responded to a read-only query.'}
 try{
  const probe=await query(PROBE_SQL,[JSON.stringify(requirements)])
  const groups=new Map((probe.rows as CatalogRow[]).map(row=>[row.group_id,row]))
  return [database,...RECOVERY_CATALOG.map(({id,label}):RecoveryCheck=>{
    const row=groups.get(id)
    if(!row||typeof row.missing!=='boolean'||typeof row.denied!=='boolean'||typeof row.row_security!=='boolean')
      return {id,label,status:'unknown',detail:'No verifiable catalog result for this group.'}
    if(row.missing)return {id,label,status:'failed',detail:'At least one required table or column is not visible to the application. Review approved owner migrations and schema access.'}
    if(row.denied)return {id,label,status:'failed',detail:'The application is missing at least one required effective privilege. Review the approved scoped grants; do not grant owner access.'}
    if(row.row_security)return {id,label,status:'unknown',detail:'Row security applies. Catalog grants are present, but this check cannot prove access to operational rows.'}
    return {id,label,status:'passed',detail:'The listed tables, columns and effective privileges were verified. No business data or write was tested.'}
  })]
 }catch{
  return [database,...unresolved('unknown','The database responded, but the application could not verify its catalog and effective privileges.')]
 }
}
