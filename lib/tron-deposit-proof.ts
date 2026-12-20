import { WORLD_RULES } from '@/lib/world/constants'

/** Accept only a confirmed, successful native TRX transfer to the Company wallet. */
export function matchesNativeTrxTransfer(data: any, hash: string, recipientHex: string, amountTrx: number): boolean {
  const contracts = data?.raw_data?.contract
  const expectedSun = Math.round(amountTrx * 1_000_000)
  if (String(data?.txID || '').toLowerCase() !== hash || data?.ret?.length !== 1 ||
      data.ret[0]?.contractRet !== 'SUCCESS' || !Array.isArray(contracts) || contracts.length !== 1 ||
      !Number.isSafeInteger(expectedSun) || expectedSun <= 0) return false
  const contract = contracts[0]
  const value = contract?.parameter?.value
  return contract?.type === 'TransferContract' &&
    String(value?.to_address || '').toLowerCase() === recipientHex.toLowerCase() &&
    /^41[0-9a-f]{40}$/i.test(String(value?.owner_address || '')) &&
    typeof value?.amount === 'number' && value.amount === expectedSun
}

export async function verifyConfirmedTrxDeposit(hash: string, amount: number) {
  const { TronWeb } = await import('tronweb')
  const company = WORLD_RULES.COMPANY_TRX_WALLET
  if (!TronWeb.isAddress(company)) throw new Error('Company TRX wallet configuration is invalid')
  const recipientHex = TronWeb.address.toHex(company)
  const apiKey = process.env.TRONGRID_API_KEY
  const response = await fetch('https://api.trongrid.io/walletsolidity/gettransactionbyid', {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...(apiKey ? {'TRON-PRO-API-KEY':apiKey} : {}) },
    body: JSON.stringify({ value: hash, visible: false }),
  })
  if (!response.ok) throw new Error('TRON confirmation service is unavailable; no wallet credit applied')
  if (!matchesNativeTrxTransfer(await response.json(), hash, recipientHex, amount))
    throw new Error('Confirmed native TRX transfer to the Company wallet for this exact amount was not found')
}
