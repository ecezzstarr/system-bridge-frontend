export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15000,
) {
  const controller = new AbortController()
  const upstream = init.signal
  const relayAbort = () => controller.abort()

  if (upstream?.aborted) controller.abort()
  else upstream?.addEventListener('abort', relayAbort, { once: true })

  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted && !upstream?.aborted) {
      throw new Error('Request timed out. Check the connection and try again.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
    upstream?.removeEventListener('abort', relayAbort)
  }
}

/** Bound the headers AND body of a read; a slow stream must not hold a workroom loader. */
export async function fetchJsonWithTimeout<T = any>(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 10000,
): Promise<{ response: Response; data: T }> {
  const controller = new AbortController()
  const upstream = init.signal
  const relayAbort = () => controller.abort()
  if (upstream?.aborted) controller.abort()
  else upstream?.addEventListener('abort', relayAbort, { once: true })
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(input, { ...init, signal: controller.signal })
    const data = await response.json() as T
    return { response, data }
  } catch (error) {
    if (controller.signal.aborted && !upstream?.aborted) {
      throw new Error('This request took too long. Check your connection and retry.')
    }
    throw error
  } finally {
    clearTimeout(timer)
    upstream?.removeEventListener('abort', relayAbort)
  }
}
