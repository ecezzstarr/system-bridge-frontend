import { displayMonetaryWording } from './flame-coin'

/** Current public names. Historical database keys and transaction values are separate. */
export function normalizeWeaveWording(text: string): string {
  return displayMonetaryWording(text
    .replace(/\bAdministration[’']s\b/g, 'Administrations’')
    .replace(/\bAdministration\b/g, 'Administrations')
    .replace(/\bADMINISTRATION\b/g, 'ADMINISTRATIONS')
    .replace(/\bBridge Radiance\b/g, 'Bridge of Radiance')
    .replace(/\bBRIDGE RADIANCE\b/g, 'BRIDGE OF RADIANCE')
  )
}
