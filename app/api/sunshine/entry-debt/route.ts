import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {currentEntryDebt,inspectEntryLoan,returningStaffPackagePublished} from '@/lib/sunshine-entry-debt'

export const dynamic='force-dynamic'
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization, Cookie'}})
const staff=(role:string)=>['agent','bridger'].includes(role)
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const link='/weave/lifestyles/sunshine/presence#sunshine-entry-debt'
const publicFields='id,reason,evidence_reference,state,requested_amount::text,approved_amount::text,claimed_amount::text,reviewer_note,created_at,updated_at'

export async function GET(request:NextRequest){
  const actor=await getAuthUser(request)
  if(!actor)return json({error:'Sign in to Sunshine.'},401)
  try {
    if(actor.role==='admin'){
      const rows=await getPool().query(`SELECT p.id,p.reason,p.evidence_reference,p.state,p.requested_amount::text,p.approved_amount::text,p.claimed_amount::text,p.reviewer_note,p.created_at,p.updated_at,u.name,u.role
        FROM weave_sunshine_entry_debt_packages p JOIN users u ON u.id=p.user_id
        WHERE u.is_active=true AND u.role IN ('agent','bridger')
        ORDER BY CASE p.state WHEN 'requested' THEN 0 WHEN 'issued' THEN 1 ELSE 2 END,p.updated_at DESC,p.id LIMIT 100`)
      return json({packages:rows.rows,published:await returningStaffPackagePublished(getPool())})
    }
    if(!staff(actor.role))return json({error:'Staff entry debt only.'},403)
    const db=await getPool().connect()
    try{
      await db.query('BEGIN')
      const record=await db.query(`SELECT ${publicFields} FROM weave_sunshine_entry_debt_packages WHERE user_id=$1::uuid`,[actor.id])
      const review=await inspectEntryLoan(db,actor.id)
      const debt=review?.debt
      const published=await returningStaffPackagePublished(db)
      const attained=await db.query('SELECT 1 FROM bridger_agentic_purchases WHERE user_id=$1::uuid',[actor.id])
      const canRequest=Boolean(published&&review&&!(debt&&!debt.hasDebt&&attained.rows.length))
      await db.query('COMMIT')
      return json({packages:record.rows,published,canRequest,loanReview:review?(debt?'reconciled':'needs_reconciliation'):'unverified',debt:debt?{remaining:debt.remaining,hasDebt:debt.hasDebt}:null})
    }catch(err){await db.query('ROLLBACK');throw err}finally{db.release()}
  }catch{return json({error:'Entry-debt package records are unavailable. No debt was changed.'},503)}
}

export async function POST(request:NextRequest){
  const actor=await getAuthUser(request)
  if(!actor)return json({error:'Sign in to Sunshine.'},401)
  const body=await request.json().catch(()=>null)
  const action=body?.action
  if(!['publish','request','issue','decline','claim'].includes(action))return json({error:'Choose a package action.'},422)
  const administering=action==='publish'||action==='issue'||action==='decline'
  if(administering?actor.role!=='admin':!staff(actor.role))return json({error:'This position cannot perform that action.'},403)
  const reason=typeof body.reason==='string'?body.reason.trim():''
  const evidence=typeof body.evidenceReference==='string'?body.evidenceReference.trim():''
  const note=typeof body.note==='string'?body.note.trim():''
  if(action==='request'&&(reason.length<12||reason.length>1200||evidence.length<6||evidence.length>240))return json({error:'State your reason (12–1,200 characters) and prior staff evidence reference (6–240 characters).'},422)
  if(action!=='request'&&action!=='publish'&&!(typeof body.id==='string'&&uuid.test(body.id)))return json({error:'Choose a valid package.'},422)
  if((action==='issue'||action==='decline')&&(note.length<12||note.length>1200))return json({error:'Record the review reason (12–1,200 characters).'},422)
  if(action==='publish'&&body.confirmPublication!==true)return json({error:'Confirm availability publication to staff. Individual approval remains required.'},422)
  if(action==='issue'&&body.confirmVerifiedReturningStaff!==true)return json({error:'Verify the previous staff record and authorize entry-debt relief.'},422)
  if(action==='claim'&&body.confirmClaim!==true)return json({error:'Confirm the debt-relief claim.'},422)
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    const fail=async(message:string,status=409)=>{await db.query('ROLLBACK');return json({error:message},status)}
    const users=await db.query('SELECT id,role FROM users WHERE id=$1::uuid AND is_active=true FOR UPDATE',[actor.id])
    if(users.rows[0]?.role!==actor.role)return await fail('Your position changed. Sign in again.',403)
    if(action==='publish'){
      // Only one Administration publication. All subsequent staff can find the opportunity
      // in Sunshine; the one-time generic notice is not an approval.
      const result=await db.query(`INSERT INTO weave_sunshine_returning_staff_publication(package_key,published_by)
        VALUES('returning_staff',$1::uuid) ON CONFLICT(package_key) DO NOTHING RETURNING package_key`,[actor.id])
      if(!result.rows.length){await db.query('COMMIT');return json({alreadyRecorded:true,published:true})}
      await db.query(`INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
        SELECT id,'department_entry','Sunshine · Returning staff package available','Returning through an entry loan? Open Sunshine to request the staff package with prior participation proof. Administrations must verify and issue it individually. No task or new payment is required.','Sunshine',$1
        FROM users WHERE role IN ('agent','bridger') AND is_active=true`,[link])
      await db.query('COMMIT');return json({success:true,published:true},201)
    }
    if(action==='request'){
      if(!await returningStaffPackagePublished(db)){
        const recorded=await db.query('SELECT 1 FROM weave_sunshine_entry_debt_packages WHERE user_id=$1::uuid',[actor.id])
        if(recorded.rows.length){await db.query('COMMIT');return json({alreadyRecorded:true})}
        return await fail('Administrations has not yet published returning-staff package availability.')
      }
      const existingRequest=await db.query('SELECT 1 FROM weave_sunshine_entry_debt_packages WHERE user_id=$1::uuid',[actor.id])
      if(existingRequest.rows.length){await db.query('COMMIT');return json({alreadyRecorded:true})}
      const review=await inspectEntryLoan(db,actor.id)
      if(!review)return await fail('No independently verified opening entry-loan record was found. Submit your previous staff proof through the Sunshine support case desk so Administrations can review the original record.')
      const debt=review.debt
      const existing=await db.query('SELECT user_id FROM bridger_agentic_purchases WHERE user_id=$1::uuid',[actor.id])
      if(debt&&!debt.hasDebt&&existing.rows.length)return await fail('Your entry debt is cleared and your Agentic-Bridger attainment is already active.')
      // A verified opening principal is a ceiling for an intake, not a current
      // balance. An unmatched later movement never becomes a financial grant.
      // Issue and claim independently recheck currentEntryDebt under locks.
      const ceiling=debt?.remaining??review.loan.principal
      const result=await db.query(`INSERT INTO weave_sunshine_entry_debt_packages(user_id,original_ledger_id,reason,evidence_reference,requested_amount)
        VALUES($1::uuid,$2::uuid,$3,$4,$5::numeric) ON CONFLICT(user_id) DO NOTHING RETURNING id`,[actor.id,review.loan.originalLedgerId,reason,evidence,ceiling])
      if(!result.rows.length){await db.query('COMMIT');return json({alreadyRecorded:true})}
      await db.query(`INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
        SELECT id,'department_entry','Sunshine · Entry debt support requested','A staff member requested returning-staff review. Verify the original loan, current records and previous participation in the private desk before issuing any package.','Sunshine',$1
        FROM users WHERE role='admin' AND is_active=true`,[link])
      await db.query('COMMIT');return json({success:true,needsReconciliation:!debt},201)
    }
    // Lock the same user before wallet or package to serialize request, review and claim.
    // No private reason or package details are returned to anyone other than its owner and A Time.
    const target=await db.query(`SELECT user_id FROM weave_sunshine_entry_debt_packages WHERE id=$1::uuid
      AND ($2::boolean OR user_id=$3::uuid)`,[body.id,administering,actor.id])
    if(!target.rows.length)return await fail('Package not found.',404)
    const owner=target.rows[0].user_id
    const ownerRecord=await db.query("SELECT id FROM users WHERE id=$1::uuid AND is_active=true AND role IN ('agent','bridger') FOR UPDATE",[owner])
    if(!ownerRecord.rows.length)return await fail('Staff account is inactive.')
    const record=await db.query('SELECT * FROM weave_sunshine_entry_debt_packages WHERE id=$1::uuid FOR UPDATE',[body.id])
    const pkg=record.rows[0]
    if(action==='claim'&&['claimed','closed'].includes(pkg.state)){await db.query('COMMIT');return json({alreadyRecorded:true,state:pkg.state})}
    if(action==='issue'||action==='decline'){
      if(pkg.state!=='requested')return await fail('This request has already been reviewed.')
      if(action==='decline'){
        await db.query("UPDATE weave_sunshine_entry_debt_packages SET state='declined',reviewer_id=$2::uuid,reviewer_note=$3,updated_at=now() WHERE id=$1::uuid",[pkg.id,actor.id,note])
      }else{
        const debt=await currentEntryDebt(db,owner)
        if(!debt||debt.originalLedgerId!==pkg.original_ledger_id)return await fail('Reconcile the staff member’s original entry loan and subsequent movements before issuing. This request remains awaiting review.')
        await db.query("UPDATE weave_sunshine_entry_debt_packages SET state='issued',approved_amount=LEAST($2::numeric,requested_amount),reviewer_id=$3::uuid,reviewer_note=$4,issued_at=now(),updated_at=now() WHERE id=$1::uuid",[pkg.id,debt.remaining,actor.id,note])
      }
      await db.query("INSERT INTO notifications(user_id,type,title,content,from_user_name,link) VALUES($1::uuid,'department_entry',$2,$3,'Sunshine',$4)",[owner,action==='issue'?'Sunshine · Package ready to claim':'Sunshine · Request reviewed',action==='issue'?'Your approved entry-debt package is ready. Open Sunshine to claim it.':'Open Sunshine to read the Administrations decision.',link])
      await db.query('COMMIT');return json({success:true})
    }
    if(pkg.state!=='issued')return await fail('Administrations must issue the package before you claim.')
    const debt=await currentEntryDebt(db,owner)
    if(!debt||debt.originalLedgerId!==pkg.original_ledger_id)return await fail('Your entry debt needs reconciliation before claiming.')
    let settlementId:string|null=null, amount='0'
    if(debt.hasDebt&&Number(pkg.approved_amount)>0){
      // Debt relief is capped at the verified outstanding amount, never a spendable bonus.
      const wallet=await db.query(`UPDATE wallets SET balance_trx=balance_trx+LEAST($2::numeric,-balance_trx),updated_at=now()
        WHERE id=$1::uuid AND balance_trx<0 AND -balance_trx=$3::numeric
        RETURNING balance_trx::text AS after`,[debt.walletId,pkg.approved_amount,debt.remaining])
      const after=wallet.rows[0]?.after
      if(wallet.rows.length!==1||typeof after!=='string')throw Error('Wallet changed')
      const ledger=await db.query(`INSERT INTO ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after,description,metadata)
        VALUES($1::uuid,'credit',LEAST($2::numeric,$3::numeric),'TRX',-$3::numeric,$4::numeric,
        'Sunshine · Entry-loan debt relief',jsonb_build_object('source','sunshine_entry_debt_relief','package_id',$5::text,'original_ledger_id',$6::text,'authorized_by',$7::text,'wallet_changed',true))
        RETURNING id,amount::text`,[owner,pkg.approved_amount,debt.remaining,after,pkg.id,pkg.original_ledger_id,pkg.reviewer_id])
      settlementId=ledger.rows[0].id;amount=ledger.rows[0].amount
    }
    // Use the existing permanent Agentic attainment gate, without inventing a payment.
    // A pre-existing paid attainment is preserved. The user row lock also serializes the ordinary purchase route.
    await db.query(`INSERT INTO bridger_agentic_purchases(user_id,paid_flame_coin,acquisition_source,sunshine_package_id)
      VALUES($1::uuid,0,'sunshine_returning_staff',$2::uuid) ON CONFLICT(user_id) DO NOTHING`,[owner,pkg.id])
    const entitlement=await db.query('SELECT receipt_reference FROM bridger_agentic_purchases WHERE user_id=$1::uuid',[owner])
    if(entitlement.rows.length!==1)throw Error('Agentic attainment not recorded')
    await db.query("UPDATE weave_sunshine_entry_debt_packages SET state='claimed',claimed_amount=$2::numeric,settlement_ledger_id=$3::uuid,attainment_reference=$4::uuid,claimed_at=now(),updated_at=now() WHERE id=$1::uuid",[pkg.id,amount,settlementId,entitlement.rows[0].receipt_reference])
    await db.query("INSERT INTO notifications(user_id,type,title,content,from_user_name,link) VALUES($1::uuid,'department_entry','Sunshine · Entry debt relief recorded','Your claimed package covers verified remaining entry debt and Agentic-Bridger attainment. This is not a withdrawable payment.','Sunshine',$2)",[owner,link])
    await db.query('COMMIT');return json({success:true,state:'claimed'})
  }catch{await db.query('ROLLBACK').catch(()=>{});return json({error:'Package change could not be verified. Refresh before retrying.'},503)}
  finally{db.release()}
}
