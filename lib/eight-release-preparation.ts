import 'server-only'
import {githubMainCandidate,releaseSecurityCheck,inspectWindowsReleasePackage,githubReleaseSha} from '@/lib/weave-github-release'
import {hostingContinuityEvidence} from '@/lib/weave-hosting-continuity'

const productionReads={main:githubMainCandidate,security:releaseSecurityCheck,package:inspectWindowsReleasePackage,hosting:hostingContinuityEvidence}
type Reads=typeof productionReads
const unknown='unverified'
const checks=new Set(['passed','pending','failed','missing','unavailable'])
const check=(value:unknown)=>typeof value==='string'&&checks.has(value)?value:unknown
const tryRead=async<T>(read:()=>Promise<T>):Promise<T|null>=>{try{return await read()}catch{return null}}

/** Read-only, fixed company endpoints; no dispatch, merge, database writes or
 * deployment authority. A ready artifact is not a verified local installation. */
export async function readEightReleasePreparation(expected?:string,reads:Reads=productionReads):Promise<string>{
 if(expected!==undefined&&!githubReleaseSha(expected))return 'Supply the full 40-character candidate commit SHA. Nothing changed.'
 expected=expected?.toLowerCase()
 const [main,host]=await Promise.all([tryRead(()=>reads.main()),tryRead(()=>reads.hosting())])
 const sha=githubReleaseSha(main?.sha)?main!.sha.toLowerCase():null
 const live=host?.live
 const ready=live?.state==='ready'&&live.status===200&&githubReleaseSha(live.sha)&&['database','accounts','media'].every(key=>live.checks?.[key as keyof typeof live.checks]===true)
 const observed=ready?live!.sha!.toLowerCase():null
 const lines=[
  'Canonical main: '+(sha??unknown),
  'Public full application: '+(observed?'ready · '+observed:live?.state==='blocked'?'blocked':live?.state==='unavailable'?'unavailable':unknown),
 ]
 if(observed&&sha)lines.push(observed===sha?'Public readiness reports the current main SHA.':'Public readiness reports a different SHA; current main is not verified live.')
 if(!sha)return [...lines,'GitHub main could not be verified. No package readiness conclusion. Nothing changed.'].join('\n')
 if(expected&&expected!==sha)return [...lines,'Requested SHA differs from current main. Inspect the new revision before acting. Nothing changed.'].join('\n')
 const prod=main?.check?.sha?.toLowerCase()===sha?check(main.check.state):unknown
 const security=await tryRead(()=>reads.security(sha,'main'))
 const sec=security?.sha?.toLowerCase()===sha?check(security.state):unknown
 lines.push('Exact main Production: '+prod+' · Security: '+sec)
 if(prod!=='passed'||sec!=='passed')return [...lines,'Both exact checks must pass before package inspection. Nothing changed.'].join('\n')
 // The package reader independently rechecks current main and both checks.
 const pkg=await tryRead(()=>reads.package(sha))
 if(!pkg||pkg.sha!==sha)lines.push('Windows package: unverified (main or evidence may have changed).')
 else if(pkg.status==='ready'){
  const complete=Number.isSafeInteger(pkg.runId)&&Number.isSafeInteger(pkg.artifactId)&&pkg.runId!>0&&pkg.artifactId!>0&&pkg.artifactName==='weave-windows-candidate-'+sha&&typeof pkg.artifactDigest==='string'&&/^sha256:[a-f0-9]{64}$/i.test(pkg.artifactDigest)
  if(complete)lines.push('Windows package: exact GitHub artifact available · run '+pkg.runId+' · artifact '+pkg.artifactId+' · '+pkg.artifactDigest)
  else lines.push('Windows package: incomplete artifact identity or digest; not verified for staging.')
 }else lines.push('Windows package: '+(['missing','building','failed','artifact_missing'].includes(pkg.status)?pkg.status:unknown))
 lines.push('GitHub metadata is not local archive verification, backup, migration rehearsal, worker pairing or permission to deploy. Inspect A Time Release Workshop for the next approved movement. Nothing changed.')
 return lines.join('\n')
}
