/** Normalize common wallet copy formats, without fetching or verifying a payment. */
export function normalizeFileFolderTrxReference(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 512) return null
  const raw = input.trim()
  const plain = raw.replace(/^(?:transaction\s*(?:hash|id)|tx\s*(?:hash|id)|txid)\s*:\s*/i, '')
    .replace(/^0x/i, '').replace(/[\s\u200B\uFEFF]/g, '')
  if (/^[0-9a-f]{64}$/i.test(plain)) return plain.toLowerCase()
  // Accept a copied TRONSCAN transaction link, not arbitrary reference IDs or URLs.
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !['tronscan.org', 'www.tronscan.org'].includes(url.hostname.toLowerCase())) return null
    const path = url.hash ? url.hash.slice(1) : url.pathname
    const match = /^\/transaction\/(?:0x)?([a-f0-9]{64})\/?(?:\?[^#]*)?$/i.exec(path)
    return match?.[1].toLowerCase() ?? null
  } catch {
    return null
  }
}
