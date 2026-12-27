/** Shared parsing only. A referral code is not a payment or account credential. */
export function normalizeFileFolderReferral(value:unknown):string|null {
 if(typeof value!=='string')return null
 const code=value.trim()
 return /^[A-Za-z0-9_-]{8,32}$/.test(code)?code:null
}
export function fileFolderReferralHref(code:string|null,tier?:'standard'|'premium'|'plus'){
 const checked=normalizeFileFolderReferral(code)
 const query=new URLSearchParams({...(checked?{bridgeCode:checked}:{}),...(tier?{tier}:{})})
 return '/file-folder'+(query.size?'?'+query.toString():'')
}

export function fileFolderReferralPreviewHref(code:string|null){
 const checked=normalizeFileFolderReferral(code)
 return '/file-folder-preview'+(checked?'?bridgeCode='+encodeURIComponent(checked):'')
}
