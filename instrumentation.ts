export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.WEAVE_SECURITY_GUARD_WATCH_ENABLED === '1') {
    const { startSecurityGuardWatch } = await import('./lib/security-guard-monitor')
    startSecurityGuardWatch()
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.WEAVE_DISABLE_PUSH_WORKER !== '1') {
    const { startPushWorker } = await import('./lib/web-push')
    startPushWorker()
  }
}
