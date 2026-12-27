export const RECOVERY_EXPECTED_CHECKS=[
  ['app','Application response'],
  ['database','Database connection'],
  ['echo-history','Echo conversation storage'],
  ['echo-operations','Echo operational records'],
  ['flame-usage','Flame usage records'],
  ['eight-history','Eight conversation storage'],
  ['river-history','River conversation storage'],
  ['work-alerts','Hope and Stability alerts'],
  ['wallet-history','Wallet balance and financial history'],
  ['wallet-checkout','Paystack checkout records'],
  ['withdrawals','Withdrawal request records'],
  ['receipts','Weave receipts'],
  ['file-folder-entry','Private File Folder entrance (all tiers)'],
  ['customer-door','Customer Door orders and settlements'],
  ['legion-lifecycle','Legion applications and employment'],
  ['training','Private training worker (optional)'],
] as const

const statuses=['passed','failed','unavailable','unknown'] as const
type Status=typeof statuses[number]
export type RecoveryCheck={id:string;label:string;status:Status;detail:string}
export type RecoverySnapshot={observedAt:string;activeRelease:string|null;checks:RecoveryCheck[]}

export function recoverySnapshot(payload:unknown):RecoverySnapshot|null{
  if(!payload||typeof payload!=='object')return null
  const input=payload as Record<string,unknown>
  if(typeof input.observedAt!=='string'||!Number.isFinite(Date.parse(input.observedAt))||!Array.isArray(input.checks))return null
  const reported=input.checks.filter(c=>c&&typeof c==='object')
  const checks=RECOVERY_EXPECTED_CHECKS.map(([id,label]):RecoveryCheck=>{
    const candidates=reported.filter(c=>c.id===id)
    const record=candidates.length===1?candidates[0]:null
    if(!record||!statuses.includes(record.status)||typeof record.detail!=='string'||!record.detail.trim())
      return {id,label,status:'unknown',detail:'This check did not return an unambiguous result.'}
    return {id,label,status:record.status,detail:record.detail.slice(0,300)}
  })
  return {observedAt:input.observedAt,checks,activeRelease:typeof input.activeRelease==='string'&&/^[a-f0-9]{40}$/i.test(input.activeRelease)?input.activeRelease:null}
}
