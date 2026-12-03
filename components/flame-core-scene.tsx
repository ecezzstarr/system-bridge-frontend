'use client'
import {Component,Suspense,type ReactNode} from 'react'
import {Canvas} from '@react-three/fiber'
import {FileFolderLuxuryMaterial} from '@/components/system-switch/file-folder-luxury-material'
import type {FlameCoreState} from './flame-infrastructure-core'

class RenderBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?null:this.props.children}
}
const colors:Record<FlameCoreState,string>={processing:'#ffbc63',ready:'#ffdf9d',blocked:'#bd6852',unverified:'#969b96',linked:'#b8ad98'}

function Mechanism({state}:{state:FlameCoreState}){
 const light=colors[state]
 return <group rotation={[.13,-.18,.05]}>
  <mesh rotation={[Math.PI/2,0,0]} position={[0,0,-.18]}>
   <cylinderGeometry args={[1.06,1.1,.34,48]}/>
   <FileFolderLuxuryMaterial color="#e3d3b0" gold/>
  </mesh>
  <mesh position={[0,0,.02]}>
   <torusGeometry args={[.96,.075,12,48]}/>
   <FileFolderLuxuryMaterial color="#f7e4b6" gold/>
  </mesh>
  <mesh rotation={[Math.PI/2,0,0]} position={[0,0,.015]}>
   <cylinderGeometry args={[.84,.84,.11,48]}/>
   <meshPhysicalMaterial color="#2c3335" metalness={.46} roughness={.38} clearcoat={.32}/>
  </mesh>
  {Array.from({length:12},(_,i)=>{
   const a=i*Math.PI/6
   return <mesh key={i} rotation={[0,0,a]} position={[Math.cos(a)*.88,Math.sin(a)*.88,.09]}>
    <boxGeometry args={[.115,.045,.035]}/>
    <FileFolderLuxuryMaterial color="#d3b87e" gold/>
   </mesh>
  })}
  <mesh position={[0,0,.12]}>
   <torusGeometry args={[.65,.055,12,48]}/>
   <FileFolderLuxuryMaterial color="#d9bd7e" gold/>
  </mesh>
  <mesh position={[0,0,.14]}>
   <torusGeometry args={[.55,.018,8,48]}/>
   <meshStandardMaterial color={light} emissive={light} emissiveIntensity={state==='processing'?1:.28} roughness={.45}/>
  </mesh>
  <mesh position={[0,0,.11]}>
   <sphereGeometry args={[.49,32,24]}/>
   <meshPhysicalMaterial color="#263536" metalness={.08} roughness={.16} clearcoat={1} clearcoatRoughness={.12} emissive={light} emissiveIntensity={state==='processing'?.12:.035}/>
  </mesh>
 </group>
}
/** Demand-rendered, non-interactive equipment model. The DOM status remains
 * authoritative and the textured CSS mechanism remains available on failure. */
export default function FlameCoreScene({state}:{state:FlameCoreState}){
 return <RenderBoundary><Canvas frameloop="demand" dpr={[1,1.5]} camera={{position:[0,0,4],fov:39}} gl={{alpha:true,antialias:true,powerPreference:'low-power'}} fallback={null}>
  <ambientLight intensity={1.4}/>
  <directionalLight position={[3,5,5]} intensity={3} color="#fff4dc"/>
  <directionalLight position={[-4,-2,3]} intensity={1.5} color="#bfddff"/>
  <Suspense fallback={null}><Mechanism state={state}/></Suspense>
 </Canvas></RenderBoundary>
}
