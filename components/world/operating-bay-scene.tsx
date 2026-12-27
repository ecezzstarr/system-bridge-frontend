'use client'

import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, useTexture } from '@react-three/drei'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Color, OrthographicCamera, PMREMGenerator, SRGBColorSpace, Vector3, type Texture } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { OperatingStation } from '@/lib/operating-machine'
import styles from './operating-bay.module.css'

type SceneProps = {
 stations:readonly OperatingStation[]; selected:string; onPick:(id:string)=>void;
 compact?:boolean; busy?:boolean; disabled?:boolean; angle:0|1; focus?:boolean;
 onReady:()=>void; onFailure:()=>void;
}
const metal = '#dce4e6', brass = '#b68c52', deep = '#12373f', seam = '#50666c', white = '#f2f5f2'
type Materials={alloy:Texture;gold:Texture;enamel:Texture}
type Position=[number,number,number]
type Size=[number,number,number]

/** Render bevels as geometry, not as a canvas image or card shadow. */
function Block({size,at=[0,0,0],color=metal,map,metalness=.68,roughness=.32,radius=.07,emission}:{
 size:Size;at?:Position;color?:string;map?:Texture;metalness?:number;roughness?:number;radius?:number;emission?:string
}){
 const geometry=useMemo(()=>new RoundedBoxGeometry(...size,2,Math.min(radius,...size.map(n=>n*.4))),[size[0],size[1],size[2],radius])
 useEffect(()=>()=>geometry.dispose(),[geometry])
 return <mesh position={at} geometry={geometry} castShadow receiveShadow>
  <meshStandardMaterial color={color} map={map} metalness={metalness} roughness={roughness} emissive={emission??'#000000'} emissiveIntensity={emission?0.54:0}/>
 </mesh>
}
function Ring({at,radius=.38,tube=.045,color=brass,signal=false,rotation:[rx,ry,rz]=[0,0,0]}:{
 at:Position;radius?:number;tube?:number;color?:string;signal?:boolean;rotation?:Position
}){
 return <mesh position={at} rotation={[rx,ry,rz]}><torusGeometry args={[radius,tube,10,40]}/><meshStandardMaterial color={color} metalness={.65} roughness={.3} emissive={signal?color:'#000'} emissiveIntensity={signal?0.65:0}/></mesh>
}
function Cylinder({at,radius=.1,h=.15,color=metal,rotation:[rx,ry,rz]=[0,0,0]}:{at:Position;radius?:number;h?:number;color?:string;rotation?:Position}){
 return <mesh position={at} rotation={[rx,ry,rz]}><cylinderGeometry args={[radius,radius,h,20]}/><meshStandardMaterial color={color} roughness={.3} metalness={.65}/></mesh>
}
function Lamp({at,active,color='#50d2cc'}:{at:Position;active:boolean;color?:string}){
 return <Block size={[.35,.035,.08]} at={at} color={active?color:'#72868a'} emission={active?color:undefined} metalness={.15} roughness={.3} radius={.012}/>
}
function Screen({at,active,accent}:{at:Position;active:boolean;accent:string}){
 return <group position={at}>
  <Block size={[1.11,.83,.17]} map={undefined} color={metal}/>
  <Block size={[.96,.68,.035]} at={[0,0,.098]} color={deep} metalness={.3} roughness={.22}/>
  {[-.28,-.08,.12].map((y,i)=><Block key={y} size={[i===1?.56:.72,.045,.01]} at={[-.02,y,.126]} color={active?accent:'#859da2'} emission={active?accent:undefined} radius={.01}/>)}
  <Cylinder at={[0,-.53,0]} radius={.085} h={.22} color={brass}/>
 </group>
}
function Instrument({station,selected,busy,at,index,onPick,disabled,compact,wide,m}:{station:OperatingStation;selected:boolean;busy:boolean;at:Position;index:number;onPick:()=>void;disabled:boolean;compact:boolean;wide:boolean;m:Materials}){
 const accent=station.color??'#51e0d5'
 const lit=selected&&!disabled
 function choose(e:ThreeEvent<MouseEvent>){e.stopPropagation();if(!disabled)onPick()}
 // Each functional family has its own silhouette: portal, network sphere,
 // vault, logistics gantry, programmable console, optical head, loop, core.
 return <group position={at} onClick={choose}>
  <Block size={[1.86,.2,1.72]} at={[0,.1,0]} color={seam} radius={.09}/>
  <Block size={[1.79,.16,1.65]} at={[0,.26,0]} map={m.gold} color={brass}/>
  <Block size={[1.68,.13,1.54]} at={[0,.4,0]} map={m.alloy}/>
  <Block size={[1.45,.1,.095]} at={[0,.43,.79]} color={deep}/>
  <Lamp at={[0,.49,.79]} active={lit} color={accent}/>
  {[-.75,.75].flatMap(x=>[-.66,.66].map(z=><Cylinder key={x+':'+z} at={[x,.5,z]} radius={.045} h={.04} color={brass}/>))}
  <Block size={[.7,.065,.07]} at={[0,.53,.73]} color={lit?accent:seam} emission={lit?accent:undefined} radius={.014}/>
  {[-.62,.62].map(x=><group key={x}>
    <Cylinder at={[x,.56,.57]} radius={.052} h={.055} color={brass}/>
    <Block size={[.09,.07,.37]} at={[x,.54,-.08]} color={deep}/>
    {[-.2,-.07,.07].map(z=><Block key={z} size={[.105,.03,.025]} at={[x,.585,z]} map={m.alloy} radius={.008}/>)}
   </group>)}
  {station.form==='gateway'?<>
    {[-.57,.57].map(x=><group key={x}><Block size={[.28,1.55,.45]} at={[x,1.29,0]} map={m.alloy}/><Block size={[.10,1.35,.08]} at={[x,1.30,.27]} color={brass}/></group>)}
    <Block size={[1.48,.27,.49]} at={[0,2.08,0]} map={m.gold}/>
    <Block size={[.89,1.35,.10]} at={[0,1.29,0]} color={deep} metalness={.25} roughness={.2}/>
    <Block size={[.66,1.1,.035]} at={[0,1.30,.07]} color={lit?'#23727b':'#527076'} emission={lit?accent:undefined} metalness={.1} roughness={.29}/>
    <Lamp at={[0,2.24,0]} active={lit} color={accent}/>
   </>:station.form==='network'?<>
    <Block size={[1.38,.36,1.12]} at={[0,.65,0]} map={m.alloy}/>
    <Cylinder at={[0,.91,0]} radius={.36} h={.18} color={brass}/>
    <mesh position={[0,1.44,0]}><sphereGeometry args={[.48,28,20]}/><meshStandardMaterial color={deep} metalness={.45} roughness={.28}/></mesh>
    <mesh position={[0,1.44,0]}><sphereGeometry args={[.487,14,10]}/><meshBasicMaterial color={accent} transparent opacity={lit ? .72 : .25} wireframe/></mesh>
    <Ring at={[0,1.44,0]} radius={.61} tube={.045} rotation={[Math.PI/2.8,.28,.28]} color={brass}/>
    <Ring at={[0,1.44,0]} radius={.63} tube={.025} rotation={[Math.PI/2,0,0]} color={accent} signal={lit}/>
    {[-.64,.64].map(x=><group key={x}><Cylinder at={[x,.9,0]} h={.28} radius={.08}/><Cylinder at={[x,1.18,0]} h={.31} radius={.027} color={brass}/></group>)}
   </>:station.form==='ledger'||station.form==='records'?<>
    <Block size={[1.4,1.37,1.2]} at={[0,1.08,0]} map={m.alloy}/>
    <Block size={[1.18,1.10,.09]} at={[0,1.09,.65]} color={deep}/>
    {station.form==='ledger'?<>
      <Ring at={[0,1.11,.72]} radius={.34} tube={.06} color={brass}/>
      {[0,Math.PI/3,Math.PI*2/3].map(a=><mesh key={a} position={[0,1.11,.75]} rotation={[0,0,a]}><boxGeometry args={[.6,.045,.045]}/><meshStandardMaterial color={brass} metalness={.6} roughness={.35}/></mesh>)}
      <Cylinder at={[0,1.11,.77]} h={.12} radius={.075} rotation={[Math.PI/2,0,0]} color={brass}/>
    </>: [0,1,2].map(i=><group key={i}><Block size={[1.00,.21,.10]} at={[0,.73+i*.36,.73]} color={metal} map={m.alloy}/><Block size={[.40,.04,.04]} at={[0,.73+i*.36,.80]} color={brass}/></group>)}
    <Lamp at={[0,1.83,.22]} active={lit} color={accent}/>
   </>:station.form==='logistics'||station.form==='assembly'?<>
    {[-.59,.59].map(x=><Block key={x} size={[.17,1.12,.28]} at={[x,1.02,-.42]} map={m.alloy}/>)}
    <Block size={[1.42,.20,.36]} at={[0,1.62,-.42]} map={m.gold}/>
    <Block size={[1.30,.21,1.09]} at={[0,.63,.13]} color={deep}/>
    {[-.48,-.25,0,.25,.48].map(x=><Cylinder key={x} at={[x,.77,.13]} radius={.075} h={.94} color={metal} rotation={[Math.PI/2,0,0]}/>)}
    {station.form==='logistics'?<>
     <Block size={[.59,.47,.60]} at={[-.10,1.03,.13]} map={m.enamel}/>
     <Block size={[.10,.45,.63]} at={[-.1,1.03,.13]} map={m.gold} color={brass}/>
    </>:<>
     <Block size={[.5,.29,.46]} at={[-.23,.94,.12]} map={m.enamel}/>
     <Block size={[.32,.52,.27]} at={[.31,1.37,-.31]} map={m.alloy}/>
     <Cylinder at={[.31,.96,-.31]} h={.3} radius={.075} color={brass}/>
    </>}
    <Lamp at={[0,1.75,-.42]} active={lit} color={accent}/>
   </>:station.form==='media'?<>
    <Block size={[1.31,.43,1.04]} at={[0,.71,0]} map={m.alloy}/>
    <Block size={[1.08,.81,.65]} at={[0,1.2,0]} map={m.alloy}/>
    <Cylinder at={[0,1.28,.52]} h={.56} radius={.33} rotation={[Math.PI/2,0,0]} color={deep}/>
    <Ring at={[0,1.28,.83]} radius={.29} color={brass}/>
    <CircleLens at={[0,1.28,.84]} active={lit} accent={accent}/>
    <Lamp at={[0,1.67,0]} active={lit} color={accent}/>
   </>:station.form==='cycle'||station.form==='flame'?<>
    <Block size={[1.27,.30,1.19]} at={[0,.62,0]} map={m.alloy}/>
    <Cylinder at={[0,.86,0]} radius={.45} h={.19} color={brass}/>
    {[-.55,.55].map(x=><Cylinder key={x} at={[x,1.28,0]} radius={.065} h={.83} color={metal}/>)}
    <Cylinder at={[0,1.79,0]} radius={.45} h={.12} color={brass}/>
    <mesh position={[0,1.31,0]}><cylinderGeometry args={[.38,.38,.82,32]}/><meshStandardMaterial color="#d2eef0" transparent opacity={.16} depthWrite={false} metalness={.15} roughness={.12}/></mesh>
    <Ring at={[0,1.31,0]} radius={.45} tube={.052} color={brass} rotation={station.form==='cycle'?[0,.28,0]:[Math.PI/2,0,0]}/>
    <Ring at={[0,1.31,0]} radius={.31} tube={.032} color={accent} signal={lit} rotation={[0,.47,Math.PI/5]}/>
    <mesh position={[0,1.31,0]} rotation={[0,Math.PI/4,Math.PI/5]}>
      {station.id==='eight'?<octahedronGeometry args={[.29,0]}/>:station.id==='river'?<torusKnotGeometry args={[.2,.072,48,8,2,3]}/>:<icosahedronGeometry args={[.26,1]}/>}
      <meshStandardMaterial color={lit?accent:'#547579'} metalness={.48} roughness={.24} emissive={lit?accent:'#000'} emissiveIntensity={busy&&selected?1:lit ? .45 : 0}/>
    </mesh>
    <Lamp at={[0,1.88,.03]} active={lit} color={accent}/>
   </>:<>
    <Block size={[1.36,.47,1.13]} at={[0,.74,0]} map={m.alloy}/>
    <Screen at={[0,1.47,-.05]} active={lit} accent={accent}/>
    <Block size={[1.01,.07,.49]} at={[0,.99,.38]} map={m.enamel}/>
    {[-.33,-.11,.11,.33].map(x=>[.22,.4,.58].map(z=><Block key={x+':'+z} at={[x,1.045,z]} size={[.17,.055,.13]} color={deep} radius={.02}/>))}
   </>}
  {/* Label is physically anchored to this instrument's position, not a photo
      card. The external accessible selector drives the identical state. */}
  {!compact&&<Html position={[0,2.48,.15]} center zIndexRange={[20,10]} style={{pointerEvents:'none'}}>
   <span aria-hidden="true" className={styles.worldLabel} data-machine-label={station.id} data-selected={selected?'true':'false'}>{String(index+1).padStart(2,'0')}{wide?' · '+station.name:''}</span>
  </Html>}
 </group>
}
function CircleLens({at,active,accent}:{at:Position;active:boolean;accent:string}){
 return <mesh position={at}><circleGeometry args={[.22,32]}/><meshStandardMaterial color={active?accent:'#365c67'} metalness={.28} roughness={.14} emissive={active?accent:'#000'} emissiveIntensity={active ? .32 : 0}/></mesh>
}

function CameraRig({count,compact,angle,cols,focus,focusPoint}:{count:number;compact:boolean;angle:0|1;cols:number;focus:boolean;focusPoint?:Position}){
 const {camera,size,invalidate}=useThree()
 useEffect(()=>{
  const rows=Math.ceil(count/cols)
  const w=focus?2.30:cols*2.18+.78,d=focus?2.10:rows*2.07+.78
  const fx=focus?(focusPoint?.[0]??0):0,fz=focus?(focusPoint?.[2]??0):0
  const c=camera as OrthographicCamera
  c.position.set(fx+(angle?-4.5:4.5),6.5,fz+12)
  c.lookAt(fx,.95,fz)
  c.zoom=1;c.updateProjectionMatrix();c.updateMatrixWorld(true)
  let maxX=0,maxY=0
  for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])for(const y of [-.23,compact?2.1:2.5]){
   const projected=new Vector3(x+fx,y,z+fz).project(c)
   maxX=Math.max(maxX,Math.abs(projected.x));maxY=Math.max(maxY,Math.abs(projected.y))
  }
  c.zoom=Math.max(10,Math.min(.93/maxX,.88/maxY))
  c.updateProjectionMatrix();invalidate()
 },[camera,size.width,size.height,count,compact,angle,cols,focus,focusPoint?.[0],focusPoint?.[2],invalidate])
 return null
}
/** Physically based local studio lighting from geometry; no external HDRI. */
function StudioReflections(){
 const {gl,scene,invalidate}=useThree()
 useEffect(()=>{
  let room:RoomEnvironment|undefined
  let generator:PMREMGenerator|undefined
  let result:ReturnType<PMREMGenerator['fromScene']>|undefined
  try{
   room=new RoomEnvironment()
   generator=new PMREMGenerator(gl)
   result=generator.fromScene(room,.04,.1,100,{size:128})
   scene.environment=result.texture
   scene.environmentIntensity=.72
   invalidate()
  }catch{/* The physical objects remain operable with direct lights. */}
  return ()=>{if(result&&scene.environment===result.texture)scene.environment=null;result?.dispose();generator?.dispose();room?.dispose()}
 },[gl,scene,invalidate])
 return null
}
function Room(p:SceneProps){
 const [alloy,gold,enamel]=useTexture(['/weave/materials/machined-aluminum.webp','/weave/materials/champagne-brass.webp','/weave/materials/porcelain.webp'])
 useEffect(()=>{for(const texture of [alloy,gold,enamel]){texture.colorSpace=SRGBColorSpace;texture.needsUpdate=true}},[alloy,gold,enamel])
 const m={alloy,gold,enamel}
 const wide=useThree(state=>state.size.width>=620)
 const cols=p.compact||wide?p.stations.length:Math.min(2,p.stations.length),rows=Math.ceil(p.stations.length/cols)
 const w=cols*2.18+.40,d=rows*2.07+.43
 const positions=p.stations.map((_,i):Position=>[(i%cols-(cols-1)/2)*2.18,0,(Math.floor(i/cols)-(rows-1)/2)*2.07])
 const selectedIndex=p.stations.findIndex(s=>s.id===p.selected)
 const gl=useThree(s=>s.gl),invalidate=useThree(s=>s.invalidate)
 const ready=useRef(false)
 useFrame(()=>{if(!ready.current){ready.current=true;p.onReady()}})
 useEffect(()=>{
  const lost=(e:Event)=>{e.preventDefault();p.onFailure()}
  gl.domElement.addEventListener('webglcontextlost',lost)
  return ()=>gl.domElement.removeEventListener('webglcontextlost',lost)
 },[gl,p.onFailure])
 useEffect(()=>{invalidate()},[p.selected,p.busy,p.angle,p.stations,p.disabled,p.focus,invalidate])
 return <>
  <color attach="background" args={[p.compact?'#304b51':'#d7e1df']}/>
  <hemisphereLight args={['#e8f5ff','#536b70',.95]}/>
  <directionalLight position={[3,7,5]} castShadow={!p.compact} shadow-mapSize-width={512} shadow-mapSize-height={512} shadow-camera-left={-w} shadow-camera-right={w} shadow-camera-top={w} shadow-camera-bottom={-w} shadow-bias={-.0005} intensity={2.5} color="#fff3dc"/>
  <directionalLight position={[-5,4,-6]} intensity={1.3} color="#cef5ff"/>
  <StudioReflections/>
  <CameraRig count={p.stations.length} compact={!!p.compact} angle={p.angle} cols={cols} focus={!!p.focus} focusPoint={positions[selectedIndex]}/>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.25,0]} receiveShadow>
   <planeGeometry args={[50,50]}/><meshStandardMaterial color={p.compact?'#304b51':'#b9c9c6'} metalness={.2} roughness={.76}/>
  </mesh>
  {!p.compact&&<>
   <gridHelper args={[32,32,'#849a97','#b3c3c0']} position={[0,-.238,0]}/>
   <Block size={[w,.30,.22]} at={[0,.2,-d/2-.25]} color={deep}/>
   <Block size={[w,.11,.15]} at={[0,.42,-d/2-.25]} map={m.gold} color={brass}/>
   {positions.filter((_,i)=>i<cols).map(([x],i)=><group key={i}><Block size={[.09,.87,.14]} at={[x,.62,-d/2-.25]} map={m.alloy}/><Block size={[.34,.13,.19]} at={[x,1.05,-d/2-.25]} color={deep}/></group>)}
   <Block size={[w,.16,.16]} at={[0,1.11,-d/2-.25]} map={m.alloy}/>
   <Block size={[w-.14,.055,.10]} at={[0,1.11,-d/2-.15]} color="#45d3ce" emission="#45d3ce"/>
  </>}
  <Block size={[w,.16,d]} at={[0,-.12,0]} color={seam}/>
  <Block size={[w-.09,.10,d-.09]} at={[0,-.005,0]} color={brass} map={m.gold}/>
  <Block size={[w-.17,.09,d-.17]} at={[0,.087,0]} map={m.alloy}/>
  {/* Continuous alloy floor, brass boundary and physically connected rails. */}
  <Block size={[w-.30,.042,.115]} at={[0,.16,-d/2+.18]} color={deep}/>
  <Block size={[w-.30,.042,.115]} at={[0,.16,d/2-.18]} color={deep}/>
  {positions.map(([x,,z],i)=><group key={p.stations[i].id}>
    <Block size={[.09,.064,1.97]} at={[x,.15,z]} color={deep}/>
    <Block size={[.024,.066,1.98]} at={[x,.197,z]} color={selectedIndex===i?'#53e6da':'#819b9d'} emission={selectedIndex===i?'#32c5bc':undefined} radius={.01}/>
    <Instrument station={p.stations[i]} index={i} at={[x,0,z]} selected={selectedIndex===i} busy={!!p.busy} disabled={!!p.disabled} compact={!!p.compact} wide={wide} onPick={()=>p.onPick(p.stations[i].id)} m={m}/>
   </group>)}
 </>
}
class SceneBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.onFailure()}
 render(){return this.state.failed?null:this.props.children}
}

/** Demand-rendered real WebGL; no polling, no remote textures, no animation at
 * idle. A missing context is explicitly reported to the HTML operating rail. */
export default function OperatingBayScene(p:SceneProps){
 const [failed,setFailed]=useState(false)
 const fail=()=>{setFailed(true);p.onFailure()}
 if(failed||!p.stations.length)return null
 return <SceneBoundary onFailure={fail}>
  <Canvas orthographic shadows={!p.compact} frameloop="demand" dpr={[.8,1.25]} camera={{position:[6.5,7.4,10.5],zoom:60,near:.1,far:100}} gl={{antialias:true,powerPreference:'low-power'}} onCreated={({gl})=>{gl.setClearColor(new Color('#e4eceb'))}} fallback={<span>WebGL unavailable</span>}>
   <Suspense fallback={null}><Room {...p}/></Suspense>
  </Canvas>
 </SceneBoundary>
}
