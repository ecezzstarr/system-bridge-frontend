'use client'
import {useId} from 'react'
import {equipmentForm,type EquipmentRecord} from '@/lib/file-folder-equipment'

const photoPosition={gateway:[0,0],interface:[1,0],data:[2,0],network:[3,0],power:[4,0],precision:[0,1],media:[1,1],automation:[2,1],facility:[3,1],material:[4,1]} as const
const palette={gateway:'#bd9652',interface:'#3cc4be',data:'#60a5db',network:'#60b7a4',power:'#d29b49',precision:'#aa97d4',media:'#b476a5',automation:'#3bafc4',facility:'#899e99',material:'#9c8260'} as const
/** A compact, hardware-like isometric illustration, not a photograph or
 * independent proof of functionality. Geometry changes with the part family,
 * and the machine's fitted modules and progress are driven by stored records. */
export function EquipmentRender({item,mode='part',progress,installed=0,compact=false}:{item:EquipmentRecord;mode?:'part'|'blueprint'|'build';progress?:number;installed?:number;compact?:boolean}){
 const id=useId().replace(/:/g,'')
 const f=equipmentForm(item),accent=palette[f],url=(suffix:string)=>'url(#'+id+suffix+')'
 const [photoColumn,photoRow]=photoPosition[f]
 const bolts=[[66,114],[254,114],[66,169],[254,169]]
 const baseFront='70,145 250,145 278,169 43,169'
 const ticks=Array.from({length:9},(_,i)=>70+i*22)
 const box=(x:number,y:number,w:number,h:number,d=15)=><g><path d={`M${x} ${y}l${d} -${d}h${w}l-${d} ${d}z`} fill={url('top')} stroke="#adb5b8" strokeWidth=".8"/><path d={`M${x+w} ${y}l${d} -${d}v${h}l-${d} ${d}z`} fill={url('side')} stroke="#4e6369" strokeWidth=".8"/><rect x={x} y={y} width={w} height={h} rx="2" fill={url('metal')} stroke="#819095" strokeWidth=".8"/><rect x={x+1} y={y+1} width={Math.max(1,w-2)} height={Math.max(1,h-2)} rx="2" fill={url('grain')} opacity=".18"/></g>
 const screen=(x:number,y:number,w:number,h:number)=><g><rect x={x} y={y} width={w} height={h} rx="3" fill="#102b34" stroke="#a6c1bd" strokeWidth="1.2"/>{Array.from({length:4},(_,i)=><path key={i} d={`M${x+6} ${y+7+i*(h-11)/4}h${w-12-(i%2)*9}`} stroke={accent} strokeWidth="1.3" opacity={.5+i*.1}/>)}</g>
 const render=()=>{
  if(f==='gateway')return <g>{box(93,65,28,75,18)}{box(204,65,28,75,18)}{box(93,48,139,19,18)}<path d="M121 70h83v70h-83z" fill="#12313a" stroke={accent} strokeWidth="2"/><path d="M130 78h65v62h-65z" fill={url('glass')} stroke="#83b7bd"/><path d="M161 80v60" stroke="#d1ebe7"/>{screen(99,90,16,27)}{screen(210,90,16,27)}<path d="M130 68h65" stroke={accent} strokeWidth="3"/></g>
  if(f==='interface'||f==='media')return <g>{box(106,110,122,30,14)}<path d="M128 106l-9-58 111-14 8 65z" fill={url('metal')} stroke="#819095" strokeWidth="2"/><path d="M130 99l-7-43 102-13 6 48z" fill="#152b34" stroke={accent} strokeWidth="2"/><path d="M137 79l14-12 13 5 11-10 14 12 26-16" fill="none" stroke={accent} strokeWidth="2"/>{[0,1,2].map(i=><rect key={i} x={139+i*25} y="116" width="20" height="6" rx="2" fill={accent}/>)}<path d="M114 132h100" stroke="#56666d" strokeWidth="2"/></g>
  if(f==='network')return <g>{[0,1,2].map(i=><g key={i}>{box(83+i*58,65+i*8,47,64,12)}<path d={`M${90+i*58} ${84+i*8}h32m-32 9h32m-32 9h32`} stroke="#233e43" strokeWidth="3"/><circle cx={96+i*58} cy={118+i*8} r="3" fill={accent}/></g>)}<path d="M107 136v10h59v-3m0 3h58v-2" stroke={accent} strokeWidth="3" fill="none"/></g>
  if(f==='precision')return <g>{box(105,71,117,72,16)}<circle cx="163" cy="99" r="23" fill="#243d48" stroke="#a7b3b5" strokeWidth="3"/><circle cx="163" cy="99" r="16" fill={url('glass')} stroke={accent} strokeWidth="2"/>{[0,1,2,3].map(i=><path key={i} d="M163 80v6" stroke="#d5ebeb" transform={`rotate(${i*90} 163 99)`}/>)}<path d="M163 99l10-12" stroke="#fff" strokeWidth="2"/><path d="M134 130h59" stroke={accent} strokeWidth="4"/></g>
  if(f==='power')return <g>{box(92,72,143,69,15)}{[0,1,2].map(i=><g key={i}><circle cx={122+i*41} cy="102" r="17" fill={url('side')} stroke="#bdc5c1" strokeWidth="3"/>{[0,1,2,3,4,5].map(n=><path key={n} d={`M${122+i*41} 89q13 7 6 16`} stroke={accent} strokeWidth="3" fill="none" transform={`rotate(${n*60} ${122+i*41} 102)`}/>)}<circle cx={122+i*41} cy="102" r="4" fill="#dce6de"/></g>)}<path d="M110 133h108" stroke={accent} strokeWidth="3"/></g>
  if(f==='automation')return <g>{box(97,65,133,76,16)}{box(124,42,72,71,11)}{screen(137,56,44,36)}<path d="M100 125h27v-10m69 0v10h30" stroke={accent} fill="none" strokeWidth="3"/>{[0,1,2,3].map(i=><rect key={i} x={109+i*31} y="131" width="20" height="4" fill="#2b4448"/>)}<circle cx="188" cy="98" r="4" fill={accent}/></g>
  if(f==='data')return <g>{box(111,41,106,101,18)}{[0,1,2,3,4].map(i=><g key={i}><rect x="119" y={49+i*17} width="90" height="12" rx="3" fill="#283d47" stroke="#a4b6b6"/><rect x="125" y={53+i*17} width="53" height="3" fill="#536d73"/><circle cx="196" cy={55+i*17} r="2.5" fill={accent}/></g>)}</g>
  if(f==='facility')return <g>{box(82,88,61,52,24)}{box(144,54,87,86,22)}{Array.from({length:5},(_,i)=><rect key={i} x={151+i*15} y="66" width="10" height="52" fill={url('glass')} stroke="#779b9d"/>)}<path d="M83 137h149" stroke={accent} strokeWidth="3"/><rect x="91" y="99" width="45" height="28" fill="#234149"/><path d="M98 105h30m-30 7h30m-30 7h30" stroke="#9ab4b1" strokeWidth="1.4"/></g>
  return <g>{box(92,78,145,64,22)}<path d="M106 86h116v43H106z" fill="#8a9da0" stroke="#283f45" strokeWidth="2"/>{[0,1,2,3].map(i=><g key={i}><rect x={114+i*27} y="91" width="18" height="30" rx="2" fill={url('side')} stroke="#a3b7b8"/><path d={`M${118+i*27} 98h10m-10 8h10m-10 8h10`} stroke="#d6dfd9"/></g>)}<path d="M106 80h116" stroke={accent} strokeWidth="3"/></g>
 }
 const percent=typeof progress==='number'&&Number.isFinite(progress)?Math.min(100,Math.max(0,progress)):null
 return <div data-equipment-render={f} data-equipment-mode={mode} className={'relative overflow-hidden border border-[#a9bdba] bg-[#e7e5e1] '+(compact?'rounded-lg':'rounded-xl')}>
  <div className={'flex items-center justify-center '+(!compact&&mode!=='part'?'grid grid-cols-2 gap-1 p-1':'')}>
   <div role="img" aria-label={f+' equipment concept render'} data-equipment-photo={f} style={{backgroundImage:'url(/weave/file-folder/assets/equipment-photo-atlas.webp)',backgroundSize:'500% auto',backgroundPosition:(photoColumn*25)+'% '+(photoRow?'91%':'9%'),backgroundRepeat:'no-repeat',aspectRatio:'307/400',width:'100%',maxWidth:compact?100:mode==='part'?180:165}} className={compact?'w-full max-w-[100px]':mode==='part'?'w-full max-w-[192px]':'w-full max-w-[165px] justify-self-center'}/>
  <svg viewBox="0 0 320 190" aria-hidden="true" className={compact||mode==='part'?'hidden':'block w-full max-h-52'} xmlns="http://www.w3.org/2000/svg">
   <defs>
    <linearGradient id={id+'bg'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f3f6f2"/><stop offset="1" stopColor="#b3c0bd"/></linearGradient>
    <linearGradient id={id+'metal'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f4f5ee"/><stop offset=".35" stopColor="#c9d0ca"/><stop offset=".55" stopColor="#858f8e"/><stop offset=".78" stopColor="#e0e5df"/><stop offset="1" stopColor="#9daaa6"/></linearGradient>
    <linearGradient id={id+'top'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fffef6"/><stop offset="1" stopColor="#a3b2ae"/></linearGradient>
    <linearGradient id={id+'side'}><stop stopColor="#768986"/><stop offset="1" stopColor="#344b52"/></linearGradient>
    <linearGradient id={id+'glass'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#bee4dc" stopOpacity=".9"/><stop offset=".48" stopColor="#3b737b"/><stop offset="1" stopColor="#1c3d48"/></linearGradient>
    <filter id={id+'shadow'}><feGaussianBlur stdDeviation="5"/></filter>
    <pattern id={id+'grain'} width="112" height="112" patternUnits="userSpaceOnUse"><image href="/weave/materials/machined-aluminum.webp" width="112" height="112" preserveAspectRatio="xMidYMid slice"/></pattern>
    <pattern id={id+'grid'} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0v22" fill="none" stroke="#82958e" strokeOpacity=".25"/></pattern>
   </defs>
   <rect width="320" height="190" fill={url('bg')}/><rect width="320" height="190" fill={url('grid')}/>
   <path d="M16 21v-10h22m244 0h22v10M16 166v12h22m244 0h22v-12" stroke="#80958d" strokeWidth="1.2" fill="none"/>
   <ellipse cx="161" cy="163" rx="116" ry="14" fill="#354945" opacity=".45" filter={url('shadow')}/>
   <path d="M43 169h235v9H43z" fill={url('side')}/><polygon points={baseFront} fill={url('top')} stroke="#859a92"/>
   <path d="M52 165h217" stroke="#e7f2ec" strokeWidth="1.5"/>
   {ticks.map(x=><path key={x} d={`M${x} 172v4`} stroke="#98b2ac"/>)}
   {render()}
   {bolts.map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="2" fill="#718880" stroke="#e9eeea"/>)}
   {mode==='blueprint'&&<g stroke="#618177" strokeDasharray="3 3" fill="none"><path d="M63 38v106m200-106v106M63 34h200"/><path d="M60 34l6 4m194-4l6-4"/></g>}
   {mode==='build'&&<g>{Array.from({length:Math.min(6,Math.max(0,installed))},(_,i)=><rect key={i} x={80+i*28} y="152" width="20" height="8" rx="2" fill={accent} stroke="#3b5b59"/>)}{percent!==null&&<><rect x="54" y="181" width="212" height="4" rx="2" fill="#80948e"/><rect x="54" y="181" width={212*percent/100} height="4" rx="2" fill={accent}/></>}</g>}
  </svg>
  </div>
  {!compact&&<span className="absolute left-2 top-2 rounded-sm border border-[#6f8881]/40 bg-white/85 px-1.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#36534d]">{mode==='blueprint'?'Blueprint concept':mode==='build'?'Assembly model':'Equipment concept'}</span>}
 </div>
}
