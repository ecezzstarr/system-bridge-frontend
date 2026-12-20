import sharp from 'sharp'

export function dotConfig(){
 const endpoint=process.env.WEAVE_DOT_URL?.trim()
 const token=process.env.WEAVE_DOT_TOKEN?.trim()
 if(!endpoint||!token)return null
 try{
  const url=new URL(endpoint)
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  if(url.username||url.password||url.search||url.hash)return null
  if(url.protocol!=='https:'&&!(local&&url.protocol==='http:'))return null
  return {url,token}
 }catch{return null}
}

export async function renderDot(requestId:string,work:string,detail:string,image?:Blob){
 const config=dotConfig()
 if(!config)throw Error('DOT unavailable')
 const body=new FormData()
 body.set('mode',image?'portrait':'scene')
 body.set('work',work)
 body.set('detail',detail)
 body.set('size','1024x1536')
 body.set('direction',image?
  'Preserve the adult’s likeness and age. Show the confirmed activity with accurate tools and natural light. No invented claims or lettering.':
  'Show the confirmed work and tools in natural light. No people, invented claims or lettering.')
 if(image)body.set('image',image,'portrait.jpg')
 const result=await fetch(config.url,{
  method:'POST',body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(120000),
  headers:{Authorization:'Bearer '+config.token,'Idempotency-Key':requestId,Accept:'image/png'}
 })
 if(!result.ok||!result.body||result.headers.get('content-type')?.split(';')[0]!=='image/png'){
  await result.body?.cancel()
  throw Error('Invalid DOT response')
 }
 const reader=result.body.getReader()
 const chunks:Uint8Array[]=[]
 let size=0
 try{
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>26*1024*1024)throw Error('DOT response too large')
   chunks.push(value)
  }
 }finally{await reader.cancel()}
 const output=sharp(Buffer.concat(chunks),{limitInputPixels:1024*1536})
 const meta=await output.metadata()
 if(meta.format!=='png'||meta.width!==1024||meta.height!==1536)throw Error('Invalid DOT image')
 return {model:'weave-dot',bytes:await output.png().toBuffer()}
}
