/** Structured content only. Never execute Client-provided HTML, scripts, code or CSS. */
export const HOSTED_WEBSITE_THEMES = ['studio', 'commerce', 'portfolio', 'platform'] as const
export type HostedWebsiteTheme = typeof HOSTED_WEBSITE_THEMES[number]
export type HostedWebsiteDraft = {
  name: string
  headline: string
  description: string
  theme: HostedWebsiteTheme
  features: Array<{title:string; description:string}>
  ctaLabel: string
  ctaUrl: string
  heroImage?: string
  heroImageAlt?: string
}
export const EMPTY_HOSTED_WEBSITE:HostedWebsiteDraft={
  name:'',headline:'',description:'',theme:'studio',features:[],ctaLabel:'',ctaUrl:'',heroImage:'',heroImageAlt:'',
}
export const HOSTED_WEBSITE_URL = '/web/'
export const HOSTED_WEBSITE_IMAGE_BYTES=140_000
export const HOSTED_WEBSITE_IMAGE_PREFIX='data:image/webp;base64,'
// One bounded, canonical, opaque WebP plus the existing text fields. No
// general upload, remote URL, SVG, animation or executable content.
export const HOSTED_WEBSITE_MAX_BYTES=205_000
export function validateHostedCoverImage(value:unknown):string|null{
 if(value===undefined||value==='')return ''
 if(typeof value!=='string'||!value.startsWith(HOSTED_WEBSITE_IMAGE_PREFIX))return null
 const encoded=value.slice(HOSTED_WEBSITE_IMAGE_PREFIX.length)
 if(!encoded||encoded.length>Math.ceil(HOSTED_WEBSITE_IMAGE_BYTES/3)*4||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null
 try{
  const decoded=atob(encoded)
  if(decoded.length<30||decoded.length>HOSTED_WEBSITE_IMAGE_BYTES||btoa(decoded)!==encoded)return null
  const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0))
  const view=new DataView(bytes.buffer)
  // Accept only a single VP8 lossy image chunk. Reject extended metadata,
  // animation, alpha chunks, extra embedded content, and excessive dimensions.
  if(decoded.slice(0,4)!=='RIFF'||decoded.slice(8,12)!=='WEBP'||decoded.slice(12,16)!=='VP8 '||view.getUint32(4,true)+8!==bytes.length)return null
  const chunk=view.getUint32(16,true)
  if(chunk<10||20+chunk+(chunk%2)!==bytes.length)return null
  if((bytes[20]&1)!==0||bytes[23]!==0x9d||bytes[24]!==0x01||bytes[25]!==0x2a)return null
  const width=view.getUint16(26,true)&0x3fff,height=view.getUint16(28,true)&0x3fff
  if(width<1||height<1||width>1280||height>960)return null
  return value
 }catch{return null}
}
/** Chromium canvas may encode an explicit sRGB ICC profile and VP8X
 * envelope. Extract the opaque VP8 pixel chunk from the browser's own
 * freshly-encoded output and rebuild a minimal RIFF. The server validator
 * above still refuses envelopes, metadata or arbitrary uploads. */
export function prepareCanvasCoverImage(value:string):string|null{
 const direct=validateHostedCoverImage(value)
 if(direct)return direct
 if(!value.startsWith(HOSTED_WEBSITE_IMAGE_PREFIX))return null
 const encoded=value.slice(HOSTED_WEBSITE_IMAGE_PREFIX.length)
 if(encoded.length>Math.ceil((HOSTED_WEBSITE_IMAGE_BYTES+8192)/3)*4||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null
 try{
  const raw=atob(encoded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer)
  if(bytes.length<38||raw.slice(0,4)!=='RIFF'||raw.slice(8,12)!=='WEBP'||view.getUint32(4,true)+8!==bytes.length)return null
  let payload:Uint8Array|null=null
  for(let offset=12;offset<bytes.length;){
   if(offset+8>bytes.length)return null
   const type=raw.slice(offset,offset+4),size=view.getUint32(offset+4,true),next=offset+8+size+(size%2)
   if(next>bytes.length||next<=offset)return null
   if(type==='VP8 '){if(payload)return null;payload=bytes.slice(offset,next)}
   else if(type!=='VP8X'&&type!=='ICCP')return null
   offset=next
  }
  if(!payload)return null
  const clean=new Uint8Array(12+payload.length)
  clean.set(bytes.slice(0,12),0);clean.set(payload,12)
  new DataView(clean.buffer).setUint32(4,clean.length-8,true)
  let binary=''
  for(let i=0;i<clean.length;i+=4096)binary+=String.fromCharCode(...clean.subarray(i,i+4096))
  return validateHostedCoverImage(HOSTED_WEBSITE_IMAGE_PREFIX+btoa(binary))
 }catch{return null}
}
const bounded=(v:unknown,max:number)=>typeof v==='string'&&v.length<=max?v.trim():null

export function safeHostedWebsiteLink(value:string):string|null{
  if(!value)return ''
  try{
    const url=new URL(value)
    if(url.protocol!=='https:'||url.username||url.password||!url.hostname||url.port)return null
    return url.href
  }catch{return null}
}

/** Return a strict whitelist, never include the original untrusted object. */
export function validateHostedWebsite(value:unknown):{ok:true;draft:HostedWebsiteDraft}|{ok:false;error:string}{
  if(!value||typeof value!=='object'||Array.isArray(value))return {ok:false,error:'Choose structured website content.'}
  const v=value as Record<string,unknown>
  const name=bounded(v.name,100),headline=bounded(v.headline,180),description=bounded(v.description,1800)
  const ctaLabel=bounded(v.ctaLabel,60),ctaRaw=bounded(v.ctaUrl,500)
  if(!name||name.length<2||!headline||!description||ctaLabel===null||ctaRaw===null)return {ok:false,error:'Enter a name, headline and description within the field limits.'}
  if(!HOSTED_WEBSITE_THEMES.includes(v.theme as HostedWebsiteTheme))return {ok:false,error:'Choose an available website theme.'}
  if(!Array.isArray(v.features)||v.features.length>3)return {ok:false,error:'Add up to three feature or service sections.'}
  const features:HostedWebsiteDraft['features']=[]
  for(const feature of v.features){
    if(!feature||typeof feature!=='object')return {ok:false,error:'Enter a title and description for each feature.'}
    const title=bounded(feature.title,90),text=bounded(feature.description,450)
    if(!title||!text)return {ok:false,error:'Enter a title and description for each feature.'}
    features.push({title,description:text})
  }
  const ctaUrl=safeHostedWebsiteLink(ctaRaw)
  if(ctaUrl===null||Boolean(ctaUrl)!==Boolean(ctaLabel))return {ok:false,error:'Provide both a button label and a valid HTTPS link, or leave both blank.'}
  const heroImage=validateHostedCoverImage(v.heroImage)
  const heroImageAlt=v.heroImageAlt===undefined?'':bounded(v.heroImageAlt,140)
  if(heroImage===null||heroImageAlt===null||(heroImage&&!heroImageAlt))return {ok:false,error:'Choose a compressed website cover photo and enter a short image description (or remove the photo).'}
  return {ok:true,draft:{name,headline,description,theme:v.theme as HostedWebsiteTheme,features,ctaLabel,ctaUrl,heroImage,heroImageAlt:heroImage?heroImageAlt:''}}
}
export function hostedWebsiteSlugBase(name:string){
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,42).replace(/-+$/,'')||'site'
}
export const validHostedWebsiteSlug=(slug:unknown):slug is string=>typeof slug==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(slug)
export const HOSTED_WEBSITE_CSP="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const themes:Record<HostedWebsiteTheme,{bg:string;accent:string;ink:string;soft:string}> = {
  studio:{bg:'#f3f1ea',accent:'#234b45',ink:'#152f2a',soft:'#dce5dc'},
  commerce:{bg:'#f9f3e8',accent:'#824828',ink:'#36251b',soft:'#eaddc7'},
  portfolio:{bg:'#f2f0f7',accent:'#503f75',ink:'#282035',soft:'#e2dcee'},
  platform:{bg:'#edf2f5',accent:'#17486f',ink:'#152d40',soft:'#d4e6f0'},
}
export function renderHostedWebsite(draft:HostedWebsiteDraft,preview=false,membersPath?:string){
  const result=validateHostedWebsite(draft)
  if(!result.ok)throw new Error(result.error)
  const d=result.draft, t=themes[d.theme]
  const cards=d.features.map(feature=>`<article><h2>${esc(feature.title)}</h2><p>${esc(feature.description)}</p></article>`).join('')
  const memberLink=!preview&&membersPath&&/^\/web\/[a-z0-9-]{1,64}\/members$/.test(membersPath)?`<a href="${esc(membersPath)}" style="color:var(--accent);font-weight:700">Member register / sign in</a>`:''
  const cover=d.heroImage?`<figure class="cover-photo"><img src="${esc(d.heroImage)}" alt="${esc(d.heroImageAlt||'')}" decoding="async"></figure>`:''
  const cta=d.ctaLabel?(preview?`<span class="action">${esc(d.ctaLabel)}</span>`:`<a class="action" href="${esc(d.ctaUrl)}" rel="noopener noreferrer">${esc(d.ctaLabel)} <span aria-hidden="true">↗</span></a>`):''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(d.description.slice(0,155))}"><title>${esc(d.name)}</title><style>
  :root{color-scheme:light;--bg:${t.bg};--accent:${t.accent};--ink:${t.ink};--soft:${t.soft}}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 system-ui,sans-serif;overflow-wrap:anywhere}
  .shell{max-width:1120px;margin:auto;padding:0 clamp(20px,5vw,72px)}header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:24px 0;border-bottom:1px solid var(--soft)}
  header strong{font-size:20px;letter-spacing:-.04em}header small{text-transform:uppercase;letter-spacing:.16em;font-size:10px}
  .hero{position:relative;padding:clamp(46px,9vw,125px) 0 clamp(38px,7vw,84px)}.kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-weight:700}
  h1{font:600 clamp(38px,7vw,92px)/1.05 Georgia,serif;letter-spacing:-.045em;max-width:920px;margin:15px 0 26px}
  .lead{white-space:pre-line;font-size:clamp(16px,2.3vw,21px);max-width:720px;margin:0 0 30px}.action{display:inline-flex;align-items:center;gap:16px;background:var(--accent);color:white;min-height:48px;padding:11px 22px;border-radius:4px;text-decoration:none;font-weight:700}
  .cover-photo{margin:0 0 44px;border:1px solid var(--soft);border-radius:14px;overflow:hidden;background:var(--soft);box-shadow:0 16px 36px #00000018}.cover-photo img{display:block;width:100%;max-height:570px;object-fit:cover;height:auto}
  .features{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:15px;margin:0 0 56px}article{background:var(--soft);padding:25px;border-radius:5px}h2{font:600 25px/1.17 Georgia,serif;margin:0 0 13px}article p{white-space:pre-line;margin:0}
  footer{border-top:1px solid var(--soft);padding:20px 0 35px;font-size:12px}footer span{display:block;color:var(--accent);font-weight:700}a:focus-visible{outline:3px solid var(--ink);outline-offset:4px}@media(max-width:480px){header{align-items:flex-start;flex-direction:column}.hero{padding-top:45px}}
  </style></head><body><div class="shell"><header><strong>${esc(d.name)}</strong><small>${preview?'Private design preview':'Independent website'}</small>${memberLink}</header><main><section class="hero"><p class="kicker">${esc(d.name)}</p><h1>${esc(d.headline)}</h1><p class="lead">${esc(d.description)}</p>${cta}</section>${cover}${cards?`<section class="features" aria-label="What we offer">${cards}</section>`:''}</main><footer><span>${esc(d.name)}</span>Hosted by Weave · Client-owned content</footer></div></body></html>`
}
