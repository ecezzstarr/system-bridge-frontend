import type {PoolClient} from 'pg'

// Publication opens the application desk, not an individual financial entitlement.
export async function returningStaffPackagePublished(db:Pick<PoolClient,'query'>) {
  const result=await db.query("SELECT package_key FROM weave_sunshine_returning_staff_publication WHERE package_key='returning_staff'")
  return result.rows.length===1
}

// Opening-loan evidence is enough to request human review, not to issue relief.
// The exact current wallet/ledger reconciliation remains mandatory for issue and claim.
// Callers are inside the existing transaction; the primary wallet stays locked.
export async function inspectEntryLoan(db:PoolClient,userId:string) {
  const wallets=await db.query('SELECT id,balance_trx::text AS balance FROM wallets WHERE user_id=$1::uuid AND is_primary=true FOR UPDATE',[userId])
  if(wallets.rows.length!==1)return null
  const wallet=wallets.rows[0]
  const ledger=await db.query(`SELECT id,entry_type,currency,amount::text,balance_before::text,balance_after::text,metadata
    FROM ledger_entries WHERE user_id=$1::uuid ORDER BY created_at,id LIMIT 10001`,[userId])
  const rows=ledger.rows
  if(!rows.length||rows.length>10000)return null
  // All ledger amounts are numeric(20,6). Compare integer micro-TRX, not floats.
  const units=(value:unknown):bigint|null=>{
    if(typeof value!=='string'||! /^-?\d+(?:\.\d+)?$/.test(value))return null
    const negative=value.startsWith('-'),[whole,frac='']=value.replace('-','').split('.')
    if(/[^0]/.test(frac.slice(6)))return null
    const n=BigInt(whole)*BigInt(1000000)+BigInt(frac.slice(0,6).padEnd(6,'0'));return negative?-n:n
  }
  const first=rows[0],principal=units(first.amount),opening=units(first.balance_after)
  const source=first.metadata?.source
  if(!['registration_entry_loan','opening_entry_loan_reconciliation'].includes(source)||first.entry_type!=='debit'||first.currency!=='TRX'||
      principal===null||principal<=BigInt(0)||opening!==-principal||
      (source==='registration_entry_loan'?units(first.balance_before)!==BigInt(0):first.balance_before!==null))return null
  if(!first.metadata?.used_code_id)return null
  const proof=await db.query(`SELECT id FROM departmental_codes WHERE id=$1::uuid AND used_by=$2::uuid AND status='USED'`,
    [first.metadata.used_code_id,userId])
  if(proof.rows.length!==1)return null
  const format=(n:bigint)=>(n/BigInt(1000000)).toString()+'.'+(n%BigInt(1000000)).toString().padStart(6,'0')
  const loan={originalLedgerId:first.id as string,principal:format(principal)}
  const pending={loan,debt:null}
  let balance=opening
  for(const row of rows.slice(1)){
    const before=units(row.balance_before),after=units(row.balance_after),amount=units(row.amount)
    // Any later debit or incomplete/non-TRX movement requires separate reconciliation.
    if(row.currency!=='TRX'||before!==balance||after===null||amount===null||amount<=BigInt(0)||after-before!==amount)return pending
    balance=after
  }
  if(units(wallet.balance)!==balance)return pending
  const debt=balance<BigInt(0)?-balance:BigInt(0)
  return {loan,debt:{walletId:wallet.id as string,originalLedgerId:loan.originalLedgerId,remaining:format(debt),hasDebt:debt>BigInt(0)}}
}

// Never infer a current outstanding debt from the opening amount alone.
export async function currentEntryDebt(db:PoolClient,userId:string) {
  return (await inspectEntryLoan(db,userId))?.debt??null
}
