/** A failed optional AI directory must never prevent refreshing the owner's real records. */
export async function refreshOwnerSnapshot({token,signal,stillCurrent,apply,request=fetch}:{token:string;signal?:AbortSignal;stillCurrent:()=>boolean;apply:(world:any)=>void;request?:typeof fetch}):Promise<boolean>{
  if(!token||signal?.aborted)return false
  try{
    const response=await request('/api/client/file-folder-world',{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal})
    if(!response.ok)return false
    const body=await response.json()
    if(signal?.aborted||!stillCurrent()||!body.world)return false
    apply(body.world)
    return true
  }catch{return false}
}
export async function refreshFolderInstruments(owner:()=>Promise<boolean>,optional:()=>Promise<void>){
  await Promise.allSettled([owner(),optional()])
}
