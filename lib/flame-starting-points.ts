import {flameHumanContacts} from '@/lib/flame-human-contact'
import type {FlameCapabilities,FlameCapability} from '@/lib/flame-capabilities'

const roleOrder:Record<string,string[]>={
 bridger:['draft-outreach','draft-tiktok','prospect'],
 agent:['distribution','track-task'],
 client:['folder','door-inspection'],
 admin:['release','code'],
 legion:['open-tasks'],
}

export function flameStartingPoints(role:string,caps:FlameCapabilities|null,isVisible:(href:string)=>boolean){
 if(!caps)return []
 const ids=[...(roleOrder[role]||[]),'teach','find']
 return ids.flatMap(id=>{
   const item=caps.actions.find(action=>action.id===id&&action.available&&(!action.href||isVisible(action.href)))
   return item?[item]:[]
 }).slice(0,3)
}

export function flameContextTools(role:string,caps:FlameCapabilities|null,isVisible:(href:string)=>boolean){
 if(!caps)return []
 const available=caps.actions.filter(action=>action.available&&(!action.href||isVisible(action.href)))
 const image=available.find(action=>action.id==='create-image')
 const draft=available.find(action=>action.id==='draft-tiktok')??available.find(action=>action.id==='create-post')
 const find=available.find(action=>action.id==='find')
 const support=flameHumanContacts(role).some(contact=>isVisible(contact.href))
 const help:FlameCapability={id:'support',title:'Contact a department',detail:'See the departments you can contact. This does not send a message.',available:true,command:'Talk to Administrations'}
 return [...(find?[find]:[]),...(image?[image]:[]),...(draft?[{...draft,title:'Prepare a post'}]:[]),...(support?[help]:[])]
}
