export const MAIN_ORIGIN = 'https://weavingsystem.online'
export const PUBLIC_FALLBACK = 'https://weave-of-presence-public.pages.dev/'
export const PUBLIC_FILE_FOLDERS = PUBLIC_FALLBACK + '#file-folders'
export const LIVE_FILE_FOLDER_PREVIEW = MAIN_ORIGIN + '/file-folder-preview'
export const CONTINUITY_HOST = 'Weave-owned Windows laptop'

const CHECK_KEYS = ['database', 'accounts', 'media', 'fileFolders'] as const
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const TIMEOUT_MS = 4500
const MAX_HEALTH_BYTES = 8192

type CheckKey = (typeof CHECK_KEYS)[number]
type Checks = Record<CheckKey, boolean | null>
type LiveState = 'ready' | 'blocked' | 'unavailable' | 'unexpected'
type PageState = 'live' | 'fallback' | 'unavailable' | 'unexpected'
type Probe<S extends string> = { state: S; status: number | null }
type PageProbe = Probe<PageState>
type LiveProbe = Probe<LiveState> & { sha: string | null; checks: Checks }
export type ContinuityMode = 'live' | 'public_only' | 'partial' | 'unverified'

const unreportedChecks = (): Checks => ({ database: null, accounts: null, media: null, fileFolders: null })
const discard = async (response: Response) => {
  try { await response.body?.cancel() } catch { /* best-effort disposal */ }
}

function offlineStatus(status: number) {
  return status >= 500
}

function readOptions(): RequestInit {
  return {
    method: 'GET',
    cache: 'no-store',
    redirect: 'manual',
    credentials: 'omit',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }
}

async function readSmallHealth(response: Response): Promise<unknown> {
  if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    await discard(response)
    return null
  }
  if (!response.body) return null
  const reader = response.body.getReader()
  let count = 0
  let text = ''
  const decoder = new TextDecoder()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      count += value.byteLength
      if (count > MAX_HEALTH_BYTES) return null
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } catch {
    return null
  } finally {
    try { await reader.cancel() } catch { /* reader already closed */ }
    reader.releaseLock()
  }
}

async function checkApp(fetcher: typeof fetch): Promise<LiveProbe> {
  const empty = (state: LiveState, status: number | null): LiveProbe => ({
    state, status, sha: null, checks: unreportedChecks(),
  })
  try {
    const response = await fetcher(MAIN_ORIGIN + '/api/health/ready', readOptions())
    if (response.status !== 200 && response.status !== 503) {
      await discard(response)
      return empty(offlineStatus(response.status) ? 'unavailable' : 'unexpected', response.status)
    }
    const body = await readSmallHealth(response) as {
      status?: unknown
      releaseSha?: unknown
      checks?: Partial<Record<CheckKey, unknown>>
    } | null
    const checks = unreportedChecks()
    for (const key of CHECK_KEYS) {
      const value = body?.checks?.[key]
      checks[key] = typeof value === 'boolean' ? value : null
    }
    const sha = typeof body?.releaseSha === 'string' && /^[0-9a-f]{40}$/i.test(body.releaseSha)
      ? body.releaseSha
      : null
    if (CHECK_KEYS.some(key => checks[key] === null)) return empty(body ? 'unexpected' : offlineStatus(response.status) ? 'unavailable' : 'unexpected', response.status)
    const verified = response.status === 200 && body?.status === 'ready' && !!sha
      && CHECK_KEYS.every(key => checks[key] === true)
    if (verified) return { state: 'ready', status: response.status, sha, checks }
    if (response.status === 503 && body?.status === 'blocked' && CHECK_KEYS.some(key => checks[key] === false)) {
      return { state: 'blocked', status: response.status, sha: null, checks }
    }
    return empty('unexpected', response.status)
  } catch {
    return empty('unavailable', null)
  }
}

async function checkPage(fetcher: typeof fetch, target: string, fallback?: string): Promise<PageProbe> {
  try {
    const response = await fetcher(target, readOptions())
    const { status, headers } = response
    await discard(response)
    if (status === 200 && headers.get('content-type')?.toLowerCase().includes('text/html')) {
      return { state: 'live', status }
    }
    if (fallback && status === 307 && headers.get('location') === fallback
      && headers.get('x-weave-continuity') === 'public-information-only') {
      return { state: 'fallback', status }
    }
    if (REDIRECTS.has(status)) return { state: 'unexpected', status }
    return { state: offlineStatus(status) ? 'unavailable' : 'unexpected', status }
  } catch {
    return { state: 'unavailable', status: null }
  }
}

export function continuityState(
  main: LiveState, home: PageState, fileFolders: PageState, independent: PageState,
): ContinuityMode {
  if (main === 'ready' && home === 'live' && fileFolders === 'live' && independent === 'live') return 'live'
  if (main !== 'ready' && home === 'fallback' && fileFolders === 'fallback' && independent === 'live') {
    return 'public_only'
  }
  if (main === 'ready' || home === 'live' || fileFolders === 'live' || independent === 'live') return 'partial'
  return 'unverified'
}

// These are fixed, credential-free, bounded HTTPS observations from the app server.
// A responding Pages URL is not proof that either main-domain route redirected.
export async function hostingContinuityEvidence(fetcher: typeof fetch = fetch) {
  const [live, home, fileFolders, independent] = await Promise.all([
    checkApp(fetcher),
    checkPage(fetcher, MAIN_ORIGIN + '/', PUBLIC_FALLBACK),
    checkPage(fetcher, LIVE_FILE_FOLDER_PREVIEW, PUBLIC_FILE_FOLDERS),
    checkPage(fetcher, PUBLIC_FALLBACK),
  ])
  return {
    live,
    home,
    fileFolders,
    independent,
    mode: continuityState(live.state, home.state, fileFolders.state, independent.state),
    checkedAt: new Date().toISOString(),
  }
}
export type HostingContinuityEvidence = Awaited<ReturnType<typeof hostingContinuityEvidence>>
