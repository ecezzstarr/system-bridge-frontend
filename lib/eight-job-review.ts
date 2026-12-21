import { createHmac, timingSafeEqual } from 'node:crypto'

const sign=(encoded:string,secret:string)=>createHmac('sha256',secret).update('weave:eight-job-publishing:v1:').update(encoded).digest()

export function issueJobReview(actor:string, draft:object, secret:string, now=Date.now()){
  const encoded=Buffer.from(JSON.stringify({actor,draft,expires:now+5*60_000})).toString('base64url')
  return encoded+'.'+sign(encoded,secret).toString('base64url')
}

export function recoverJobReview(actor:string, review:unknown, secret:string, now=Date.now()):unknown{
  if(typeof review!=='string'||review.length>8000||!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(review))return null
  const [encoded,sig]=review.split('.')
  const signature=Buffer.from(sig,'base64url')
  const expected=sign(encoded,secret)
  if(signature.length!==expected.length||!timingSafeEqual(signature,expected))return null
  try{
    const {actor:owner,draft,expires}=JSON.parse(Buffer.from(encoded,'base64url').toString())
    return owner===actor&&typeof expires==='number'&&expires>now?draft:null
  }catch{return null}
}
