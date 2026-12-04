import {constants} from 'node:fs'
import {open} from 'node:fs/promises'
import {isAbsolute} from 'node:path'
import {EVIDENCE_LIMIT,verifyNativeRehearsal} from '@/lib/weave-native-rehearsal.mjs'

const pem=(value?:string)=>value?.replace(/\\n/g,'\n')
export async function readNativeRehearsalStatus(){
 const file=process.env.WEAVE_NATIVE_REHEARSAL_EVIDENCE
 const expectedCommit=process.env.WEAVE_NATIVE_REHEARSAL_SHA
 const expectedRecipe=process.env.WEAVE_NATIVE_REHEARSAL_RECIPE_SHA256
 const review=pem(process.env.WEAVE_NATIVE_REVIEW_PUBLIC_KEY)
 const build=pem(process.env.WEAVE_NATIVE_BUILD_PUBLIC_KEY)
 const stage=pem(process.env.WEAVE_NATIVE_STAGE_PUBLIC_KEY)
 if(!file&&!expectedCommit&&!expectedRecipe&&!review&&!build&&!stage)
  return {state:'not_configured',productionApproved:false} as const
 if(!file||!isAbsolute(file)||!expectedCommit||!expectedRecipe||!review||!build||!stage)
  return {state:'unverified',productionApproved:false} as const
 try{
  const fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=await fd.stat()
    if(!stat.isFile()||stat.size<1||stat.size>EVIDENCE_LIMIT)throw new Error('Evidence file unavailable')
    const buf=Buffer.alloc(stat.size+1)
    let offset=0
    while(offset<buf.length){
     const {bytesRead}=await fd.read(buf,offset,buf.length-offset,offset)
     if(bytesRead===0)break
     offset+=bytesRead
    }
    if(offset!==stat.size)throw new Error('Evidence changed while being read')
    const evidence=verifyNativeRehearsal(buf.subarray(0,offset).toString('utf8'),{review,build,stage,expectedCommit,expectedRecipe})
    return {state:'verified',...evidence} as const
  }finally{await fd.close()}
 }catch{return {state:'unverified',productionApproved:false} as const}
}
