/** Optional service booking preferences are recorded as a requested time,
 * not availability or a confirmed appointment. Existing order status remains
 * requested. Product and exchange offers never acquire a booking meaning. */
export type ServicePreferenceResult={ok:true;note:string}|{ok:false;error:string}
export function servicePreferenceNote(offerType:unknown,fields:{date:string;time:string;zone:string;note:string}):ServicePreferenceResult{
 const {date,time,zone,note}=fields
 if(offerType!=='service')return {ok:true,note}
 if(!date&&!time&&!zone)return {ok:true,note}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!zone||zone.length>60||/[\r\n]/.test(zone))
  return {ok:false,error:'Choose a preferred calendar date and time, and enter your time zone; or leave all three blank.'}
 const parsed=new Date(date+'T00:00:00Z')
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)
  return {ok:false,error:'Choose a valid calendar date.'}
 return {ok:true,note:'Preferred service appointment (requested, not confirmed): '+date+' '+time+' ('+zone+').'+(note?'\n'+note:'')}
}
