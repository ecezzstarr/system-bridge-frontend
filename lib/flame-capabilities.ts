import {flameVisualBriefsFor} from '@/lib/flame-visual-briefs'

/** Role-scoped discovery; never an authorization or model execution mechanism. */
export type FlameCapability={id:string;title:string;detail:string;available:boolean;command?:string;href?:string;compose?:boolean}
export type FlameCapabilities={modelStatus:string;actions:FlameCapability[]}
export function flameCapabilities(role:string,webConfigured:boolean,creative:{image:boolean;text:boolean}):FlameCapabilities{
 const roles=['admin','bridger','agent','client','legion']
 if(!roles.includes(role))return {modelStatus:'Weave One is not active in operational conversation',actions:[]}
 const actions:FlameCapability[]=[
 {id:'track-task',title:'Track a task',detail:'Save a private follow-up without running or scheduling it.',available:true,command:'Track: ',compose:true},
 {id:'open-tasks',title:'My open tasks',detail:'Resume work you chose to track. Private to your account.',available:true,command:'My tasks'},
 {id:'recent-tasks',title:'Recent task activity',detail:'See recent open, completed and cancelled records.',available:true,command:'Recent tasks'},
 {id:'find',title:'Find a workshop',detail:'Describe the work you want to do; see registered environments.',available:true,command:'find ',compose:true},
 {id:'reflection',title:'Reflect on an experience',detail:'Develop your own understanding of an event and its outcome. Private account conversation; not a workshop action.',available:true,command:'reflect: ',compose:true},
 {id:'practice',title:'Learn through practice',detail:'Try short reading, arithmetic and operational evidence exercises at your own pace.',available:true,command:'practice'},
 {id:'describe',title:'Describe me',detail:'Revisit the experience you chose to record, without inferred identity or feelings.',available:true,command:'describe me'},
 {id:'teach',title:'Understand Weave',detail:'Learn about departments, positions and participation.',available:true,command:'What is Weave?'},
 {id:'web',title:'Public research',detail:'Search a public topic; source excerpts need verification.',available:webConfigured,command:'web search: ',compose:true},
 {id:'create-image',title:'Create an image',detail:'Prepare a brief for the configured image tool. Review units and processing before proceeding.',available:creative.image,href:'/image-workshop/production'},
 {id:'create-post',title:'Prepare a post',detail:'Draft text without publishing it. Review units and processing before proceeding.',available:creative.text,href:'/image-workshop/production'},
 {id:'creative',title:'Creative Production',detail:'A Time provides image and writing tools. External processing requires your consent.',available:creative.image||creative.text,href:'/image-workshop/production'},
 ]
 if(role!=='admin')for(const design of flameVisualBriefsFor(role))actions.push({
  id:design.id,title:design.label,detail:'Private image draft. Only your non-confidential brief is sent to the tool.',
  available:creative.image,command:'generate image '+design.id+' with provider: ',compose:true,
 })
 if(role==='admin')actions.unshift({id:'phone-setup',title:'Phone Setup Workshop',detail:'Ask Flame to prepare this Android phone for a private staging preview.',available:true,command:'set up this phone'},{id:'training',title:'Train Weave One',detail:'Open native training, evaluation and private pilot deployment. Appointed access required.',available:true,href:'/admin/flame-training'},{id:'release',title:'Inspect production',detail:'Check recorded release and worker evidence; appointed access required.',available:true,command:'check production status'},{id:'code',title:'Code Workshop',detail:'Inspect, review and authorize source changes in its own workshop.',available:true,href:'/admin/code-workshop'})
 if(role==='bridger')actions.unshift({id:'prospect',title:'Check daily prospect',detail:'Read the actual daily prospect record.',available:true,command:'check daily free prospect'},{id:'claim',title:'Claim daily free prospect',detail:'Review and confirm the free claim in Echo. No outreach is sent.',available:true,command:'claim my daily free prospect'})
 if(role==='bridger')actions.push(
   {id:'draft-outreach',title:'Draft a first message',detail:'Prepare private text to review. No contact is made.',available:true,command:'draft my first message'},
   {id:'draft-tiktok',title:'Draft a TikTok post',detail:'Prepare a script to review. Nothing is published.',available:true,command:'draft a TikTok post'},
 )
 if(role==='agent')actions.unshift({id:'distribution',title:'Inspect distribution',detail:'Read recorded outlets and stock.',available:true,command:'check distribution status'})
 if(role==='client')actions.unshift({id:'folder',title:'Inspect File Folder',detail:'Review recorded active systems and unfinished construction.',available:true,command:'check file folder status'},{id:'door-inspection',title:'Inspect Customer Door',detail:'Read recorded offers and orders without treating them as settled revenue.',available:true,command:'check customer door'},{id:'connection-inspection',title:'Inspect module connections',detail:'Distinguish active recorded routes and missing runtime adapters.',available:true,command:'check module connections'},{id:'work-inspection',title:'Inspect system work',detail:'Review registered functions, work records and received events.',available:true,command:'check system work queues'},{id:'folder-work',title:'File Folder systems',detail:'Open your private environment and its owner-authorized tools.',available:true,href:'/client/system-switch'})
 return {modelStatus:'Weave One is in evaluation; general native language inference is not active',actions}
}
