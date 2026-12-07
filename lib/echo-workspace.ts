// One operator in the workspace. Existing conversation routes, account storage,
// usage and workshop authorization remain the backing systems.
export const ECHO_WORKSPACE_OPEN = 'weave:echo-workspace-open'

export function openEchoInWorkspace():boolean {
  if(typeof window==='undefined'||!document.querySelector('[data-weave-echo-workspace="inline"], [data-flame-primary-workspace]'))return false
  window.dispatchEvent(new Event(ECHO_WORKSPACE_OPEN))
  return true
}
