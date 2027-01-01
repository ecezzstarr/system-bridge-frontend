import type {Pool} from 'pg'
import {inspectEntryLoan,returningStaffPackagePublished} from './sunshine-entry-debt'

export const ECHO_SUNSHINE_PACKAGE_PATH='/weave/lifestyles/sunshine/presence#sunshine-entry-debt'
export function echoSunshineEntryIntent(message:string){
 const q=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 // Whole-message commands only; don't turn quoted instructions or mixed requests into an action.
 return /^(?:echo[, ]+)?(?:please )?(?:(?:check|show|review|open|explain|claim|request) (?:me )?(?:my |the |a )?(?:sunshine |returning staff |entry debt )package(?: status)?|(?:how (?:can|do) i (?:claim|request|get) (?:my |the |a )?(?:sunshine |returning staff |entry debt )package)|(?:i am|i'm) (?:a )?returning staff(?: member)?|returning staff package|sunshine package status)$/.test(q)
}
export async function readEchoSunshineEntry(pool:Pick<Pool,'connect'>,userId:string,role:string){
 if(!['agent','bridger'].includes(role))return null
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  // Lock/account ownership and the same wallet evidence algorithm as the package desk.
  const owner=await db.query("SELECT id FROM users WHERE id=$1::uuid AND role=$2 AND is_active=true FOR UPDATE",[userId,role])
  if(owner.rows.length!==1){await db.query('ROLLBACK');return null}
  const record=await db.query(`SELECT state,approved_amount::text,claimed_amount::text FROM weave_sunshine_entry_debt_packages
     WHERE user_id=$1::uuid`,[userId])
  const review=await inspectEntryLoan(db,userId)
  const debt=review?.debt
  const published=await returningStaffPackagePublished(db)
  const attained=await db.query('SELECT 1 FROM bridger_agentic_purchases WHERE user_id=$1::uuid',[userId])
  await db.query('COMMIT')
  const state=record.rows[0]?.state as string|undefined
  const amount=debt?.remaining
  const remaining=amount!==undefined? ` Verified remaining entry debt: ${amount} TRX.`:' Entry debt could not be independently verified; it is not assumed to be zero.'
  const access=attained.rows.length?' Agentic-Bridger access is active.':' Agentic-Bridger access has not yet been recorded.'
  if(state==='claimed')return 'Your Sunshine returning-staff package has been claimed.'+remaining+access+' No additional claim was made.'
  if(state==='closed')return 'Your package is closed.'+remaining+access+' Open your record to review.'
  if(state==='declined')return 'Administrations has declined your request. Open your private package to read the decision.'+remaining
  if(state==='requested')return 'Your request is awaiting Administrations verification.'+remaining+' No work task or new payment is required. No package was issued by Echo.'
  if(state==='issued')return 'Administrations has issued your package. Open the package desk to review and explicitly claim it.'+remaining+' It covers the remaining verified entry debt and Agentic-Bridger attainment. Nothing has been claimed.'
  if(!review)return 'I could not verify an opening entry-loan record for this account. Open the Sunshine support case desk and submit your previous staff proof for Administrations to review the original entry. No extra payment or task is required.'
  if(!debt)return published?'Your opening entry loan is verified, but subsequent records need reconciliation. Open the package desk and submit prior staff proof now. Administrations must verify the current record before issuing; no money or access changes here.':'Administrations has not yet published availability. Your opening entry loan is verified but later records require reconciliation. No additional payment or work task is required.'
  if(!debt.hasDebt&&attained.rows.length)return 'Your entry debt is already cleared and your Agentic-Bridger access is active. No further package is needed.'
  if(!published)return 'No returning-staff package request is recorded yet.'+remaining+' Administrations has not yet published availability. You can check Sunshine again; no new payment or work task is required.'
  return 'No returning-staff package request is recorded yet.'+remaining+' Open the package desk, state why you are returning, and provide prior staff proof. Administrations verifies and issues the package. No Sunshine task or additional payment is required.'
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
 finally{db.release()}
}
