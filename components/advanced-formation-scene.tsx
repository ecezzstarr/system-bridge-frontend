'use client'
import {Component,Suspense,useEffect,type ReactNode} from 'react'
import {Canvas,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {PMREMGenerator} from 'three'
import {CityMaterial} from '@/components/system-switch/file-folder-city-material'
import {FileFolderLuxuryMaterial} from '@/components/system-switch/file-folder-luxury-material'
import type {FormationRecipe} from '@/lib/advanced-formation'
import {FORMATION_STATIONS} from '@/lib/advanced-formation'

class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<p className="p-6 text-sm text-amber-100">3D rendering is unavailable on this device. The design controls and draft register remain usable.</p>:this.props.children}
}
function Reflections(){
 const {gl,scene,invalidate}=useThree()
 useEffect(()=>{
  const room=new RoomEnvironment()
  const pmrem=new PMREMGenerator(gl)
  const reflection=pmrem.fromScene(room,.04)
  const previous=scene.environment
  scene.environment=reflection.texture;invalidate()
  return()=>{scene.environment=previous;reflection.dispose();room.dispose();pmrem.dispose()}
 },[gl,scene,invalidate])
 return null
}
function FrameMaterial({finish}:{finish:FormationRecipe['finish']}){
 return finish==='porcelain-gold'?<FileFolderLuxuryMaterial color="#eee6d6"/>:finish==='brushed-metal'?<CityMaterial kind="metal" tint="#b7b9b8"/>:<CityMaterial kind="paving" tint="#52504c"/>
}
function Gold(){return <FileFolderLuxuryMaterial color="#d6b477" gold/>}
function Core({recipe}:{recipe:FormationRecipe}){
 const ring=recipe.assembly==='ring-core'
 const column=recipe.assembly==='column-core'
 return <group position={[0,.08,0]} scale={recipe.scale}>
  <mesh position={[0,.2,0]}><cylinderGeometry args={[1.82,1.95,.4,48]}/><FrameMaterial finish={recipe.finish}/></mesh>
  <mesh position={[0,.44,0]}><cylinderGeometry args={[1.66,1.78,.12,48]}/><Gold/></mesh>
  {ring?<group position={[0,2,0]}>
   <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[1.3,1.3,.62,48]}/><FrameMaterial finish={recipe.finish}/></mesh>
   {[.34,-.34].map(z=><mesh key={z} position={[0,0,z]}><torusGeometry args={[1.18,.16,14,56]}/><Gold/></mesh>)}
   <mesh position={[0,0,.36]}><sphereGeometry args={[.91,36,28]}/><meshPhysicalMaterial color="#252c2f" metalness={.1} roughness={.11} clearcoat={1}/></mesh>
   <mesh position={[0,0,.96]}><torusGeometry args={[.59,.035,10,48]}/><meshStandardMaterial color="#e9b46d" emissive="#e9b46d" emissiveIntensity={.6}/></mesh>
   {Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return <mesh key={i} position={[Math.cos(a)*1.35,Math.sin(a)*1.35,.15]} rotation={[0,0,a]}><boxGeometry args={[.28,.12,.32]}/><Gold/></mesh>})}
  </group>:<group position={[0,column?1.9:1.1,0]}>
   <mesh><cylinderGeometry args={[column?.85:1.3,column?.85:1.3,column?2.7:1.1,40]}/><FrameMaterial finish={recipe.finish}/></mesh>
   <mesh position={[0,column?1.42:.62,0]}><cylinderGeometry args={[.92,.92,.14,40]}/><Gold/></mesh>
   <mesh position={[0,0,column?.84:1.1]}><boxGeometry args={[column?1:1.8,column?1.65:.6,.08]}/><meshPhysicalMaterial color="#244047" roughness={.16} metalness={.2} clearcoat={1}/></mesh>
  </group>}
  {[-1,1].map(side=><group key={side} position={[side*1.32,1.1,-.28]}>
   <mesh><boxGeometry args={[.35,1.8,.68]}/><FrameMaterial finish={recipe.finish}/></mesh>
   <mesh position={[0,0,.38]}><boxGeometry args={[.16,1.45,.08]}/><Gold/></mesh>
  </group>)}
 </group>
}
function Station({index,recipe}:{index:number;recipe:FormationRecipe}){
 const angle=Math.PI*.12+index*Math.PI*.38
 const radius=4.7
 return <group position={[Math.cos(angle)*radius,0,Math.sin(angle)*radius]} rotation={[0,-angle+Math.PI/2,0]}>
  <mesh position={[0,.55,0]}><boxGeometry args={[1.45,1.1,.8]}/><FrameMaterial finish={recipe.finish}/></mesh>
  <mesh position={[0,1.13,0]}><boxGeometry args={[1.64,.14,.98]}/><Gold/></mesh>
  <mesh position={[0,1.5,-.25]} rotation={[-.22,0,0]}><boxGeometry args={[1.28,.66,.13]}/><meshPhysicalMaterial color="#1e363e" roughness={.18} clearcoat={1}/></mesh>
  <mesh position={[0,1.5,-.17]} rotation={[-.22,0,0]}><boxGeometry args={[1.08,.04,.025]}/><meshStandardMaterial color="#d4c2a2" emissive="#d4c2a2" emissiveIntensity={.23}/></mesh>
  <mesh position={[0,.03,0]}><boxGeometry args={[1.65,.06,1.04]}/><CityMaterial kind="metal"/></mesh>
 </group>
}
function Workshop({recipe}:{recipe:FormationRecipe}){
 const light=recipe.lighting==='warm'?'#ffe2ad':recipe.lighting==='daylight'?'#d6e9ff':'#ffffff'
 return <>
  <color attach="background" args={['#161a1c']}/>
  <ambientLight intensity={.6}/>
  <directionalLight color={light} position={[4,9,5]} intensity={3}/>
  <directionalLight color="#b7d1ef" position={[-5,4,-4]} intensity={1.5}/>
  <Reflections/>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.05,0]}><planeGeometry args={[16,16]}/><CityMaterial kind="paving" tileX={8} tileY={8} tint="#625e56"/></mesh>
  <mesh position={[0,2.4,-6.5]}><boxGeometry args={[14,4.8,.26]}/><CityMaterial kind="warm" tileX={5} tileY={2} tint="#8f8170"/></mesh>
  {[-6.2,-3.1,0,3.1,6.2].map(x=><group key={x} position={[x,2.4,-6.1]}>
   <mesh><boxGeometry args={[.2,4.8,.32]}/><Gold/></mesh>
   <mesh position={[0,1.6,.19]}><boxGeometry args={[.09,.76,.02]}/><meshStandardMaterial color={light} emissive={light} emissiveIntensity={.6}/></mesh>
  </group>)}
  <mesh position={[0,4.7,-.5]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[3.15,.12,10,56]}/><Gold/></mesh>
  <Core recipe={recipe}/>
  {FORMATION_STATIONS.slice(0,recipe.stationCount).map((s,index)=><Station key={s.id} index={index} recipe={recipe}/>)}
 </>
}
export default function AdvancedFormationScene({recipe}:{recipe:FormationRecipe}){
 return <SceneBoundary><Canvas frameloop="demand" dpr={[1,1.5]} camera={{position:[9,7,11],fov:47}} gl={{antialias:true,powerPreference:'low-power'}} fallback={<p className="p-6 text-sm">WebGL unavailable. Continue with the design controls.</p>}>
  <Suspense fallback={null}><Workshop recipe={recipe}/></Suspense>
  <OrbitControls target={[0,1.4,0]} enablePan={false} minDistance={5} maxDistance={21} maxPolarAngle={Math.PI*.47}/>
 </Canvas></SceneBoundary>
}
