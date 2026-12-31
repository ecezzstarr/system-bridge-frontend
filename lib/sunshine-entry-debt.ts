import type {PoolClient} from 'pg'

// Publication opens the application desk, not an individual financial entitlement.
export async function returningStaffPackagePublished(db:Pick<PoolClient,'query'>) {
  const result=await db.query("SELECT package_key FROM weave_sunshine_returning_staff_publication WHERE package_key='returning_staff'")
  return result.rows.length===1
}

// Only a fully reconciled initial entry-loan debt can be relieved. Other negative
// balances are not an entitlement. All callers hold the user's primary wallet lock.
export async function currentEntryDebt(db:PoolClient,userId:string) {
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
  let balance=opening
  for(const row of rows.slice(1)){
    const before=units(row.balance_before),after=units(row.balance_after),amount=units(row.amount)
    // Any later debit or incomplete/non-TRX movement requires separate reconciliation.
    if(row.currency!=='TRX'||before!==balance||after===null||amount===null||amount<=BigInt(0)||after-before!==amount)return null
    balance=after
  }
  if(units(wallet.balance)!==balance)return null
  const debt=balance<BigInt(0)?-balance:BigInt(0)
  return {walletId:wallet.id as string,originalLedgerId:first.id as string,remaining:(debt/BigInt(1000000)).toString()+'.'+(debt%BigInt(1000000)).toString().padStart(6,'0'),hasDebt:debt>BigInt(0)}
}
