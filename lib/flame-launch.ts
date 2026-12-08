export const FLAME_LAUNCH_PATH = '/flame/launch'
export const launchRoles = ['bridger','client','agent','admin']
export const launchId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export type LaunchRole = 'bridger'|'client'|'agent'|'admin'
export type LaunchState = 'draft'|'shared'|'submitted'|'reviewing'|'approved'|'changes_requested'|'closed'
export function launchIntent(message:string) {
  const q=message.trim().toLowerCase().replace(/[.!?]+$/,'')
  return /^(?:(?:open|check|resume|show|start)(?: my| the)? )?(?:customer door launch|launch case)(?: status)?$/.test(q)
    || /^(?:please )?(?:prepare|draft|make)(?: me)? a (?:tiktok|launch|social) post for (?:this|my|the|a) customer door$/.test(q)
}
