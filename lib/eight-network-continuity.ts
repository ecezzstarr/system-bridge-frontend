import {hostingContinuityEvidence} from '@/lib/weave-hosting-continuity'

const observationLabel={ready:'ready on this public probe',blocked:'blocked on this public probe',unavailable:'unreachable on this public probe',unexpected:'unexpected response'} as const

/** Read-only public observations: no inference of modem, carrier or power from HTTP. */
export async function readEightNetworkContinuity(read=hostingContinuityEvidence,readOrigin?:()=>Promise<string>):Promise<string>{
 let observation:Awaited<ReturnType<typeof hostingContinuityEvidence>>|null=null
 try{observation=await read()}catch{/* Unknown is not a failed or healthy carrier */}
 let origin='No fresh authorized laptop receipt supplied.'
 if(readOrigin)try{origin=await readOrigin()}catch{/* Missing receipt is not proof of a fault */}
 const live=observation?.live
 const mode=observation?.mode
 const sha=typeof live?.sha==='string'&&/^[a-f0-9]{40}$/i.test(live.sha)?live.sha.toLowerCase():null
 const checkLabel=(value:unknown)=>value===true?'passed':value===false?'blocked':'not reported'
 return [
  'A Time · Network Continuity',
  'Public application: '+(live?observationLabel[live.state]+' · '+(live.status===null?'no HTTP response':'HTTP '+live.status):'not verified'),
  'Public release SHA: '+(sha??'not verified by this probe'),
  'Public readiness checks: database '+checkLabel(live?.checks?.database)+'; accounts '+checkLabel(live?.checks?.accounts)+'; media '+checkLabel(live?.checks?.media)+'. File Folder readiness is not assessed by this three-check instrument.',
  ...(observation?['Public probe time: '+observation.checkedAt,'Independent public information: '+(observation.independent.state==='live'?'responded': 'not verified on this probe')]:[]),
  mode==='public_only'?'Public information fallback only: private accounts, payments and workshops are not served there.':'Public reachability alone does not establish which network carried traffic or that every private workflow works.',
  'Appointed laptop receipt (separate observation): '+origin,
  'Compare the receipt’s local readiness and exact release to external readiness: local healthy with public unreachable warrants uplink or tunnel investigation, not an automatic release; local blocked warrants application investigation. If evidence is missing, the cause is unknown.',
  'Host cellular SIM, carrier, signal, remaining allowance, power and failover: not measured by this public probe.',
  'Next: ask an authorized host operator to check Windows cellular SIM readiness and connection status; test public access from a separate network with the phone hotspot off. Check carrier allowance independently.',
  'Keep an independent phone or other network available to reach the carrier when the server is offline. Use the carrier’s approved remote top-up route; this instrument cannot purchase data, switch networks or change host settings.',
  'For a measured budget, ask: estimate network data 2 GB over 24 hours, 30 days (decimal GB).',
  'Open /admin/hosting-continuity for the existing public checks. No network or payment settings changed.',
 ].join('\n')
}

export function networkBudgetReply(command:string):string|null{
 const match=command.trim().match(/^(?:please )?estimate network data (\d{1,6}(?:\.\d{1,3})?) GB over (\d{1,4}(?:\.\d{1,2})?) hours?,\s*(\d{1,3}) days?[.!?]*$/i)
 if(!match)return null
 const [gb,hours,days]=match.slice(1).map(Number)
 if(!(gb>0&&hours>=1&&hours<=744&&days>=1&&days<=365))return 'Use a positive measured data total, 1–744 observed hours, and 1–365 planning days. No settings changed.'
 const daily=gb/hours*24
 const forecast=daily*days
 const roundUp=(value:number)=>Math.ceil(value*100)/100
 return [
  'A Time · Data budget estimate (not carrier balance)',
  'Operator-supplied usage: '+gb+' GB over '+hours+' hours.',
  'Projected '+days+' days: '+roundUp(forecast).toLocaleString('en-US')+' GB at the same average rate.',
  'Planning target with 25% extra headroom: '+roundUp(forecast*1.25).toLocaleString('en-US')+' GB.',
  'Assumes a representative observation window; traffic, outages, media and metering may differ. Confirm actual carrier usage, expiry and costs. No data purchased.',
 ].join('\n')
}

export function networkContinuityIntent(command:string){
 return /^(?:please )?(?:check|show|inspect|report) (?:the |our |company |weave )?(?:network continuity|server connectivity|internet connection)(?: status| evidence| health)?[.!?]*$/i.test(command.trim())
}
