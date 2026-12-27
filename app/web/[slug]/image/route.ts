import {getFileFolderDb} from '@/lib/client-file-folder'
import {readPublishedWebsite} from '@/lib/file-folder-website-store'
import {HOSTED_WEBSITE_IMAGE_PREFIX,validateHostedCoverImage} from '@/lib/file-folder-hosted-website'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'"}
export async function GET(_:Request,{params}:{params:Promise<{slug:string}>}){
 try{
  const {slug}=await params
  const site=await readPublishedWebsite(getFileFolderDb(),slug)
  const image=validateHostedCoverImage(site?.draft.heroImage)
  if(!image)return new Response('Published image not found.',{status:404,headers})
  const bytes=Uint8Array.from(Buffer.from(image.slice(HOSTED_WEBSITE_IMAGE_PREFIX.length),'base64'))
  return new Response(bytes,{headers:{...headers,'Content-Type':'image/webp'}})
 }catch{return new Response('Published image unavailable.',{status:503,headers})}
}
