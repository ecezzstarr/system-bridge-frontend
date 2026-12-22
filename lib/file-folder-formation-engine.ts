import type {FormationMaterial,GeneratedPartProposal} from './file-folder-generative-formation'
export type FormationNode={id:string;name:string;kind:'foundation'|'structure'|'interface'|'energy'|'environment'|'network';material:FormationMaterial;position:[number,number,number];size:[number,number,number];dependencies:string[]}
export type FormationDesign={version:1;summary:string;nodes:FormationNode[];risks:string[];assumptions:string[];questions:string[];readiness:'conceptual';textureSeed:number}
const patterns=[
 {match:/\b(lab(?:oratory)?|electrolytes?|research|quality control)\b/i,name:'Laboratory',kind:'structure' as const,material:'glass' as const},
 {match:/\b(manufactur\w*|production line|factory|assembly line|processing plant)\b/i,name:'Production line',kind:'structure' as const,material:'metal' as const},
 {match:/\b(packag\w*|bottl\w*|dispatch|distribution)\b/i,name:'Packaging and dispatch',kind:'network' as const,material:'metal' as const},
 {match:/farm|food|crop|agricultur|garden|fish/i,name:'Cultivation',kind:'environment' as const,material:'vegetation' as const},
 {match:/water|river|\bsea\b|ocean|float|underwater/i,name:'Water circulation',kind:'environment' as const,material:'water' as const},
 {match:/power|electric|solar|energy|battery/i,name:'Energy distribution',kind:'energy' as const,material:'energy' as const},
 {match:/market|shop|sell|commerce|store/i,name:'Market interface',kind:'interface' as const,material:'glass' as const},
 {match:/hospital|clinic|health/i,name:'Health operations',kind:'interface' as const,material:'glass' as const},
 {match:/network|communicat|internet|platform|social/i,name:'Connection network',kind:'network' as const,material:'light' as const},
 {match:/transport|vehicle|road|travel|route/i,name:'Movement routes',kind:'network' as const,material:'metal' as const},
 {match:/home|house|building|city|tower|room/i,name:'Habitable structure',kind:'structure' as const,material:'stone' as const},
 {match:/\bai\b|intelligen|automat|robot/i,name:'Intelligence interface',kind:'interface' as const,material:'light' as const},
]
function seed(text:string){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0}
export function deriveFormationDesign(proposal:GeneratedPartProposal):FormationDesign{
 const text=proposal.name+' '+proposal.prompt
 const found=patterns.filter(p=>p.match.test(text)).slice(0,8)
 const selected=found.length?found:[{name:'Custom structure',kind:'structure' as const,material:'custom' as const}]
 const base:FormationNode={id:'foundation',name:'Foundation',kind:'foundation',material:proposal.materials[0]||'custom',position:[0,0,0],size:[6,0.5,6],dependencies:[]}
 const finishes=proposal.materials.filter(m=>m!=='custom')
 const nodes=[base,...selected.map((part,i):FormationNode=>{
   const row=Math.floor(i/3)
   const columns=Math.min(3,selected.length-row*3)
   return {
     id:'node-'+(i+1),name:part.name,kind:part.kind,material:finishes.length?finishes[i%finishes.length]:part.material,
     position:[((i%3)-(columns-1)/2)*2.3,1,(row-(Math.ceil(selected.length/3)-1)/2)*1.7],
     size:[1.5,1.3,1.5],dependencies:['foundation'],
   }
 })]
 const risks=['The visual composition is not a physical engineering validation.']
 if(/float|fly|gravity|teleport|time travel|perpetual|impossible/i.test(text))risks.push('Extraordinary physical behavior requires independent feasibility evidence.')
 if(/hospital|medical|patient|national|government|identity/i.test(text))risks.push('Regulated operation requires qualified oversight and authorization.')
 return {version:1,summary:proposal.purpose,nodes,risks,assumptions:['Dimensions and positions are conceptual visualization units, not construction measurements.'],questions:['What scale and operating conditions are required?','Which real-world capabilities must be verified?'],readiness:'conceptual',textureSeed:seed(text)}
}
