import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { FILE_FOLDER_PRICING, getFileFolderTier, type FileFolderTier } from './file-folder-pricing'
import { WORLD_RULES } from './world/constants'
import { getPool } from './db'
import { usdtConflictSchemaReady } from './file-folder-usdt-conflicts'

const DURATION_MS = 15 * 60_000
const secret = () => process.env.WEAVE_FILE_FOLDER_QUOTE_SECRET || process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || ''
export type FileFolderUsdtQuote = {
  version: 1; id: string; asset: 'USDT'; network: 'TRON-TRC20'; recipient: string;
  tier: FileFolderTier; amountTrx: number; amountUsdt: number;
  issuedAt: number; expiresAt: number; bridgeCode?:string; referralExpiresAt?:number; basis: 'live' | 'fixed-plus'; rateUsdPerTrx: number | null; rateUsdPerUsdt: number | null
}
export function usdtCheckoutEnabled() {
  return process.env.WEAVE_FILE_FOLDER_USDT_ENABLED === 'true' && secret().length >= 16
}
export async function usdtCheckoutSchemaReady(db = getPool()) {
  const result = await db.query(`SELECT COUNT(*)=2 AND bool_and(has_column_privilege(a.attrelid,a.attnum,'SELECT') AND has_column_privilege(a.attrelid,a.attnum,'INSERT')) AS ready
    FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('file_folder_purchases') AND a.attnum>0 AND NOT a.attisdropped
      AND a.attname IN ('amount_usdt','payment_quote')`)
  const verifiedAt=await db.query(`SELECT COALESCE(has_column_privilege(a.attrelid,a.attnum,'UPDATE'),false) AS ready FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('file_folder_purchases') AND a.attname='payment_verified_at' AND a.attnum>0 AND NOT a.attisdropped`)
  const index=await db.query(`SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class c ON c.oid=i.indexrelid WHERE i.indrelid=to_regclass('file_folder_purchases') AND c.relname='idx_file_folder_usdt_quote_one_purchase' AND i.indisunique AND i.indisvalid) AS ready`)
  return result.rows[0]?.ready === true && verifiedAt.rows[0]?.ready===true && index.rows[0]?.ready===true && await usdtConflictSchemaReady(db)
}
export function makeUsdtQuote(amountTrx: number, tier: FileFolderTier, rates: {trxUsd:number;usdtUsd:number}|null, now=Date.now()): FileFolderUsdtQuote {
  if(!Number.isFinite(amountTrx)||Math.round(amountTrx*1e8)/1e8!==amountTrx||getFileFolderTier(amountTrx,tier)!==tier)throw Error('Invalid File Folder amount')
  const amountUsdt=tier==='plus' ? FILE_FOLDER_PRICING.plusUsdt : rates && rates.trxUsd>0 && rates.usdtUsd>0
    ? Math.ceil(amountTrx*rates.trxUsd/rates.usdtUsd*1e6)/1e6 : 0
  if(!Number.isFinite(amountUsdt)||amountUsdt<=0||!Number.isSafeInteger(Math.round(amountUsdt*1e6)))throw Error('Live USDT quote unavailable')
  return {version:1,id:randomUUID(),asset:'USDT',network:'TRON-TRC20',recipient:WORLD_RULES.COMPANY_TRX_WALLET,
    tier,amountTrx,amountUsdt,issuedAt:now,expiresAt:now+DURATION_MS,basis:tier==='plus'?'fixed-plus':'live',
    rateUsdPerTrx:tier==='plus'?null:rates!.trxUsd,rateUsdPerUsdt:tier==='plus'?null:rates!.usdtUsd}
}
export async function getFileFolderUsdtQuote(amountTrx:number,tier:FileFolderTier) {
  if(!usdtCheckoutEnabled()||!await usdtCheckoutSchemaReady())throw Error('USDT checkout is not available')
  if(!Number.isFinite(amountTrx)||Math.round(amountTrx*1e8)/1e8!==amountTrx||getFileFolderTier(amountTrx,tier)!==tier)throw Error('Invalid File Folder amount')
  if(tier==='plus')return makeUsdtQuote(amountTrx,tier,null)
  const response=await fetch('https://api.coingecko.com/api/v3/simple/price?ids=tron,tether&vs_currencies=usd&include_last_updated_at=true',{next:{revalidate:60},signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('Live USDT quote unavailable')
  const result=await response.json()
  const now=Date.now()
  for(const row of [result?.tron,result?.tether]) {
    if(!Number.isFinite(row?.usd)||row.usd<=0||!Number.isFinite(row?.last_updated_at)||now-row.last_updated_at*1000>5*60_000||row.last_updated_at*1000>now+60_000)throw Error('Fresh USD rates unavailable')
  }
  return makeUsdtQuote(amountTrx,tier,{trxUsd:result.tron.usd,usdtUsd:result.tether.usd},now)
}
function mac(payload:string){return createHmac('sha256',secret()).update('weave:file-folder-usdt:v1:'+payload).digest('base64url')}
export function signFileFolderUsdtQuote(quote:FileFolderUsdtQuote){
  if(!usdtCheckoutEnabled())throw Error('USDT checkout not enabled')
  const payload=Buffer.from(JSON.stringify(quote)).toString('base64url')
  return payload+'.'+mac(payload)
}
export function validStoredUsdtQuote(value:any):value is FileFolderUsdtQuote {
  if(!value||value.version!==1||value.asset!=='USDT'||value.network!=='TRON-TRC20'||value.recipient!==WORLD_RULES.COMPANY_TRX_WALLET||
     !/^[0-9a-f-]{36}$/.test(value.id)||getFileFolderTier(value.amountTrx,value.tier)!==value.tier||
     !Number.isFinite(value.amountUsdt)||value.amountUsdt<=0||!Number.isSafeInteger(Math.round(value.amountUsdt*1e6))||
     !Number.isSafeInteger(value.issuedAt)||value.expiresAt!==value.issuedAt+DURATION_MS)return false
  if(value.bridgeCode!==undefined||value.referralExpiresAt!==undefined){
    if(typeof value.bridgeCode!=='string'||!/^[A-Za-z0-9_-]{8,32}$/.test(value.bridgeCode)||
       !Number.isSafeInteger(value.referralExpiresAt)||value.expiresAt>value.referralExpiresAt)return false
  }
  if(value.tier==='plus')return value.basis==='fixed-plus'&&value.amountUsdt===FILE_FOLDER_PRICING.plusUsdt
  return value.basis==='live'&&Number.isFinite(value.rateUsdPerTrx)&&value.rateUsdPerTrx>0&&Number.isFinite(value.rateUsdPerUsdt)&&value.rateUsdPerUsdt>0&&
    value.amountUsdt===Math.ceil(value.amountTrx*value.rateUsdPerTrx/value.rateUsdPerUsdt*1e6)/1e6
}
// Permit delayed submission of an already-paid quote. Forensics verifies the
// solidified block timestamp is within this exact quote before approval.
export function readFileFolderUsdtQuote(token:unknown):FileFolderUsdtQuote|null {
  if(secret().length<16||typeof token!=='string'||token.length>4000)return null
  const parts=token.split('.')
  if(parts.length!==2||!/^[A-Za-z0-9_-]+$/.test(parts[0])||!/^[A-Za-z0-9_-]{43}$/.test(parts[1]))return null
  const expected=Buffer.from(mac(parts[0])),provided=Buffer.from(parts[1])
  if(expected.length!==provided.length||!timingSafeEqual(expected,provided))return null
  try {const quote=JSON.parse(Buffer.from(parts[0],'base64url').toString());return validStoredUsdtQuote(quote)&&quote.issuedAt<=Date.now()+60_000?quote:null}catch{return null}
}
