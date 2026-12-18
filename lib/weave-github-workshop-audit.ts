import {getPool} from '@/lib/db'

export const isWindowsWorkshopHost=()=>process.platform==='win32'||process.env.WEAVE_HOST_PROVIDER==='windows'

/** App startup only reads the owner-installed audit schema; no public CREATE grant is needed. */
export async function hasWindowsWorkshopAudit(area:'source'|'promotion'){
 const rules=area==='source'
   ?[['weave_code_workshop_events','SELECT,INSERT'],['weave_code_workshop_conversations','SELECT,INSERT,UPDATE']]
   :[['weave_git_promotions','SELECT,INSERT,UPDATE']]
 const ready=await Promise.all(rules.map(async ([table,permissions])=>{
   const {rows}=await getPool().query(
     "SELECT CASE WHEN to_regclass($1) IS NULL THEN false ELSE NOT EXISTS ("+
     "SELECT 1 FROM unnest(string_to_array($2, ',')) AS permission "+
     "WHERE NOT has_table_privilege(current_user,$1,permission)) END AS ready",
     ['public.'+table,permissions])
   return rows[0]?.ready===true
 }))
 return ready.every(Boolean)
}
