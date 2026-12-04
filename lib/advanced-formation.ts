/** Declarative, bounded geometry recipe. No code, URLs, credentials or external assets. */
export const FORMATION_STATIONS=[
 {id:'materials',name:'Material Engineering',detail:'Inspect the actual surface finish and light response.'},
 {id:'mechanical',name:'Mechanical Formation',detail:'Adjust the physical assembly and enclosure.'},
 {id:'environment',name:'Environmental Formation',detail:'Form a textured spatial workshop.'},
 {id:'intelligence',name:'Intelligence Integration',detail:'Connect design intent to the existing Flame Lab and code workshop.'},
 {id:'commissioning',name:'Infrastructure Commissioning',detail:'Save a design draft and review the original release mechanisms.'},
] as const
export const FORMATION_FINISHES=['porcelain-gold','brushed-metal','dark-stone'] as const
export const FORMATION_TARGETS=['a-time','standard','pro','premium','plus'] as const
export const FORMATION_LIGHTS=['warm','neutral','daylight'] as const
export const FORMATION_ASSEMBLIES=['ring-core','column-core','workstation'] as const
export type FormationRecipe={version:1;title:string;target:typeof FORMATION_TARGETS[number];finish:typeof FORMATION_FINISHES[number];lighting:typeof FORMATION_LIGHTS[number];assembly:typeof FORMATION_ASSEMBLIES[number];scale:number;stationCount:number}
export const DEFAULT_FORMATION_RECIPE:FormationRecipe={version:1,title:'Flame Lab formation',target:'a-time',finish:'porcelain-gold',lighting:'warm',assembly:'ring-core',scale:1,stationCount:5}
function option<T extends string>(input:unknown,values:readonly T[]):T{
 if(typeof input!=='string'||!values.includes(input as T))throw Error('Unsupported formation option.')
 return input as T
}
export function validateFormationRecipe(input:unknown):FormationRecipe{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Choose a formation recipe.')
 const r=input as Record<string,unknown>
 if(r.version!==1||typeof r.title!=='string'||r.title.trim().length<3||r.title.trim().length>100)throw Error('Name the versioned design (3–100 characters).')
 if(typeof r.scale!=='number'||!Number.isFinite(r.scale)||r.scale<.75||r.scale>1.5)throw Error('Scale must be between 0.75 and 1.5.')
 if(typeof r.stationCount!=='number'||!Number.isInteger(r.stationCount)||r.stationCount<1||r.stationCount>5)throw Error('Choose 1–5 stations.')
 const target=option(r.target,FORMATION_TARGETS),finish=option(r.finish,FORMATION_FINISHES)
 if(target==='plus'&&finish!=='porcelain-gold')throw Error('Preserve the official Plus white-and-gold finish.')
 return {version:1,title:r.title.trim(),target,finish,lighting:option(r.lighting,FORMATION_LIGHTS),assembly:option(r.assembly,FORMATION_ASSEMBLIES),scale:r.scale,stationCount:r.stationCount}
}
