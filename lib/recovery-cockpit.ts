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
 {id:'work-alerts',label:'Hope and Stability work alert prerequisites',requires:[
  ...spec('users',{SELECT:'id role is_active'}),
  ...spec('weave_guidance_staff_applications',{SELECT:'user_id source_role department status'}),
  ...spec('bridger_agentic_purchases',{SELECT:'user_id'}),
  ...spec('enterprise_legions',{SELECT:'source_user_id active employment_status'}),
  ...spec('weave_regional_manager_appointments',{SELECT:'user_id source_role status'}),
  ...spec('weave_regional_manager_agents',{SELECT:'agent_user_id regional_manager_user_id status'}),
  ...spec('hope_bridging_jobs',{SELECT:'id bridger_id mandate_id attorney_id'}),
  ...spec('hope_bridging_events',{INSERT:'job_id actor_id action from_stage to_stage note'}),
  ...spec('weave_reach_delivery_requests',{SELECT:'id request_kind assigned_agent_id status'}),
  ...spec('weave_reach_physical_job_records',{SELECT:'request_id regional_manager_id posted_at'}),
  ...spec('notifications',{INSERT:'id user_id type title content from_user_name link'}),
 ]},
 {id:'wallet-history',label:'Wallet balance and financial history',requires:[
  ...spec('wallets',{SELECT:'user_id is_primary balance_trx balance_usdt play_balance created_at'}),
  ...spec('deposits',{SELECT:'id user_id created_at updated_at verified_at status method currency amount_trx amount_usd receipt_data'}),
  ...spec('withdrawal_requests',{SELECT:'id user_id created_at updated_at status method amount_trx amount_ngn'}),
  ...spec('ledger_entries',{SELECT:'id user_id created_at entry_type amount currency description balance_before balance_after transaction_id metadata'}),
 ]},
 {id:'wallet-checkout',label:'Paystack checkout records',requires:[
  ...spec('deposits',{SELECT:'id',INSERT:'user_id amount_usd amount_trx status method currency receipt_data created_at updated_at'}),
  ...spec('ledger_entries',{SELECT:'metadata',INSERT:'user_id entry_type amount currency description metadata'}),
 ]},
 {id:'withdrawals',label:'Withdrawal request records',requires:[
  ...spec('withdrawal_requests',{
   SELECT:'id user_id amount_trx wallet_address status admin_note method payout_details amount_ngn created_at updated_at',
   INSERT:'user_id amount_trx wallet_address status admin_note method payout_details amount_ngn created_at updated_at',
   UPDATE:'status admin_note updated_at',
  }),
 ]},
 {id:'receipts',label:'Weave receipt records',requires:[
  ...spec('weave_receipts',{
   SELECT:'id receipt_number user_id kind source source_id amount currency status description metadata created_at',
   INSERT:'receipt_number user_id kind source source_id amount currency status description metadata',
  }),
 ]},
 {id:'file-folder-entry',label:'Private File Folder entrance (all tiers)',requires:[
  ...spec('users',{SELECT:'id name email whatsapp_number business_name file_number referred_by referred_by_bridger_id role is_active username departmental_code'}),
  ...spec('sessions',{SELECT:'user_id token expires_at'}),
  ...spec('client_file_folders',{SELECT:'id client_id file_number status workshop_type'}),
  ...spec('client_system_workshops',{SELECT:'id client_id file_number workshop_type title description'}),
  ...spec('client_workshop_agents',{SELECT:'workshop_id agent_id active'}),
  ...spec('bridge_ai_reports',{SELECT:'id client_id summary insights recommended_actions source_message_count created_at'}),
  ...spec('client_vaults',{SELECT:'client_id balance currency',INSERT:'client_id balance currency',UPDATE:'currency updated_at'}),
  ...spec('client_sibling_funds_wallets',{SELECT:'client_id balance_flame_coin balance_trx balance_usdt updated_at',INSERT:'client_id balance_flame_coin balance_trx balance_usdt',UPDATE:'updated_at'}),
  ...spec('wallets',{SELECT:'user_id is_primary balance_trx balance_usdt created_at',INSERT:'id user_id balance_trx balance_usdt is_primary is_eight_engine_controlled created_at updated_at'}),
  ...spec('client_vault_withdrawals',{SELECT:'id client_id amount currency destination status requested_at created_at'}),
  ...spec('client_folder_upgrades',{SELECT:'id client_id file_number tier status loan_principal_usdt loan_agreed_at loan_funded_at repayment_verified_usdt construction_note'}),
  ...spec('file_folder_global_releases',{SELECT:'id version config published_at state'}),
  ...spec('client_international_payment_profiles',{SELECT:'id client_id provider enabled account_name receiving_identifier payment_link supported_currencies service_fee_percent instructions created_at updated_at',INSERT:'client_id',UPDATE:'updated_at'}),
  ...spec('pro_file_folder_activations',{SELECT:'id client_id file_number status signed_agreement_reference signed_agreement_verified_at business_plan business_plan_submitted_at wallet_address payment_tx_hash payment_submitted_at rejection_reason verified_at activated_at client_signature_name client_signature_at client_terms_version'}),
  ...spec('file_folders',{SELECT:'file_number created_at identity_data'}),
  ...spec('deposits',{SELECT:'user_id status amount_trx created_at'}),
  ...spec('file_folder_purchases',{SELECT:'client_id file_number status file_folder_tier amount_trx amount_usdt payment_method confirmed_at created_at'}),
  ...spec('bridge_deposits',{SELECT:'file_number status tier_trx verified_at created_at'}),
  ...spec('company_client_staff_offers',{SELECT:'client_id file_number status folder_tier'}),
  ...spec('weave_open_world_domains',{SELECT:'client_id file_number tier'}),
  ...spec('weave_file_folder_items',{SELECT:'item_key published name category price_flame_coin build_effect effect_value'}),
  ...spec('weave_file_folder_blueprints',{SELECT:'blueprint_key published name build_hours required_item_key'}),
  ...spec('client_file_folder_builds',{SELECT:'id client_id file_number status blueprint_key title system_type'}),
  ...spec('client_built_systems',{SELECT:'id client_id file_number status system_type title'}),
  ...spec('client_business_stores',{SELECT:'id client_id file_number public_slug enabled'}),
  ...spec('client_store_items',{SELECT:'id store_id name price currency offer_type enabled'}),
  ...spec('client_store_orders',{SELECT:'id store_id item_id amount currency status payment_status created_at'}),
  ...spec('client_customer_door_systems',{SELECT:'system_id store_id public_label public_summary enabled published_at'}),
 ]},
 {id:'customer-door',label:'Customer Door orders and settlement records',requires:[
  ...spec('client_store_orders',{
   SELECT:'id store_id item_id customer_name customer_contact customer_wallet payment_reference customer_note amount currency status payment_status created_at updated_at legion_id legion_sales_code legion_attributed_at',
   INSERT:'store_id item_id customer_name customer_contact customer_wallet payment_reference customer_note amount currency status payment_status legion_id legion_sales_code legion_attributed_at',
   UPDATE:'payment_reference status payment_status updated_at',
  }),
  ...spec('client_business_stores',{SELECT:'id client_id name'}),
  ...spec('client_store_items',{SELECT:'id offer_type'}),
  ...spec('wallets',{SELECT:'id user_id balance_trx is_primary',UPDATE:'balance_trx updated_at'}),
  ...spec('ledger_entries',{INSERT:'id user_id entry_type amount currency description balance_before balance_after metadata created_at'}),
  ...spec('client_customer_door_settlements',{
   SELECT:'id order_id store_id client_id funding_user_id payment_source original_amount original_currency credited_flame_coin payment_reference verified_by verification_note client_balance_after receipt_number created_at',
   INSERT:'order_id store_id client_id funding_user_id payment_source original_amount original_currency credited_flame_coin payment_reference verified_by verification_note client_balance_after receipt_number',
  }),
 ]},
 {id:'legion-lifecycle',label:'Legion applications, employment and releases',requires:[
  ...spec('enterprise_legions',{
   SELECT:'id client_id enterprise_application_id file_number name contact livelihood_role source_user_id source_role active employment_status accepted_at released_at released_by release_reason function_title profit_participation sales_code sales_enabled created_at updated_at',
   INSERT:'client_id enterprise_application_id file_number name contact livelihood_role source_user_id source_role active employment_status accepted_at function_title profit_participation',
   UPDATE:'active employment_status released_at released_by release_reason sales_enabled sales_code updated_at',
  }),
  ...spec('legion_lifestyle_applications',{
   SELECT:'id applicant_user_id applicant_role client_id enterprise_application_id file_number direction status note function_title profit_participation created_at updated_at accepted_at',
   INSERT:'applicant_user_id applicant_role client_id enterprise_application_id file_number direction status note function_title profit_participation',
   UPDATE:'status updated_at accepted_at',
  }),
  ...spec('legion_employment_releases',{
   SELECT:'id legion_id client_id source_user_id actor_user_id actor_position reason pending_orders unpaid_orders released_at',
   INSERT:'legion_id client_id source_user_id actor_user_id actor_position reason pending_orders unpaid_orders',
  }),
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
type CatalogRow={group_id:string;missing:boolean;denied:boolean;row_security:boolean;missing_examples:unknown;denied_examples:unknown}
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
   bool_or(CASE WHEN oid IS NOT NULL THEN pg_catalog.row_security_active(oid) ELSE false END) AS row_security,
   array_agg(DISTINCT CASE WHEN oid IS NULL THEN relation ELSE relation||'.'||"column" END)
     FILTER (WHERE oid IS NULL OR ("column" IS NOT NULL AND attnum IS NULL)) AS missing_examples,
   array_agg(DISTINCT privilege||' '||relation||COALESCE('.'||"column",''))
     FILTER (WHERE CASE WHEN oid IS NULL OR ("column" IS NOT NULL AND attnum IS NULL) THEN false
       WHEN NOT pg_catalog.has_schema_privilege(namespace_oid,'USAGE') THEN true
       WHEN "column" IS NULL THEN NOT pg_catalog.has_table_privilege(oid,privilege)
       ELSE NOT pg_catalog.has_column_privilege(oid,attnum,privilege) END) AS denied_examples
 FROM inspected GROUP BY group_id`

function examples(value:unknown){
 if(!Array.isArray(value))return ''
 const fixed=[...new Set(value.filter((v):v is string=>typeof v==='string'&&/^(?:(?:SELECT|INSERT|UPDATE|DELETE) )?[a-z_][a-z_0-9]{1,79}(?:\.[a-z_][a-z_0-9]{1,63})?$/.test(v)))].sort()
 return fixed.length?(` Checked examples: ${fixed.slice(0,2).join(', ')}${fixed.length>2?` and ${fixed.length-2} more`:''}.`):''
}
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
    if(row.missing)return {id,label,status:'failed',detail:'A required table or column is missing or not visible.'+examples(row.missing_examples)+' Review owner migrations in rehearsal.'}
    if(row.denied)return {id,label,status:'failed',detail:'The application lacks a required effective privilege.'+examples(row.denied_examples)+' Review scoped grants in rehearsal.'}
    if(row.row_security)return {id,label,status:'unknown',detail:'Row security applies. Catalog grants are present, but this check cannot prove access to operational rows.'}
    return {id,label,status:'passed',detail:'The listed tables, columns and effective privileges were verified. No business data or write was tested.'}
  })]
 }catch{
  return [database,...unresolved('unknown','The database responded, but the application could not verify its catalog and effective privileges.')]
 }
}

/** Fast fixed-catalog gate for the paid private entrance, not a business-data probe.
 * When owner-managed relations are shadowed, do not mistake another table's
 * privileges for access to the authoritative records. */
export async function inspectFileFolderEntranceReadiness(query:Query):Promise<boolean>{
 try{
  const group=requirements.filter(rule=>rule.group_id==='file-folder-entry')
  const probe=await query(PROBE_SQL,[JSON.stringify(group)])
  if(probe.rows.length!==1)return false
  const row=probe.rows[0] as CatalogRow
  if(row.group_id!=='file-folder-entry'||row.missing!==false||row.denied!==false||row.row_security!==false)return false
  const guards=await query(`SELECT bool_and(pg_catalog.to_regclass('public.'||n) IS NOT NULL
    AND pg_catalog.to_regclass(n)=pg_catalog.to_regclass('public.'||n))
    AND (SELECT count(*)=7 FROM pg_catalog.pg_attribute
          WHERE attrelid=to_regclass('public.client_vault_withdrawals')
          AND attnum>0 AND NOT attisdropped
          AND attname IN ('approved_by','approved_at','sent_by','sent_at','settlement_reference','settlement_note','created_at')) AS owner_relations
    FROM unnest(ARRAY['client_vault_withdrawals','client_folder_upgrades','file_folder_global_releases','client_international_payment_profiles']) AS names(n)`)
  return guards.rows.length===1&&(guards.rows[0] as {owner_relations?:unknown}).owner_relations===true
 }catch{return false}
}
