/** Fixed local endpoint; neither repository instructions nor requests may choose a host. */
export const localEightCodeModel=()=>{
 const model=process.env.WEAVE_EIGHT_LOCAL_CODE_MODEL?.trim()
 return model&&/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(model)?model:null
}

let localDraftInFlight=false

export async function draftWithLocalEight(
 model:string,system:string,prompt:string,request:typeof fetch=fetch
):Promise<{success:boolean;message:string;data?:Record<string,unknown>;code?:string}>{
 if(Buffer.byteLength(system,'utf8')+Buffer.byteLength(prompt,'utf8')>96*1024)
  return {success:false,message:'Use a smaller file or start a shorter conversation before asking the local Eight model.'}
 if(localDraftInFlight)return {success:false,message:'Eight is working on another local proposal. Try again when it finishes.'}
 localDraftInFlight=true
 try{
  const response=await request('http://127.0.0.1:11434/v1/chat/completions',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({model,stream:false,temperature:0.2,max_tokens:2048,response_format:{type:'json_object'},
    messages:[{role:'system',content:system},{role:'user',content:prompt}]}),
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000),
  })
  if(!response.ok||!response.body)throw Error('Unavailable model')
  const reader=response.body.getReader()
  const decoder=new TextDecoder()
  let text='',bytes=0
  for(;;){
   const part=await reader.read()
   if(part.done)break
   bytes+=part.value.byteLength
   if(bytes>512*1024){await reader.cancel();throw Error('Response too large')}
   text+=decoder.decode(part.value,{stream:true})
  }
  text+=decoder.decode()
  const result=JSON.parse(JSON.parse(text)?.choices?.[0]?.message?.content)
  if(result?.success!==true||typeof result.message!=='string')throw Error('Invalid model response')
  return result
 }catch{
  return {success:false,message:'The configured local Eight model did not provide a usable response. Check its laptop service and model.'}
 }finally{localDraftInFlight=false}
}
