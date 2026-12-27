import { getFileFolderDb } from '@/lib/client-file-folder'
import { trustedMutationOrigin } from '@/lib/request-origin'
import { getDivineShieldState } from '@/lib/weave-infrastructure'
import { readMemberWebsite,readWebsiteMember,registerWebsiteMember,loginWebsiteMember,logoutWebsiteMember,websiteCookie,WEBSITE_MEMBER_COOKIE,type MemberWebsite } from '@/lib/file-folder-website-members'

export const dynamic='force-dynamic'
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const token=(request:Request)=>request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(WEBSITE_MEMBER_COOKIE+'='))?.slice(WEBSITE_MEMBER_COOKIE.length+1)||null
function page(site:MemberWebsite,member:{name:string}|null,message='',status=200){
  const path='/web/'+site.slug+'/members'
  const body=member?`<h2>Welcome, ${esc(member.name)}</h2><p>Your account belongs to ${esc(site.name)}. It is separate from Weave Client accounts. Your email has not been independently verified.</p><section><h3>Payment services</h3><p>Payment processing is not connected to this website yet. No deposit, balance or payment is created by registering.</p></section><form method="post" action="${path}"><input type="hidden" name="action" value="logout"><button>Sign out</button></form>`:
  `<div class="grid"><form method="post" action="${path}"><h2>Create member account</h2><input type="hidden" name="action" value="register"><label>Full name<input required name="name" maxlength="100" autocomplete="name"></label><label>Email<input required type="email" name="email" maxlength="254" autocomplete="email"></label><label>New password (12 or more characters)<input required type="password" name="password" minlength="12" maxlength="72" autocomplete="new-password"></label><label class="consent"><input required type="checkbox" name="consent" value="yes"> I understand that ${esc(site.name)}'s owner can see my name, email and registration date. This is a separate account, not a Weave account. My email is not independently verified.</label><button>Register</button></form><form method="post" action="${path}"><h2>Member sign in</h2><input type="hidden" name="action" value="login"><label>Email<input required type="email" name="email" maxlength="254" autocomplete="email"></label><label>Password<input required type="password" name="password" maxlength="72" autocomplete="current-password"></label><button>Sign in</button><p>Use a unique password for this website. Do not enter your Weave password or payment details.</p></form></div>`
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(site.name)} · Members</title><style>body{background:#f4f2eb;color:#263832;font:16px/1.6 system-ui,sans-serif;margin:0;padding:clamp(16px,5vw,60px)}main{max-width:1000px;margin:auto}h1{font:600 clamp(34px,5vw,58px)/1.05 Georgia,serif;overflow-wrap:anywhere}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px}form,section{background:white;padding:25px;border:1px solid #ccc;border-radius:12px;margin-top:15px}label{display:block;margin:10px 0;font-size:14px}input:not([type=checkbox]){display:block;box-sizing:border-box;width:100%;padding:11px;font:inherit;border:1px solid #aaa;border-radius:6px}.consent{font-size:13px}.consent input{margin-right:8px}button{background:#234b45;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;font-weight:bold;cursor:pointer}a{color:#234b45}p{overflow-wrap:anywhere}.notice{background:#fff3c7;padding:12px;border:1px solid #b6a66e;font-size:15px}footer{margin-top:32px;font-size:13px}</style><main><a href="/web/${site.slug}">← Back to website</a><h1>${esc(site.name)} · Members</h1>${message?`<p role="alert" class="notice">${esc(message)}</p>`:''}${body}<footer>Independent Client platform · hosted by Weave</footer></main></html>`,{status,headers})
}
const unavailable=()=>new Response('This member portal is unavailable.',{status:404,headers})
export async function GET(request:Request,context:{params:Promise<{slug:string}>}){
  try{
    const {slug}=await context.params, sql=getFileFolderDb()
    const site=await readMemberWebsite(sql,slug)
    if(!site)return unavailable()
    const member=await readWebsiteMember(sql,site,token(request))
    return page(site,member)
  }catch{return new Response('Member hosting is temporarily unavailable.',{status:503,headers})}
}
export async function POST(request:Request,context:{params:Promise<{slug:string}>}){
  try{
    const {slug}=await context.params,sql=getFileFolderDb()
    const site=await readMemberWebsite(sql,slug)
    if(!site)return unavailable()
    const origin=request.headers.get('origin')
    if(!origin||!trustedMutationOrigin(request)||request.headers.get('sec-fetch-site')==='cross-site')return page(site,null,'Open this member portal directly and retry.',403)
    if((await getDivineShieldState()).active)return page(site,null,'Member account changes are paused during maintenance.',423)
    if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||!request.body)return page(site,null,'Invalid form request.',400)
    if(Number(request.headers.get('content-length')||0)>4096)return page(site,null,'Form too large.',413)
    const reader=request.body.getReader(),decoder=new TextDecoder()
    let raw='',size=0
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>4096){await reader.cancel();return page(site,null,'Form too large.',413)}
      raw+=decoder.decode(value,{stream:true})
    }
    raw+=decoder.decode()
    const form=new URLSearchParams(raw)
    const action=form.get('action')
    if(action==='logout'){
      await logoutWebsiteMember(sql,site,token(request))
      return new Response(null,{status:303,headers:{...headers,Location:'/web/'+site.slug+'/members','Set-Cookie':websiteCookie(site)}})
    }
    let result:{token?:string;error?:string;limited?:boolean}
    if(action==='register')result=await registerWebsiteMember(sql,site,{email:form.get('email'),name:form.get('name'),password:form.get('password'),consent:form.get('consent')})
    else if(action==='login')result=await loginWebsiteMember(sql,site,{email:form.get('email'),password:form.get('password')})
    else return page(site,null,'Unknown account action.',400)
    if(!result.token)return page(site,null,result.error||'Account request unavailable.',result.limited?429:400)
    return new Response(null,{status:303,headers:{...headers,Location:'/web/'+site.slug+'/members','Set-Cookie':websiteCookie(site,result.token)}})
  }catch{return new Response('Unable to confirm the member action. Retry sign-in rather than creating another account.',{status:503,headers})}
}
