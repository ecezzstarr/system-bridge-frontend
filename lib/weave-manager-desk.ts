export type ManagerDeskSignal = {
  panel:'support'|'tasks'|'attention'|'team'
  title:string
  detail:string
  action:string
}

export function regionalDeskSignal(input:{
  teamCount:number; missingCheckins:number; pendingReviews:number;
  supportCases:number|null; needsHelp:number
}):ManagerDeskSignal {
  const {teamCount,missingCheckins,pendingReviews,supportCases,needsHelp}=input
  if((supportCases??0)>0)return {panel:'support',title:'Work support needs attention',
    detail:`${supportCases} ${supportCases===1?'case is':'cases are'} open or still being followed up.`,action:'Open support'}
  if(needsHelp>0)return {panel:'attention',title:'Someone may need your help',
    detail:`${needsHelp} ${needsHelp===1?'check-in flags':'check-ins flag'} a need for support.`,action:'Review check-ins'}
  if(pendingReviews>0)return {panel:'tasks',title:'Work is ready for review',
    detail:`${pendingReviews} ${pendingReviews===1?'assignment is':'assignments are'} waiting for your decision.`,action:'Review work'}
  if(missingCheckins>0)return {panel:'attention',title:'Follow up on check-ins',
    detail:`${missingCheckins} ${missingCheckins===1?'team member has':'team members have'} not checked in today.`,action:'See who is waiting'}
  if(supportCases===null)return {panel:'support',title:'Support records aren’t available',
    detail:'Check again before assuming no one needs help.',action:'Open support'}
  if(!teamCount)return {panel:'team',title:'Your team isn’t assigned yet',
    detail:'Check which staff Administrations has assigned to your region.',action:'View team'}
  return {panel:'team',title:'Start with your team',
    detail:'No open support cases, submitted tasks or missing check-ins in the current records.',action:'View team'}
}
