const UNCONFIRMED = 'Weave could not confirm receipt of your File Folder submission. The checkout server may be offline or under maintenance. Retry the original transaction hash when it reconnects.'

/** The laptop's edge can return HTML (e.g. tunnel 1033), not app JSON.
 * Do not parse an outage page as a receipt, display its contents, or replay the payment. */
export async function readFileFolderCheckoutResponse(response: Response): Promise<any> {
  if (response.redirected || !/^(?:application\/json|application\/[^;]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) {
    throw new Error(UNCONFIRMED)
  }
  let body: any
  try { body = await response.json() } catch { throw new Error(UNCONFIRMED) }
  if (!body || typeof body !== 'object') throw new Error(UNCONFIRMED)
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error.slice(0, 500) : UNCONFIRMED)
  if (body.success !== true) throw new Error(UNCONFIRMED)
  return body
}
