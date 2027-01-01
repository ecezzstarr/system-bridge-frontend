import { getPool } from '@/lib/db'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const sourcePrefix='customer-store-order:'
const sourceLabel='file_folder_customer_request_intake'

type IntakeInput={clientId:string;fileNumber:string;systemId:string;eventId:string}
type IntakeResult=
  | {success:true;entryId:string;sourceOrderId:string;alreadyRecorded:boolean}
  | {success:false;error:string;status:number}

/**
 * Explicit owner action: accept an existing received event into the target
 * Operations Board's ordinary work queue. The inbox row is locked first;
 * the task and processed marker either commit together or neither does.
 * This touches no payment, wallet, fulfillment, customer-contact or Flame
 * usage record. Do not invoke it automatically on order creation.
 */
export async function acceptFileFolderCustomerRequest(input:IntakeInput):Promise<IntakeResult>{
  const {clientId,fileNumber,systemId,eventId}=input
  if(!uuid.test(clientId)||!uuid.test(systemId)||!uuid.test(eventId)||!fileNumber)
    return {success:false,status:400,error:'Choose a valid received request and destination system.'}
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    const {rows:[event]}=await db.query(
      `SELECT e.id,e.status,e.source_event_key
       FROM client_file_folder_module_inbox e
       JOIN client_file_folders f ON f.client_id=e.client_id AND f.file_number=e.file_number AND f.status='active'
       JOIN users u ON u.id=e.client_id AND u.role='client' AND COALESCE(u.is_active,true)=true
       JOIN client_file_folder_system_connections c
         ON c.id=e.connection_id AND c.client_id=e.client_id AND c.file_number=e.file_number
         AND c.source_system_id=e.source_system_id AND c.target_system_id=e.target_system_id
         AND c.contract_key='customer_request' AND c.status='active'
       JOIN client_built_systems source
         ON source.id=e.source_system_id AND source.client_id=e.client_id AND source.file_number=e.file_number
         AND source.system_type='customer_door' AND source.status='active'
       JOIN client_built_systems target
         ON target.id=e.target_system_id AND target.client_id=e.client_id AND target.file_number=e.file_number
         AND target.system_type='operations_board' AND target.status='active'
       WHERE e.id=$1::uuid AND e.client_id=$2::uuid AND e.file_number=$3
         AND e.target_system_id=$4::uuid AND e.contract_key='customer_request' AND e.event_type='customer_request'
       FOR UPDATE OF e,target`,[eventId,clientId,fileNumber,systemId])
    if(!event){await db.query('ROLLBACK');return {success:false,status:404,error:'Received Customer Door request not found in this active Operations Board.'}}
    const sourceKey=String(event.source_event_key||'')
    const orderId=sourceKey.startsWith(sourcePrefix)?sourceKey.slice(sourcePrefix.length):''
    if(!uuid.test(orderId)){
      await db.query('ROLLBACK');return {success:false,status:409,error:'Original Customer Door order could not be verified.'}
    }
    if(!['received','processed'].includes(String(event.status))){
      await db.query('ROLLBACK');return {success:false,status:409,error:'This request is not awaiting intake.'}
    }
    // Use a fresh statement after locking both the event and the target
    // board. Even two reviewed routes carrying the same original order
    // cannot create two tasks in that board.
    const {rows:existing}=await db.query(
      `SELECT id FROM client_built_system_entries
       WHERE client_id=$1::uuid AND system_id=$2::uuid
         AND metadata->>'source'=$3 AND metadata->>'sourceOrderId'=$4 LIMIT 2`,
      [clientId,systemId,sourceLabel,orderId])
    if(existing.length>1||event.status==='processed'&&!existing[0]){
      await db.query('ROLLBACK');return {success:false,status:409,error:'This request needs work-record reconciliation before intake.'}
    }
    const markProcessed=async()=>{
      const processed=await db.query(
        `UPDATE client_file_folder_module_inbox SET status='processed',processed_at=NOW()
         WHERE id=$1::uuid AND client_id=$2::uuid AND file_number=$3
           AND target_system_id=$4::uuid AND status='received' RETURNING id`,
        [eventId,clientId,fileNumber,systemId])
      if(processed.rows.length!==1)throw Error('Unexpected request intake state')
    }
    if(existing[0]){
      if(event.status==='received')await markProcessed()
      await db.query('COMMIT')
      return {success:true,entryId:String(existing[0].id),sourceOrderId:orderId,alreadyRecorded:true}
    }
    // Resolve the original order independently; never trust submitted IDs,
    // customer details, payment state or amount from a browser or inbox payload.
    const {rows:[order]}=await db.query(
      `SELECT o.id,o.status FROM client_store_orders o
       JOIN client_business_stores s ON s.id=o.store_id
       WHERE o.id=$1::uuid AND s.client_id=$2::uuid AND s.file_number=$3
       FOR SHARE OF o`,[orderId,clientId,fileNumber])
    if(!order||!['requested','payment_received'].includes(String(order.status))){
      await db.query('ROLLBACK');return {success:false,status:409,error:'Original Customer Door order is unavailable or no longer awaiting work.'}
    }
    const title='Review Customer Door request · '+orderId.slice(-8)
    const body='Open the original order '+orderId+' in Orders and earnings to review the request. Creating this work item does not verify payment, reserve an appointment, contact the customer or fulfill the order.'
    const metadata=JSON.stringify({moduleKey:'Intake',source:sourceLabel,sourceEventId:eventId,sourceOrderId:orderId})
    const {rows:[entry]}=await db.query(
      `INSERT INTO client_built_system_entries
       (system_id,client_id,entry_type,title,body,status,evidence_type,metadata)
       VALUES($1::uuid,$2::uuid,'Intake',$3,$4,'open','internal',$5::jsonb)
       RETURNING id`,[systemId,clientId,title,body,metadata])
    if(!entry)throw Error('Work item insert returned no record')
    await markProcessed()
    await db.query('COMMIT')
    return {success:true,entryId:String(entry.id),sourceOrderId:orderId,alreadyRecorded:false}
  }catch(error){
    await db.query('ROLLBACK').catch(()=>{})
    console.error('[File Folder customer request intake] Not confirmed',typeof (error as any)?.code==='string' ? (error as any).code : 'unknown')
    return {success:false,status:500,error:'Could not confirm request intake. Retry the same request; do not create a duplicate work item.'}
  }finally{db.release()}
}
