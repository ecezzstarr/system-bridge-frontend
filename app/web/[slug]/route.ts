import { getFileFolderDb } from '@/lib/client-file-folder'
import { readPublishedWebsite } from '@/lib/file-folder-website-store'
import { HOSTED_WEBSITE_CSP, renderHostedWebsite } from '@/lib/file-folder-hosted-website'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'no-store','Content-Security-Policy':HOSTED_WEBSITE_CSP,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}
export async function GET(_:Request,context:{params:Promise<{slug:string}>}){
  try{
    const {slug}=await context.params
    const published=await readPublishedWebsite(getFileFolderDb(),slug)
    if(!published)return new Response('This website is not published.',{status:404,headers})
    return new Response(renderHostedWebsite(published.draft,false,published.membersEnabled?'/web/'+slug+'/members':undefined),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
  }catch{
    return new Response('Website hosting is temporarily unavailable.',{status:503,headers})
  }
}
