type ContactPosition='admin'|'mandate'|'forensic'|'lawyer'|'bridger'
export type FlameHumanContact={
 id:string;label:string;href:string;
 thread?:{endpoint:'/api/company-guidance'|'/api/client/messages';position:ContactPosition}
}
const guidancePositions=[
 ['admin','A Time · Administrations','admin'],
 ['mandate','Mandate','mandate'],
 ['forensic','Forensics','forensic'],
 ['lawyer','Attorney','lawyer'],
] as const
export function flameHumanContacts(role:string|undefined):FlameHumanContact[]{
 const staff=role==='agent'||role==='bridger'
 if(!staff&&role!=='client')return []
 const endpoint=staff?'/api/company-guidance':'/api/client/messages'
 const prefix=staff?'/company-chat':'/client/chat'
 const contacts:FlameHumanContact[]=guidancePositions.map(([id,label,position])=>({
  id,label,href:prefix+'/'+position,thread:{endpoint,position},
 }))
 if(role==='agent')contacts.push({id:'hope',label:'Hope · Approved Bridgers',href:'/communications?tab=bridgers'})
 if(role==='bridger')contacts.push(
  {id:'stability',label:'Stability · Approved Agents',href:'/communications?tab=agents'},
  {id:'dream',label:'Dream Lovely · Your referred Clients',href:'/communications?tab=clients'},
 )
 if(role==='client')contacts.push({id:'hope',label:'Hope · Your Bridger',href:'/client/chat/bridger',thread:{endpoint:'/api/client/messages',position:'bridger'}})
 return contacts
}
export function flameHumanContactIntent(role:string|undefined,value:string){
 const q=value.trim().toLowerCase().replace(/[.!?]+$/,'')
 const match=q.match(/^(?:echo[, ]+)?(?:please )?(?:(?:i (?:want|need) to |can i |let me )?(?:speak (?:with|to)|talk (?:with|to)|contact|reach)|connect me (?:to|with))\s+(?:the )?(.+)$/)
 if(!match)return undefined
 const person=match[1].trim()
 const contact=person==='a time'||person==='administration'||person==='administrations'?'admin'
  :person==='mandate'?'mandate':person==='forensics'?'forensic':person==='attorney'?'lawyer'
  :person==='hope'||person==='my bridger'?'hope':person==='stability'||person==='my agent'?'stability'
  :person==='dream lovely'||person==='my clients'?'dream':null
 if(!contact)return undefined
 return flameHumanContacts(role).find(item=>item.id===contact)??null
}
