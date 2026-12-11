export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.WEAVE_DISABLE_PUSH_WORKER !== '1') {
    const { startPushWorker } = await import('./lib/web-push')
    startPushWorker()
  }
}
