// Public Android package candidate. Never associate the private phone runtime.
export const WEAVE_PLAY_PACKAGE = 'online.weavingsystem.app'

export function buildPlayAssociation(rawFingerprint: string | undefined) {
  const fingerprint = rawFingerprint?.trim().toUpperCase()
  // One exact app signing certificate. Reject placeholders, lists and malformed input.
  if (!fingerprint || !/^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/.test(fingerprint)) return null
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: WEAVE_PLAY_PACKAGE,
      sha256_cert_fingerprints: [fingerprint],
    },
  }]
}
