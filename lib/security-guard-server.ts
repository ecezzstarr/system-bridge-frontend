import {getPool} from '@/lib/db'
import {inspectSecurityGuard} from '@/lib/security-guard'

/** Access must be authorized by the caller before invoking this report. */
export async function readSecurityGuard(){
 // Existing pooled role only; use a read-only transaction for each query, with
 // PostgreSQL deadlines and rollback in all cases. No scope supplied by caller.
 return inspectSecurityGuard(async text=>{
  const client=await getPool().connect()
  let discard=false
  try{
   await client.query('BEGIN READ ONLY')
   await client.query("SET LOCAL statement_timeout = '1500ms'")
   await client.query("SET LOCAL lock_timeout = '500ms'")
   const config={text,query_timeout:2500}
   const result=await client.query(config)
   await client.query('ROLLBACK')
   return result
  }catch(error){
   try{await client.query('ROLLBACK')}catch{discard=true}
   throw error
  }finally{
   client.release(discard)
  }
 })
}
