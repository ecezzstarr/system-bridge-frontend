import type { FileFolderUsdtQuote } from './file-folder-usdt-quote'
export const USDT_TRC20_CONTRACT='TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
const transferTopic='ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
export function matchesConfirmedUsdtTransfer(data:any,hash:string,recipientHex:string,contractHex:string,quote:FileFolderUsdtQuote):boolean {
  if(!/^[a-f0-9]{64}$/.test(hash)||String(data?.id||'').toLowerCase()!==hash||data?.result==='FAILED'||
    data?.receipt?.result!=='SUCCESS'||!Number.isSafeInteger(data?.blockTimeStamp)||data.blockTimeStamp<quote.issuedAt||data.blockTimeStamp>quote.expiresAt||
    !/^41[0-9a-f]{40}$/i.test(recipientHex)||!/^41[0-9a-f]{40}$/i.test(contractHex)||!Array.isArray(data.log))return false
  const expected=Math.round(quote.amountUsdt*1e6)
  if(!Number.isSafeInteger(expected)||expected<=0)return false
  const matching=data.log.filter((log:any)=>String(log?.address||'').toLowerCase()===contractHex.slice(2).toLowerCase()&&
    Array.isArray(log.topics)&&log.topics.length===3&&String(log.topics[0]).toLowerCase()===transferTopic&&
    /^0{24}[0-9a-f]{40}$/i.test(String(log.topics[1]))&&
    String(log.topics[2]).toLowerCase()==='0'.repeat(24)+recipientHex.slice(2).toLowerCase()&&/^[0-9a-f]{64}$/i.test(String(log.data)))
  return matching.length===1&&BigInt('0x'+matching[0].data)===BigInt(expected)
}
export async function verifyConfirmedFileFolderUsdt(hash:string,quote:FileFolderUsdtQuote){
  const {TronWeb}=await import('tronweb')
  if(!TronWeb.isAddress(quote.recipient))throw Error('Invalid receiving address')
  const key=process.env.TRONGRID_API_KEY
  const response=await fetch('https://api.trongrid.io/walletsolidity/gettransactioninfobyid',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(key?{'TRON-PRO-API-KEY':key}:{})},body:JSON.stringify({value:hash})})
  if(!response.ok||!matchesConfirmedUsdtTransfer(await response.json(),hash,TronWeb.address.toHex(quote.recipient),TronWeb.address.toHex(USDT_TRC20_CONTRACT),quote))throw Error('A solidified exact USDT TRC-20 transfer within the original quote was not found. Keep the proof pending for Forensics; do not pay again.')
}
