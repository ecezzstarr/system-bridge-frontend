/** A live company event is a calendar state, not a mandate for every room
 * to present its effects. Only dedicated event routes use that presentation. */
export function isFlamePresentationRoute(path:string){
  return ['/event','/client/event','/flame-event','/system-switch/flame-event','/client/system-switch/flame-event'].some(base=>path===base||path.startsWith(base+'/'))
}
export function isMeaningfulPresenceMotion(detail:{kind:string;confirmed?:boolean}){
  return detail.confirmed===true&&['confirmation','emergence','value','ignition'].includes(detail.kind)
}
