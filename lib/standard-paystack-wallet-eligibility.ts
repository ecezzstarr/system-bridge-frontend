import {createHash} from 'node:crypto'
import {sql} from '@/lib/db'
import {resolveExplicitVerifiedClientFileFolderTier} from '@/lib/client-file-folder-tier'
import {getProActivationState} from '@/lib/pro-file-folder-activation'
import {getPaystackConfig} from '@/lib/paystack-config'

/** Owner's recorded entitlement, never a caller-supplied tier or presentation fallback. */
export async function verifiedStandardWalletOwner(userId:string){
 const [owner]=await sql`
   SELECT u.id,u.file_number FROM users u
   JOIN client_file_folders f ON f.client_id=u.id AND f.file_number=u.file_number
   WHERE u.id=${userId}::uuid AND u.role='client' AND u.is_active=true
     AND f.status='active' AND f.claimed_at IS NOT NULL LIMIT 1
 `
 if(!owner?.file_number)return false
 const options={clientId:String(owner.id),fileNumber:String(owner.file_number),readOnly:true}
 if(await getProActivationState(options.clientId,options.fileNumber))return false
 if((await resolveExplicitVerifiedClientFileFolderTier(sql,{...options,proActivation:null}))!=='standard')return false
 return true
}

/** NGN is paid to Weave externally; the ordinary internal TRX accounting balance
 * is credited after the same authenticated Paystack proof as a staff deposit.
 * It is redeemable through Weave's separate withdrawal process, not on-chain
 * crypto custody. Registered wallet category/merchant and applicable legal
 * permissions must be verified before an owner explicitly enables this rail. */
export async function standardPaystackWalletAvailability(userId:string){
 const eligible=await verifiedStandardWalletOwner(userId)
 if(!eligible)return {eligible,available:false,reason:'not_eligible'} as const
 const [wallet]=await sql`SELECT count(*)::int AS count FROM wallets WHERE user_id=${userId}::uuid AND is_primary=true`
 if(Number(wallet?.count)!==1)return {eligible,available:false,reason:'wallet_unavailable'} as const
 if(process.env.WEAVE_STANDARD_PAYSTACK_PROVIDER_AUTHORIZED!=='1'||process.env.WEAVE_STANDARD_PAYSTACK_LEGAL_AUTHORIZED!=='1')
  return {eligible,available:false,reason:'provider_authorization_required'} as const
 const config=await getPaystackConfig()
 if(!config.configured||config.mode!=='live'||!config.verifiedAt||!config.secretKey.startsWith('sk_live_')||config.publicOrigin!=='https://weavingsystem.online'||createHash('sha256').update(config.secretKey).digest('hex')!==process.env.WEAVE_STANDARD_PAYSTACK_MERCHANT_KEY_SHA256)
  return {eligible,available:false,reason:'payment_configuration_unavailable'} as const
 return {eligible,available:true,reason:'ready'} as const
}
