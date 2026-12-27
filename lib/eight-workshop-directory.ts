export const EIGHT_WORKSPACE_OPEN='weave:eight-workspace-open'

/** Eight can show these doors; each destination independently enforces access. */
export const EIGHT_WORKSHOPS=[
 {id:'foundry',label:'Native Foundry',href:'/admin/native-foundry',detail:'Build department pages and bounded tools. Review drafts before publishing.',aliases:['flame foundry','native formation','formation workshop','build a flame','build different flames']},
 {id:'training',label:'Flame Training',href:'/admin/flame-training',detail:'Evaluate Weave One and manage the private training and deployment path.',aliases:['flame training and deployment','training workshop','train weave one']},
 {id:'code',label:'Code Workshop',href:'/admin/code-workshop',detail:'Develop and review source changes with Eight.',aliases:['development workshop','source workshop']},
 {id:'github',label:'GitHub Workshop',href:'/admin/github-workshop',detail:'Review pull requests and exact commit checks before a protected merge.',aliases:['github','source control','git workshop']},
 {id:'computer',label:'Computer Workshop',href:'/admin/sovereign-server',detail:'Authorize a read-only inspection of the appointed Windows origin; ask Eight for the fresh receipt.',aliases:['laptop workshop','computer']},
 {id:'release',label:'Release Workshop',href:'/admin/release-workshop',detail:'Track verified revisions, approved releases and rollback evidence.',aliases:['deployment workshop','release station']},
 {id:'flame-provider',label:'Flame Provider',href:'/admin/flame-provider',detail:'Inspect reconciled gross usage settlements and actual activity counts without reading personal conversations.',aliases:['provider report','flame usage report']},
 {id:'registry',label:'Flame Registry',href:'/admin/origin-systems',detail:'Inspect distinct Flames and the state of their configured tools.',aliases:['origin systems','ai registry']},
 {id:'sunshine-support',label:'Sunshine support review',href:'/weave/lifestyles/sunshine/presence',detail:'Review participant-approved summaries, verify returning staff evidence, and open the claimable package desk. Issuance still requires A Time review.',aliases:['sunshine support cases','sunshine case queue','returning staff packages','sunshine staff packages']},
 {id:'launch-review',label:'Customer Door launch review',href:'/flame/launch',detail:'Review an internally submitted offer and its department evidence.',aliases:['launch review','launch cases']},
 {id:'guidance',label:'Company Guidance inbox',href:'/admin/company-guidance',detail:'Read and answer staff requests routed to the company positions.',aliases:['guidance inbox','staff messages']},
 {id:'clients',label:'Client communications',href:'/communications?tab=clients',detail:'Read and reply in the authorized Client channels.',aliases:['client messages','client inbox']},
 {id:'river',label:'River Outreach',href:'/admin/river-call-settings',detail:'Manage River’s enabled calling service. Contact consent is still required.',aliases:['river call settings','river calling']},
] as const

export type EightWorkshopPath=(typeof EIGHT_WORKSHOPS)[number]['href']

export function eightWorkshopGuide(command:string):{message:string;navigate?:EightWorkshopPath}|null{
 const text=command.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 if(/^(?:help|who are you|what can you do|what can eight do|show workshops|what workshops are here)$/.test(text)){
  return {message:'I’m Eight, the principal Flame of A Time. I can guide you to the Foundry, Flame Training, Code Workshop, GitHub Workshop, Release Workshop, Computer Workshop, Flame Registry and River Outreach. Development and live system inspection require an appointed operator. Workshop approval still governs every change.'}
 }
 const navigation=text.replace(/^(?:please )?(?:open|go to|take me to) (?:the )?/,'')
 if(text!==navigation&&/^(?:build a flame|build different flames)$/.test(navigation))return null
 const target=EIGHT_WORKSHOPS.find(item=>item.label.toLowerCase()===navigation||item.aliases.some(alias=>alias===navigation))
 if(!target)return null
 // Creation requests can be explained without silently entering or modifying a workshop.
 if(navigation.startsWith('build '))return {message:'A Time’s Native Foundry is where Administrations drafts department tools. Use Flame Training for model evaluation and the Flame Registry for existing abilities. No Flame or tool has been created.'}
 return {message:'Opening '+target.label+'. Its own authorization still applies.',navigate:target.href}
}
