/** A presentation projection of an already-authorized station, not an
 * independent entitlement or transaction engine. */
export type MachineForm = 'network'|'logistics'|'ledger'|'console'|'media'|'cycle'|'gateway'|'assembly'|'flame'|'records'
export type OperatingStation = {
  id: string
  name: string
  description: string
  form: MachineForm
  note?: string
  href?: string
  color?: string
}

const workshopForms: Record<string,MachineForm> = {
  '/weave/market/prospects':'network',
  '/bridger/my-prospects':'records',
  '/bridger/bridge-ai':'flame',
  '/distribution-studio':'media',
  '/referrals':'network',
  '/agent/outlet-training':'console',
  '/agent/work':'assembly',
  '/weave/reach-delivery':'logistics',
  '/agent/distribution':'logistics',
  '/agent/commissions':'ledger',
  '/client/system-switch':'gateway',
  '/market':'gateway',
  '/admin/job-publishing':'network',
  '/admin/control-center':'console',
  '/admin/orders':'ledger',
  '/admin/loop-workshop':'cycle',
}
export function workshopMachineForm(href:string):MachineForm {
  return workshopForms[href.split(/[?#]/,1)[0]]??'console'
}

export const FLAME_MACHINE_COLORS = {eight:'#e5b955',echo:'#54c8d7',river:'#6dd7b8'} as const
