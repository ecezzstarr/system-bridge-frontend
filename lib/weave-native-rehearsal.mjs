import {createHash,createPublicKey,verify} from 'node:crypto'
import {createReadStream} from 'node:fs'
export const REHEARSAL_PURPOSE='weave-native-rehearsal/v1'
export const REHEARSAL_REPO='ecezzstarr/system-bridge-frontend'
export const EVIDENCE_LIMIT=32768
const digest=(bytes)=>createHash('sha256').update(bytes).digest('hex')
const sha=(s)=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)
const hash=(s)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const reject=(reason)=>{throw new Error(reason)}
const b64=(s,limit)=>{
 if(typeof s!=='string'||s.length>limit||!s||!/^[A-Za-z0-9_-]+$/.test(s))reject('Invalid envelope encoding')
 const result=Buffer.from(s,'base64url')
 if(result.toString('base64url')!==s)reject('Invalid envelope encoding')
 return result
}
function readSigned(envelope,key,kind){
 const payload=b64(envelope?.payload,7500),signature=b64(envelope?.signature,90)
 if(signature.length!==64||!verify(null,payload,key,signature))reject('Invalid '+kind+' signature')
 const value=JSON.parse(payload.toString('utf8'))
 if(value?.purpose!==REHEARSAL_PURPOSE||value?.repo!==REHEARSAL_REPO||value?.kind!==kind)reject('Wrong evidence scope')
 return {value,identity:digest(payload)}
}

/** @param {string} input
 * @param {{review:string,build:string,stage:string,expectedCommit:string,expectedRecipe:string}} trust
 * @param {number} [now]
 */
function verifiedBuild(input,trust,now=Math.floor(Date.now()/1000)){
 if(Buffer.byteLength(input,'utf8')>EVIDENCE_LIMIT)reject('Evidence too large')
 if(!sha(trust.expectedCommit)||!hash(trust.expectedRecipe))reject('Trusted candidate or recipe not pinned')
 const keys=[trust.review,trust.build,trust.stage].map(v=>{
  if(typeof v!=='string'||!v.startsWith('-----BEGIN PUBLIC KEY-----'))reject('Expected an Ed25519 public key')
  const k=createPublicKey(v)
  if(k.asymmetricKeyType!=='ed25519')reject('Expected an Ed25519 public key')
  return k
 })
 if(new Set(keys.map(k=>k.export({format:'der',type:'spki'}).toString('base64'))).size!==3)reject('Evidence requires separate roles')
 const envelope=JSON.parse(input)
 const {value:r,identity:reviewHash}=readSigned(envelope?.review,keys[0],'review')
 const {value:b,identity:buildHash}=readSigned(envelope?.build,keys[1],'build')
 const fresh=(t)=>Number.isSafeInteger(t)&&t>=now-86400&&t<=now+120
 if(!sha(r.commit)||!sha(r.base)||r.base===r.commit||!sha(r.tree)||r.commit!==trust.expectedCommit||
    !fresh(r.at)||!fresh(b.at)||r.at>b.at)reject('Wrong or stale candidate')
 if(b.commit!==r.commit||b.tree!==r.tree||b.reviewSha256!==reviewHash||
    !hash(b.artifactSha256)||b.recipeSha256!==trust.expectedRecipe||
    !Array.isArray(b.checks)||b.checks.length!==2||b.checks[0]!=='tests'||b.checks[1]!=='artifact')
   reject('Build does not bind the reviewed candidate')
 return {envelope,stageKey:keys[2],r,b,buildHash,fresh}
}

/** Check signed review and build before staging, then byte-verify the artifact.
 * @param {string} input
 * @param {Parameters<typeof verifiedBuild>[1]} trust
 * @param {string} artifact
 */
export async function verifyNativeStagingArtifact(input,trust,artifact){
 const {r,b}=verifiedBuild(input,trust)
 const sha256=createHash('sha256')
 for await(const bytes of createReadStream(artifact))sha256.update(bytes)
 if(sha256.digest('hex')!==b.artifactSha256)reject('Artifact bytes do not match the signed build')
 return {commit:r.commit,artifactSha256:b.artifactSha256,productionApproved:false}
}

/** @param {string} input
 * @param {Parameters<typeof verifiedBuild>[1]} trust
 * @param {number} [now]
 */
export function verifyNativeRehearsal(input,trust,now=Math.floor(Date.now()/1000)){
 const {envelope,stageKey,r,b,buildHash,fresh}=verifiedBuild(input,trust,now)
 const {value:s}=readSigned(envelope?.stage,stageKey,'stage')
 if(!fresh(s.at)||b.at>s.at)reject('Wrong or stale staging result')
 if(s.commit!==r.commit||s.artifactSha256!==b.artifactSha256||s.buildSha256!==buildHash||
    !['healthy','rolled_back'].includes(s.result))reject('Stage does not bind the verified build')
 return {commit:r.commit,tree:r.tree,artifactSha256:b.artifactSha256,checkedAt:new Date(s.at*1000).toISOString(),
         rehearsal:s.result==='healthy'?'healthy':'rolled_back',productionApproved:false}
}
