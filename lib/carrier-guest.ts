import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
const cookieName='weave_carrier_visitor'
const lifetime=30*86400
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
function signature(value:string,secret:string){return createHmac('sha256',secret).update('carrier-guest:v1:'+value).digest('hex')}
// Not an account, auth credential, or financial identity. Accepted only by public Carrier comments.
export function carrierGuest(headers:Headers,secret:string,now=Date.now()){
 if(!secret)throw Error('Carrier visitor identity unavailable')
 const value=headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''
 const [maybeId,expires,mac,...extra]=value.split('.')
 let id:string|undefined
 if(extra.length===0&&uuid.test(maybeId||'')&&/^\d{10}$/.test(expires||'')&&Number(expires)>Math.floor(now/1000)&&/^[a-f0-9]{64}$/.test(mac||'')){
   const expected=signature(maybeId+'.'+expires,secret)
   if(timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(mac,'hex')))id=maybeId
 }
 let cookie:string|undefined
 if(!id){
   id=randomUUID()
   const payload=id+'.'+(Math.floor(now/1000)+lifetime)
   cookie=cookieName+'='+payload+'.'+signature(payload,secret)+'; Path=/api/carrier/movies; Max-Age='+lifetime+'; HttpOnly; Secure; SameSite=Lax'
 }
 return {actor:{id,role:'carrier_guest',username:'Carrier visitor · '+id.slice(0,8)},cookie}
}
