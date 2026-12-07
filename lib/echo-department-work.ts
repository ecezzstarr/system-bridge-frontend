import type {NextRequest} from 'next/server'
import {echoStabilityIntent,echoStabilitySnapshot,runEchoStability} from '@/lib/echo-stability-work'
import {echoClientIntent,echoClientSnapshot,runEchoClient} from '@/lib/echo-client-work'
import {echoTimeIntent,echoTimeSnapshot,runEchoTime} from '@/lib/echo-time-work'

export type EchoDepartmentRole='agent'|'client'|'admin'
type WorkContext={requestId:string;focus:string|null}
type WorkResult={text:string;performed:boolean;focus?:string|null}
type RunDepartmentWork=(request:NextRequest,userId:string,context:WorkContext)=>Promise<WorkResult>

/** The authenticated role selects an adapter; neither a model nor the browser can choose one. */
export function echoDepartmentRole(role:string):EchoDepartmentRole|null{
  return role==='agent'||role==='client'||role==='admin'?role:null
}
export function departmentWorkForMessage(role:EchoDepartmentRole,message:string):RunDepartmentWork|null{
  const resume=/^(?:pick up where we left off|where did we leave off|resume my work)[.!?]*$/i.test(message.trim())
  if(role==='agent'){
    const intent=echoStabilityIntent(resume?'Resume my Stability work':message)
    return intent?(req,user,context)=>runEchoStability(req,user,intent,context):null
  }
  if(role==='client'){
    const intent=echoClientIntent(resume?'Resume my File Folder work':message)
    return intent?(req,user,context)=>runEchoClient(req,user,intent,context):null
  }
  const intent=echoTimeIntent(resume?'Resume my release review':message)
  return intent?(req,user,context)=>runEchoTime(req,user,intent,context):null
}
export async function echoDepartmentSnapshot(role:EchoDepartmentRole,request:NextRequest,userId:string){
  if(role==='agent')return await echoStabilitySnapshot(userId)
  if(role==='client')return await echoClientSnapshot(userId,request)
  return await echoTimeSnapshot(userId,request)
}

/** Do not pass a malformed private note to an external model for interpretation. */
export function isDepartmentNoteRequest(role:EchoDepartmentRole,message:string){
  return role==='agent'?/^(?:save|record|set|note) (?:my )?(?:private )?(?:next step|delivery prep(?:aration)?)\b/i.test(message):
    role==='client'?/^(?:save|record|set) (?:my |the )?build next step\b/i.test(message):
    /^(?:(?:save|record|set) (?:my |the )?)?(?:release next step|next release step)\b/i.test(message)
}
