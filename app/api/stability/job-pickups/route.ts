import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {ensureRegionalOperationsSchema} from '@/lib/regional-manager-operations'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const schema=`
CREATE TABLE IF NOT EXISTS weave_stability_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), creator_id uuid NOT NULL REFERENCES users(id),
 agent_id uuid NOT NULL REFERENCES users(id), title varchar(160) NOT NULL, location varchar(200) NOT NULL,
 instructions text NOT NULL, customer_label varchar(160) NOT NULL, deadline timestamptz,
 expense_ngn integer NOT NULL CHECK(expense_ngn>=0), transport_ngn integer NOT NULL CHECK(transport_ngn>=0),
 agent_fee_ngn integer NOT NULL CHECK(agent_fee_ngn>0), company_fee_ngn integer NOT NULL CHECK(company_fee_ngn>=0),
 status varchar(24) NOT NULL DEFAULT 'offered' CHECK(status IN ('offered','accepted','declined','in_progress','submitted','completed','cancelled')),
 evidence text, review_note text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS weave_stability_jobs_agent_idx ON weave_stability_jobs(agent_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS weave_stability_job_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES weave_stability_jobs(id),
 actor_id uuid NOT NULL REFERENCES users(id), action varchar(32) NOT NULL, note text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS weave_stability_job_money (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), job_id uuid NOT NULL REFERENCES weave_stability_jobs(id),
 actor_id uuid NOT NULL REFERENCES users(id), kind varchar(24) NOT NULL CHECK(kind IN ('customer_receipt','agent_payout','expense_advance')),
 amount_ngn integer NOT NULL CHECK(amount_ngn>0), reference varchar(160) NOT NULL, note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,reference)
);`
let ready:Promise<void>|null=null
function ensure(){return ready??=(async()=>{await ensureRegionalOperationsSchema();await getPool().query(schema)})().catch(e=>{ready=null;throw e})}
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers})
const str=(x:unknown,max:number)=>typeof x==='string'&&x.trim().length<=max?x.trim():''
const money=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=100000000
const totals=`LEFT JOIN LATERAL (SELECT
 COALESCE(SUM(amount_ngn) FILTER(WHERE kind='customer_receipt'),0)::int AS received,
 COALESCE(SUM(amount_ngn) FILTER(WHERE kind='agent_payout'),0)::int AS agent_paid,
 COALESCE(SUM(amount_ngn) FILTER(WHERE kind='expense_advance'),0)::int AS expense_advanced
 FROM weave_stability_job_money WHERE job_id=j.id) m ON true`
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user||!['admin','agent','bridger'].includes(user.role))return reply({error:'Authorized staff only'},403)
 try{
  await ensure()
  const pool=getPool()
  const admin=user.role==='admin'
  const regional=admin?false:Boolean((await pool.query("SELECT 1 FROM weave_regional_manager_appointments WHERE user_id=$1 AND status='active'",[user.id])).rowCount)
  if(!admin&&!regional&&user.role!=='agent')return reply({error:'Stability or approved regional management required'},403)
  const scope=`($2::boolean OR j.agent_id=$1::uuid OR ($3::boolean AND EXISTS(
   SELECT 1 FROM weave_regional_manager_agents a WHERE a.agent_user_id=j.agent_id AND a.regional_manager_user_id=$1::uuid AND a.status='active')))`
  const jobs=await pool.query(`SELECT j.*,u.name AS agent_name,m.received,m.agent_paid,m.expense_advanced,
   j.expense_ngn+j.transport_ngn+j.agent_fee_ngn+j.company_fee_ngn AS total,
   j.expense_ngn+j.transport_ngn+j.agent_fee_ngn+j.company_fee_ngn-m.received AS outstanding
   FROM weave_stability_jobs j JOIN users u ON u.id=j.agent_id ${totals}
   WHERE ${scope} ORDER BY j.updated_at DESC LIMIT 200`,[user.id,admin,regional])
  const agents=admin?(await pool.query("SELECT id,name FROM users WHERE role='agent' AND is_active=true ORDER BY name LIMIT 500")).rows:[]
  const events=await pool.query(`SELECT e.* FROM weave_stability_job_events e JOIN weave_stability_jobs j ON j.id=e.job_id WHERE ${scope} ORDER BY e.created_at DESC LIMIT 300`,[user.id,admin,regional])
  const ledger=admin?(await pool.query('SELECT * FROM weave_stability_job_money ORDER BY created_at DESC LIMIT 500')).rows:[]
  return reply({jobs:jobs.rows,agents,events:events.rows,ledger,admin,regional})
 }catch(e){console.error('[stability jobs] read',e);return reply({error:'Unable to load jobs'},500)}
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user||!['admin','agent'].includes(user.role))return reply({error:'Authorized staff only'},403)
 let b:any
 try{b=await request.json()}catch{return reply({error:'Invalid request'},400)}
 if(!b||typeof b!=='object')return reply({error:'Invalid request'},400)
 const admin=user.role==='admin'
 try{
  await ensure()
  const db=await getPool().connect()
  try{
   await db.query('BEGIN')
   const stop=async(message:string,status=400)=>{await db.query('ROLLBACK');return reply({error:message},status)}
   const event=async(id:string,action:string,note:string)=>db.query('INSERT INTO weave_stability_job_events(job_id,actor_id,action,note) VALUES($1,$2,$3,$4)',[id,user.id,action,note])
   const notify=async(id:string,title:string,content:string,link:string)=>db.query("INSERT INTO notifications(user_id,type,title,content,from_user_id,from_user_name,link) VALUES($1,'stability_job_pickup',$2,$3,$4,'WEAVE Stability',$5)",[id,title,content,user.id,link])
   if(b.action==='offer'){
    if(!admin)return stop('Administrations required',403)
    const title=str(b.title,160),location=str(b.location,200),instructions=str(b.instructions,4000),customer=str(b.customer,160)
    if(!uuid.test(String(b.agentId))||!title||!location||!instructions||!customer||![b.expense,b.transport,b.agentFee,b.companyFee].every(money)||b.agentFee===0)return stop('Enter valid job details and whole-naira amounts')
    const deadline=b.deadline?new Date(b.deadline):null
    if(deadline&&(!Number.isFinite(deadline.getTime())||deadline.getTime()<=Date.now()))return stop('Deadline must be in the future')
    const target=await db.query("SELECT id FROM users WHERE id=$1 AND role='agent' AND is_active=true",[b.agentId])
    if(!target.rowCount)return stop('Select an active Agent')
    const {rows}=await db.query(`INSERT INTO weave_stability_jobs(creator_id,agent_id,title,location,instructions,customer_label,deadline,expense_ngn,transport_ngn,agent_fee_ngn,company_fee_ngn)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,[user.id,b.agentId,title,location,instructions,customer,deadline,b.expense,b.transport,b.agentFee,b.companyFee])
    const id=rows[0].id
    await event(id,'offered','Administrations issued a paid job offer')
    await notify(b.agentId,'Job pickup · '+title,'A paid physical assignment is available. Agent earning: NGN '+b.agentFee+'. Open the job to accept or decline.','/agent/job-pickups')
    await db.query('COMMIT');return reply({success:true,id},201)
   }
   if(!uuid.test(String(b.id)))return stop('Invalid job ID')
   const {rows}=await db.query('SELECT * FROM weave_stability_jobs WHERE id=$1 FOR UPDATE',[b.id])
   const j=rows[0]
   if(!j||(!admin&&j.agent_id!==user.id))return stop('Job not found',404)
   const note=str(b.note,4000)
   if(b.action==='money'){
    if(!admin)return stop('Administrations required',403)
    if(['cancelled','declined'].includes(j.status))return stop('Resolve the cancelled or declined job separately')
    if(!['customer_receipt','agent_payout','expense_advance'].includes(b.kind)||!money(b.amount)||b.amount===0||!str(b.reference,160)||!note)return stop('Enter verified amount, external reference and reconciliation note')
    if(b.kind==='agent_payout'&&!['submitted','completed'].includes(j.status))return stop('Agent payout requires submitted or completed work')
    if(b.kind==='expense_advance'&&!['accepted','in_progress'].includes(j.status))return stop('Advance requires accepted or in-progress work')
    const previous=await db.query('SELECT COALESCE(SUM(amount_ngn),0)::int AS total FROM weave_stability_job_money WHERE job_id=$1 AND kind=$2',[j.id,b.kind])
    const cap=b.kind==='customer_receipt'?j.expense_ngn+j.transport_ngn+j.agent_fee_ngn+j.company_fee_ngn:b.kind==='agent_payout'?j.agent_fee_ngn:j.expense_ngn+j.transport_ngn
    if(previous.rows[0].total+b.amount>cap)return stop('Amount exceeds the remaining allocation')
    await db.query('INSERT INTO weave_stability_job_money(job_id,actor_id,kind,amount_ngn,reference,note) VALUES($1,$2,$3,$4,$5,$6)',[j.id,user.id,b.kind,b.amount,str(b.reference,160).toLowerCase(),note])
    await event(j.id,b.kind,'Verified external movement recorded: NGN '+b.amount)
   }else{
    const transitions:Record<string,{from:string[],to:string,admin:boolean}>={
     accept:{from:['offered'],to:'accepted',admin:false},decline:{from:['offered'],to:'declined',admin:false},
     start:{from:['accepted'],to:'in_progress',admin:false},submit:{from:['accepted','in_progress'],to:'submitted',admin:false},
     complete:{from:['submitted'],to:'completed',admin:true},return:{from:['submitted'],to:'in_progress',admin:true},
     cancel:{from:['offered','accepted'],to:'cancelled',admin:true}
    }
    const t=transitions[b.action]
    if(!t||admin!==t.admin||!t.from.includes(j.status))return stop('This transition is not authorized for the current status',409)
    if(b.action==='accept'&&j.deadline&&new Date(j.deadline).getTime()<=Date.now())return stop('This offer has expired',409)
    if(['submit','complete','return','cancel','decline'].includes(b.action)&&!note)return stop('Record evidence or a reason')
    if(b.action==='cancel'&&(await db.query('SELECT 1 FROM weave_stability_job_money WHERE job_id=$1',[j.id])).rowCount)return stop('Money recorded: resolve the job before cancellation',409)
    await db.query(`UPDATE weave_stability_jobs SET status=$2, updated_at=now(),
      evidence=CASE WHEN $3='submit' THEN $4 ELSE evidence END,
      review_note=CASE WHEN $3 IN ('complete','return','cancel') THEN $4 ELSE review_note END,
      completed_at=CASE WHEN $3='complete' THEN now() ELSE completed_at END WHERE id=$1`,[j.id,t.to,b.action,note])
    await event(j.id,b.action,note||t.to)
    if(admin)await notify(j.agent_id,'Job update · '+j.title,'Status: '+t.to+'. Open your job record.','/agent/job-pickups')
    else await notify(j.creator_id,'Stability job · '+j.title,'Agent status: '+t.to+'. Open the Administrations job desk.','/admin/job-pickups')
   }
   await db.query('UPDATE weave_stability_jobs SET updated_at=now() WHERE id=$1',[j.id])
   await db.query('COMMIT');return reply({success:true})
  }catch(e:any){await db.query('ROLLBACK');if(e?.code==='23505')return reply({error:'That payment reference is already recorded'},409);throw e}
  finally{db.release()}
 }catch(e){console.error('[stability jobs] write',e);return reply({error:'Unable to record job action'},500)}
}
