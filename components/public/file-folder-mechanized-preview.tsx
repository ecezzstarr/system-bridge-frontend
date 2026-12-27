'use client'

import {Component,Suspense,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {useFrame} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import * as THREE from 'three'
import type {Group} from 'three'
import {AdaptiveCanvas} from '@/components/world/adaptive-canvas'
import {CityMaterial} from '@/components/system-switch/file-folder-city-material'
import {FileFolderLuxuryMaterial} from '@/components/system-switch/file-folder-luxury-material'
import {EnterpriseWaterMaterial} from '@/components/system-switch/file-folder-enterprise-surfaces'
import {EnterpriseWorkshopInterior} from '@/components/system-switch/file-folder-enterprise-interior'

import {EnterpriseMaterialLighting} from '@/components/system-switch/file-folder-material-lighting'
import {FileFolderWorkshopRoom} from '@/components/system-switch/file-folder-workshop-room'

export type PublicFileFolderTier='standard'|'pro'|'premium'|'plus'

type Finish={base:string;roof:string;trim:string;glass:string;sky:string;floor:string;glow:string;height:number;stations:number}
const FINISH:Record<PublicFileFolderTier,Finish>={
 standard:{base:'#b1a995',roof:'#6a805e',trim:'#d5b87b',glass:'#d3ebdf',sky:'#b1dacc',floor:'#8c9b83',glow:'#badf9b',height:3.25,stations:3},
 pro:{base:'#28476c',roof:'#5687b1',trim:'#d1b67d',glass:'#a6dffc',sky:'#284d75',floor:'#354c61',glow:'#67d9fa',height:5.2,stations:4},
 premium:{base:'#171920',roof:'#3c3133',trim:'#caa464',glass:'#e0bc83',sky:'#191723',floor:'#3d3534',glow:'#e9b86c',height:6.7,stations:5},
 plus:{base:'#f5f3eb',roof:'#ffffff',trim:'#caab70',glass:'#e5faff',sky:'#d5e9fa',floor:'#dfe5e4',glow:'#a3eaff',height:7.5,stations:6},
}

/**
 * Public architectural models only: no Client session, ledger, build records,
 * simulated transactions, employee activity or income.
 */
function Surface({tier,kind='structure'}:{
 tier:PublicFileFolderTier;kind?:'structure'|'metal'|'glass'|'floor'
}){
 const f=FINISH[tier]
 const tint=kind==='structure'?f.base:kind==='metal'?f.trim:kind==='floor'?f.floor:f.glass
 if(tier==='plus')return <FileFolderLuxuryMaterial
  color={tint} gold={kind==='metal'} glass={kind==='glass'}/>
 if(kind==='glass')return <meshPhysicalMaterial
  color={f.glass} transparent opacity={.65} roughness={.13}
  metalness={.08} clearcoat={.85} clearcoatRoughness={.13}/>
 return <CityMaterial kind={kind==='floor'?'paving':kind==='structure'?'warm':'metal'}
  tint={tint} tileX={kind==='floor'?3:1} tileY={kind==='structure'?2:1}/>
}

function makeGearShape(teeth:number){
 const shape=new THREE.Shape()
 for(let i=0;i<teeth*4;i++){
  const a=i/(teeth*4)*Math.PI*2
  const r=i%4===1||i%4===2?.69:.59
  if(i===0)shape.moveTo(Math.cos(a)*r,Math.sin(a)*r)
  else shape.lineTo(Math.cos(a)*r,Math.sin(a)*r)
 }
 shape.closePath()
 const hole=new THREE.Path()
 hole.absarc(0,0,.16,0,Math.PI*2,true)
 shape.holes.push(hole)
 return shape
}

function MechanizedGear({tier,position,speed,reducedMotion}:{
 tier:PublicFileFolderTier;position:[number,number,number];speed:number;reducedMotion:boolean
}){
 const rotor=useRef<Group>(null)
 const shape=useMemo(()=>makeGearShape(12),[])
 useFrame((_,delta)=>{
  if(rotor.current&&!reducedMotion)rotor.current.rotation.z+=Math.min(.05,delta)*speed
 })
 return <group position={position} rotation={[-Math.PI/2,0,0]}>
  <group ref={rotor}>
   <mesh castShadow receiveShadow>
    <extrudeGeometry args={[shape,{depth:.17,steps:1,bevelEnabled:true,
      bevelThickness:.025,bevelSize:.025,bevelSegments:1}]}/>
    <Surface tier={tier} kind="metal"/>
   </mesh>
   <mesh position={[0,0,.21]}>
    <ringGeometry args={[.18,.27,20]}/>
    <meshStandardMaterial color={FINISH[tier].roof} roughness={.2} metalness={.65} side={THREE.DoubleSide}/>
   </mesh>
  </group>
 </group>
}

function Panel({tier, at, size, kind='structure', tilt=0, yaw=0}:{
 tier:PublicFileFolderTier; at:[number,number,number]; size:[number,number,number];
 kind?:'structure'|'metal'|'glass'|'floor'; tilt?:number; yaw?:number
}){
 return <mesh position={at} rotation={[0,yaw,tilt]} castShadow receiveShadow>
  <boxGeometry args={size}/><Surface tier={tier} kind={kind}/>
 </mesh>
}

function OpenWorkshop(){
 const tier='standard'
 return <>
  <Panel tier={tier} at={[0,.15,0]} size={[6,.3,4.3]} kind="floor"/>
  <Panel tier={tier} at={[0,1.55,-1.75]} size={[5.2,2.45,.28]}/>
  {[-2.35,2.35].map(x=><group key={x}>
    <Panel tier={tier} at={[x,1.53,.13]} size={[.18,2.55,.18]} kind="metal"/>
    <Panel tier={tier} at={[x,1.45,-.95]} size={[.12,1.64,1.37]} kind="glass"/>
    <Panel tier={tier} at={[x*.54,2.82,-.28]} size={[2.72,.22,3.95]} kind="metal" tilt={x>0?-.17:.17}/>
  </group>)}
  <Panel tier={tier} at={[0,.85,-.05]} size={[2.36,.25,.7]} kind="metal"/>
  <Panel tier={tier} at={[0,.48,-.1]} size={[1.83,.5,.47]}/>
  <Panel tier={tier} at={[0,.09,3]} size={[1.8,.16,2.1]} kind="floor"/>
 </>
}

function OperationsCampus(){
 const tier='pro'
 return <>
  <Panel tier={tier} at={[0,.13,0]} size={[6.7,.26,4.5]} kind="floor"/>
  <Panel tier={tier} at={[-1.95,2.07,-.35]} size={[2.25,3.9,3.34]}/>
  <Panel tier={tier} at={[2.1,1.28,.1]} size={[2.25,2.3,2.65]}/>
  {[[1.16,1.41],[2.01,1.41],[2.89,1.41],[3.48,1.41]].map(([y,z])=>
    <Panel key={y} tier={tier} at={[-1.95,y,z]} size={[1.96,.37,.11]} kind="glass"/>)}
  <Panel tier={tier} at={[2.1,1.36,1.48]} size={[1.87,1.05,.13]} kind="glass"/>
  <Panel tier={tier} at={[.06,2.25,.35]} size={[2.1,.73,1.1]} kind="glass"/>
  <Panel tier={tier} at={[.06,1.84,.35]} size={[2.15,.16,1.17]} kind="metal"/>
  <Panel tier={tier} at={[-1.95,4.06,-.35]} size={[2.38,.14,3.48]} kind="metal"/>
  <Panel tier={tier} at={[2.1,2.48,.1]} size={[2.42,.14,2.78]} kind="metal"/>
 </>
}

function FabricationEstate(){
 const tier='premium'
 return <>
  <Panel tier={tier} at={[0,.14,0]} size={[7.1,.28,4.85]} kind="floor"/>
  <Panel tier={tier} at={[0,1.93,-1.94]} size={[6.55,3.54,.36]}/>
  {[-2.92,-1.0,1.0,2.92].map(x=><group key={x}>
    <Panel tier={tier} at={[x,1.8,1.54]} size={[.19,3.3,.2]} kind="metal"/>
    <Panel tier={tier} at={[x,3.48,-.13]} size={[.25,.22,3.6]} kind="metal"/>
  </group>)}
  <Panel tier={tier} at={[0,3.62,-.65]} size={[6.4,.22,2.58]}/>
  <Panel tier={tier} at={[0,2.87,.75]} size={[6.0,.2,.12]} kind="metal"/>
  <Panel tier={tier} at={[0,2.42,.75]} size={[.12,.9,.12]} kind="metal"/>
  <Panel tier={tier} at={[0,1.9,.75]} size={[.65,.2,.36]} kind="glass"/>
  {[-1.87,0,1.87].map(x=><Panel key={x} tier={tier} at={[x,.43,1.05]} size={[1.27,.35,1.36]} kind="metal"/>)}
 </>
}

function ConnectedEnterprise(){
 const tier='plus'
 return <>
  <Panel tier={tier} at={[0,.14,0]} size={[7.5,.28,4.8]} kind="floor"/>
  {[-1,1].map(side=><group key={side}>
    <Panel tier={tier} at={[side*1.98,1.28,-.64]} size={[2.55,2.3,1.56]} yaw={side*.26}/>
    <Panel tier={tier} at={[side*2.61,1.02,.69]} size={[1.16,1.78,2.17]} yaw={side*.36}/>
    <Panel tier={tier} at={[side*2.65,1.96,.69]} size={[1.32,.15,2.34]} kind="metal" yaw={side*.36}/>
    <Panel tier={tier} at={[side*2.48,1.19,1.76]} size={[.69,.89,.1]} kind="glass" yaw={side*.36}/>
  </group>)}
  <Panel tier={tier} at={[0,1.41,-.54]} size={[2.35,2.56,2.17]} kind="glass"/>
  <Panel tier={tier} at={[0,2.76,-.55]} size={[2.61,.18,2.32]} kind="metal"/>
  <Panel tier={tier} at={[0,.52,.87]} size={[2.61,.17,.84]} kind="floor"/>
 </>
}

function Landmark({tier}: {tier:PublicFileFolderTier}){
 return <group>
  {tier==='standard'?<OpenWorkshop/>:tier==='pro'?<OperationsCampus/>:tier==='premium'?<FabricationEstate/>:<ConnectedEnterprise/>}
 </group>
}

function WorkingDistrict({tier,index}: {tier:PublicFileFolderTier;index:number}){
 const f=FINISH[tier]
 const a=index/f.stations*Math.PI*2+.32
 const x=Math.sin(a)*5.5,z=Math.cos(a)*5.5
 const h=tier==='standard'?1.22:tier==='pro'?1.88:tier==='premium'?1.54:1.68
 return <group position={[x,0,z]} rotation={[0,-a,0]}>
  <mesh receiveShadow position={[0,-.02,0]}>
   <cylinderGeometry args={[1.45,1.55,.3,16]}/>
   <Surface tier={tier} kind="floor"/>
  </mesh>
  <mesh castShadow receiveShadow position={[0,.32+h/2,0]}>
   <boxGeometry args={[1.6,h,1.48]}/>
   <Surface tier={tier}/>
  </mesh>
  <mesh position={[0,h+.5,0]}>
   <boxGeometry args={[1.84,.22,1.66]}/>
   <Surface tier={tier} kind="metal"/>
  </mesh>
  {[-.5,.5].map(side=><mesh key={side} position={[side,h*.61,.76]}>
   <boxGeometry args={[.28,.72,.065]}/>
   <Surface tier={tier} kind="glass"/>
  </mesh>)}
  {/* Recessed sill and facade rails give the existing equipment district a
      fabricated frame. Shared tier materials, no extra textures or animation. */}
  <Panel tier={tier} at={[0,.27,.79]} size={[1.68,.12,.16]} kind="metal"/>
  <Panel tier={tier} at={[0,h+.32,.77]} size={[1.65,.1,.12]} kind="metal"/>
  {[-.79,.79].map(side=><Panel key={side} tier={tier} at={[side,.32+h/2,.77]}
    size={[.09,h,.12]} kind="metal"/>)}
  <mesh position={[0,1.0,.82]}>
   <boxGeometry args={[.58,.85,.065]}/>
   <meshStandardMaterial color={f.glow} emissive={f.glow} emissiveIntensity={.18}/>
  </mesh>
 </group>
}

function ExhibitionScene({tier,reducedMotion}:{tier:PublicFileFolderTier;reducedMotion:boolean}){
 const f=FINISH[tier]
 const ring=useRef<Group>(null)
 useFrame((_,delta)=>{
  if(ring.current&&!reducedMotion)ring.current.rotation.y+=Math.min(delta,.05)*.045
 })
 return <>
  <EnterpriseMaterialLighting intensity={.48}/>
  <color attach="background" args={[f.sky]}/>
  <fog attach="fog" args={[f.sky,28,65]}/>
  <ambientLight intensity={1.3}/>
  <hemisphereLight args={[f.glass,f.floor,1.35]}/>
  <directionalLight position={[8,15,9]} intensity={2.4} castShadow
    shadow-mapSize={[512,512]}/>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.29,0]} receiveShadow>
   <circleGeometry args={[11.5,56]}/>
   <Surface tier={tier} kind="floor"/>
  </mesh>
  {[8.7,9.5].map((radius,i)=><mesh key={radius} position={[0,-.2+i*.025,0]}
    rotation={[-Math.PI/2,0,0]}>
   <torusGeometry args={[radius,.13,8,70]}/>
   <Surface tier={tier} kind="metal"/>
  </mesh>)}
  <Landmark tier={tier}/>
  {Array.from({length:f.stations},(_,i)=><WorkingDistrict key={i} tier={tier} index={i}/>)}
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.15,0]}>
   <torusGeometry args={[9.0,.22,10,70]}/>
   <EnterpriseWaterMaterial tier={tier}/>
  </mesh>
  <group position={[0,0,8.2]} scale={[.59,.59,.59]}>
   <EnterpriseWorkshopInterior tier={tier}/>
  </group>
  <group ref={ring}>
   <mesh rotation={[-Math.PI/2,0,0]} position={[0,1.4,0]}>
    <torusGeometry args={[4.2,.035,6,64]}/>
    <meshStandardMaterial color={f.trim} metalness={.78} roughness={.2}/>
   </mesh>
  </group>
  {[-1,1].map((side,i)=><group key={side}>
   <mesh position={[side*3.4,.08,3.0]} rotation={[0,side*.26,0]} castShadow>
    <boxGeometry args={[.35,.32,4.0]}/>
    <Surface tier={tier} kind="metal"/>
   </mesh>
   <MechanizedGear tier={tier} position={[side*3.25,.38,3.6]}
     speed={side*(i?-.36:.36)} reducedMotion={reducedMotion}/>
  </group>)}
  {[-1,1].map(side=><group key={side} position={[side*6.6,.3,-1.0]}>
   <mesh castShadow position={[0,2.1,0]}>
    <boxGeometry args={[.22,4.3,.28]}/>
    <Surface tier={tier} kind="metal"/>
   </mesh>
   <mesh castShadow position={[-side*.8,4.08,0]}>
    <boxGeometry args={[1.8,.18,.25]}/>
    <Surface tier={tier} kind="metal"/>
   </mesh>
   <mesh position={[-side*1.4,3.32,0]}>
    <cylinderGeometry args={[.035,.035,1.4,6]}/>
    <meshStandardMaterial color={f.trim} metalness={.7} roughness={.35}/>
   </mesh>
  </group>)}
  <OrbitControls enablePan={false} enableDamping dampingFactor={.085}
   minDistance={13} maxDistance={32}
   minPolarAngle={.45} maxPolarAngle={1.42}
   target={[0,2.0,0]} makeDefault/>
 </>
}

// Real tier artwork remains available when the device cannot draw WebGL.
// Never display empty scenery or orbit controls for a model that did not render.
function PreviewArtwork({tier,loading=false}:{tier:PublicFileFolderTier;loading?:boolean}){
 return <div data-file-folder-preview-fallback className="relative h-full min-h-[280px] w-full overflow-hidden bg-[#ece9e0]">
  <img src={'/weave/file-folder-preview/'+tier+'.webp'} alt={tier+' File Folder architectural concept artwork'} className="absolute inset-0 h-full w-full object-cover object-center" decoding="async"/>
  <p role="status" className="absolute inset-x-0 bottom-0 m-0 bg-[#fdfbf5] px-4 py-3 text-center text-sm font-semibold text-[#263a47]">
   {loading?'Preparing the 3D model. Showing the tier artwork.':'This device cannot render the 3D model. Showing the tier artwork.'}
  </p>
 </div>
}

class SceneRecovery extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){
  return this.state.failed
   ? this.props.fallback
   : this.props.children
 }
}

export default function FileFolderMechanizedPreview({tier}: {tier:PublicFileFolderTier}){
 const [view,setView]=useState<'estate'|'workshop'>('estate')
 const [readyView,setReadyView]=useState<'estate'|'workshop'|null>(null)
 const [reducedMotion,setReducedMotion]=useState(false)
 const [webgl,setWebgl]=useState<boolean|null>(null)
 useEffect(()=>{
  // Canvas can leave its asynchronous renderer in limbo when a device
  // refuses WebGL. Probe before mounting it; never advertise controls
  // or wait for a first rendered frame on an unsupported device.
  let supported=false
  try {
   const context=document.createElement('canvas').getContext('webgl2')
   supported=Boolean(context)
   context?.getExtension('WEBGL_lose_context')?.loseContext()
  }catch{/* Device/driver has disabled WebGL. */}
  setWebgl(supported)
 },[])
 useEffect(()=>{
  const query=window.matchMedia('(prefers-reduced-motion: reduce)')
  const update=()=>setReducedMotion(query.matches)
  update()
  query.addEventListener('change',update)
  return ()=>query.removeEventListener('change',update)
 },[])
 return <div className="relative h-full min-h-[280px] w-full" data-public-mechanized-file-folder={tier}>
  {webgl===null?<PreviewArtwork tier={tier} loading/>:webgl===false?<PreviewArtwork tier={tier}/>:<SceneRecovery key={view} fallback={<PreviewArtwork tier={tier}/>}>
   <Suspense fallback={<PreviewArtwork tier={tier} loading/>}>
    <AdaptiveCanvas camera={{position:view==='estate'?[14,12,18]:[1.5,2.4,3.9],fov:view==='estate'?43:62,near:.1,far:90}}
      gl={{antialias:true,alpha:false,powerPreference:'high-performance'}}
      onWorldReady={()=>setReadyView(view)}
      fallback={<span>Starting the 3D renderer…</span>}>
     {view==='estate' ? <ExhibitionScene tier={tier} reducedMotion={reducedMotion}/> : <>
      <FileFolderWorkshopRoom tier={tier}/>
      <OrbitControls target={[0,1.2,-3.5]} minDistance={2} maxDistance={14}
       maxPolarAngle={Math.PI*.49} enablePan={false} makeDefault/>
     </>}
    </AdaptiveCanvas>
   </Suspense>
  </SceneRecovery>}
  {readyView===view&&<div data-file-folder-model-controls className="absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-center gap-x-3 rounded-xl bg-[#091422] px-2 text-center text-white">
   <button type="button" className="min-h-11 px-2 text-xs font-bold underline underline-offset-4"
    onClick={()=>{setReadyView(null);setView(view==='estate'?'workshop':'estate')}}>
    {view==='estate'?'Inspect owner workshop':'Return to estate model'}
   </button>
   <p className="pb-1 text-[11px]">{view==='estate'?'Architectural concept':'Owner workshop · equipment at rest'} · drag to orbit · pinch to zoom</p>
  </div>}
 </div>
}
