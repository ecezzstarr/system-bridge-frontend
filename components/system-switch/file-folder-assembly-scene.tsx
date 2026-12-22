'use client'

import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PCFShadowMap, type Group, type OrthographicCamera } from 'three'
import type { FormationDesign, FormationNode } from '@/lib/file-folder-formation-engine'
import type { Station } from '@/lib/file-folder-assembly'
import { FILE_FOLDER_PALETTES, type FileFolderThemeId } from '@/lib/file-folder-world-presets'
import type { LineFrame } from '@/lib/file-folder-line-trial'
import { EnterpriseMaterialLighting } from './file-folder-material-lighting'
import { WorkshopMaterial, type FinishKind } from './file-folder-workshop-material'
import { PackingLine, PRESS_FOCUS } from './file-folder-packing-line'

export type AssemblyView='Blueprint'|'Assembly'|'Parts'|'Trial'
type Props={
  stations:Station[]
  design?:FormationDesign
  view:AssemblyView
  trial?:LineFrame
  theme:FileFolderThemeId
  selection:string
  onSelect:(key:string)=>void
  rotation:number
  inspect:boolean
  reduceMotion:boolean
  onLost:()=>void
}
type Point=[number,number,number]

const steel='#526576', ink='#103f5c', aqua='#27c7c2', brass='#e4a858'
function location(index:number,total:number):Point {
  const angle=2*Math.PI*index/total
  return [Math.sin(angle)*3.52,0,Math.cos(angle)*3.52]
}

function Finish({color,wire=false,surface}:{color:string;wire?:boolean;surface?:FinishKind}){
  if(surface&&!wire)return <WorkshopMaterial color={color} surface={surface}/>
  const metal=color===steel ? .78 : .38
  return wire?<meshBasicMaterial wireframe color={color}/>:
    <meshStandardMaterial color={color} metalness={metal} roughness={0.34}/>
}
function Disc({r,h,y,color,wire,top=r,surface}:{r:number;h:number;y:number;color:string;wire?:boolean;top?:number;surface?:FinishKind}){
  return <mesh position={[0,y,0]} receiveShadow castShadow={!wire}>
    <cylinderGeometry args={[top,r,h,wire?12:40]}/>
    <Finish color={color} wire={wire} surface={surface}/>
  </mesh>
}
function Box({size,at,color,wire,surface}:{size:Point;at:Point;color:string;wire?:boolean;surface?:FinishKind}){
  return <mesh position={at} castShadow={!wire} receiveShadow><boxGeometry args={size}/><Finish color={color} wire={wire} surface={surface}/></mesh>
}

function Instrument({kind,body,rim,wire}:{kind:string;body:string;rim:string;wire:boolean}){
  if(kind==='customer_door')return <group>
    {[-.46,.46].map(x=><Box key={x} at={[x,.56,0]} size={[.23,1.12,.52]} color={body} wire={wire}/>)}
    <Box at={[0,1.15,0]} size={[1.21,.21,.56]} color={rim} wire={wire}/>
    <Box at={[0,.5,0]} size={[.65,1,.06]} color="#8fcfdf" wire={wire} surface="glass"/>
    <Box at={[0,.51,.036]} size={[.026,1,.03]} color={rim} wire={wire}/>
  </group>
  if(/production line|packaging|workflow/.test(kind))return <group>
    {[-.43,.43].map(x=><Box key={x} size={[.12,.65,.65]} at={[x,.34,0]} color={steel} wire={wire}/>)}
    <Box size={[1.32,.15,.78]} at={[0,.68,0]} color={body} surface="metal" wire={wire}/>
    {[-.56,-.28,0,.28,.56].map(x=><group key={x} position={[x,.8,0]} rotation={[Math.PI/2,0,0]}>
      <Disc r={.11} h={.82} y={0} color={rim} wire={wire}/>
    </group>)}
    {[-.33,.25].map(x=><group key={x} position={[x,1.11,0]}>
      <Box size={[.41,.4,.43]} at={[0,0,0]} color={body} wire={wire}/>
      {!wire&&<Box size={[.08,.405,.435]} at={[0,0,0]} color={steel}/>}
    </group>)}
  </group>
  if(/network|route|dispatch|transport|integration/.test(kind))return <group>
    <Disc r={.42} top={.15} h={.75} y={.38} color={body} wire={wire}/>
    <group position={[0,.82,0]} rotation={[.54,0,-.32]}>
      <Disc r={.2} top={.67} h={.38} y={.14} color={body} wire={wire}/>
      <Disc r={.68} h={.04} y={.35} color={rim} wire={wire}/>
      <Disc r={.05} h={.42} y={.53} color={steel} wire={wire}/>
      <Disc r={.13} h={.15} y={.75} color={rim} wire={wire}/>
    </group>
  </group>
  if(/research|lab|water/.test(kind))return <group>
    {[-.3,.3].map((x,i)=><group key={i} position={[x,0,0]} scale={[1,1-i*.24,1]}>
      <Disc r={.27} h={1.04} y={.55} color={body} surface="metal" wire={wire}/>
      {!wire&&<>
        <Box size={[.079,.59,.045]} at={[0,.54,.264]} color={ink}/>
        <Box size={[.038,.35,.05]} at={[0,.46,.268]} color={aqua}/>
        <Disc r={.052} h={.15} y={1.35} color={steel}/>
        <Disc r={.13} h={.032} y={1.433} color={rim}/>
      </>}
      <Disc r={.27} top={.1} h={.16} y={1.15} color={body} wire={wire}/>
      {[.13,.91,1.24].map((y,j)=><Disc key={j} r={j===2 ? .12 : .29} h={.09} y={y} color={rim} wire={wire}/>)}
    </group>)}
  </group>
  if(/data|payments|marketplace|energy/.test(kind))return <group>
    {[0,1,2].map(i=><group key={i} position={[0,.41*i,0]}>
      <Disc r={.5} h={.31} y={.2} color={body} wire={wire}/>
      <Disc r={.44} h={.07} y={.4} color={rim} wire={wire}/>
    </group>)}
  </group>
  return <group>
    <Box size={[1.08,.95,.8]} at={[0,.52,0]} color={body} surface="metal" wire={wire}/>
    <Box size={[1.18,.13,.93]} at={[0,1.06,0]} color={rim} wire={wire}/>
    {[.32,.55,.78].map(y=><Box key={y} size={[.92,.09,.84]} at={[0,y,0]} color={wire?rim:ink} wire={wire}/>)}
  </group>
}

// Demand frames stop once the camera and fittings reach their targets.
function Travel({at,scale=1,reduce,children}:{at:Point;scale?:number;reduce:boolean;children:React.ReactNode}){
  const ref=useRef<Group>(null)
  useFrame(({invalidate},dt)=>{
    const g=ref.current
    if(!g)return
    const blend=reduce?1:1-Math.exp(-8*Math.min(dt,.07))
    const [x,y,z]=at
    g.position.x+=(x-g.position.x)*blend
    g.position.y+=(y-g.position.y)*blend
    g.position.z+=(z-g.position.z)*blend
    g.scale.y+=(scale-g.scale.y)*blend
    if(Math.abs(x-g.position.x)+Math.abs(y-g.position.y)+Math.abs(z-g.position.z)+Math.abs(scale-g.scale.y)>.002)invalidate()
  })
  return <group ref={ref}>{children}</group>
}

function anchor(node:FormationNode):Point {
  const [x,,z]=node.position
  return [.44*x,.44,.52*z]
}
function Rig({focus,view,inspect,rotation,reduceMotion,onLost}:Pick<Props,'view'|'inspect'|'rotation'|'reduceMotion'|'onLost'>&{focus:Point}){
  const {camera,size,gl,invalidate}=useThree()
  const line=view==='Trial'
  const yaw=useRef(rotation)
  const center=useRef([0,.55,0])
  const zoom=useRef(0)
  const elevation=useRef(9)
  useEffect(()=>{
    const canvas=gl.domElement
    canvas.addEventListener('webglcontextlost',onLost)
    return ()=>canvas.removeEventListener('webglcontextlost',onLost)
  },[gl,onLost])
  useEffect(()=>{invalidate()},[inspect,rotation,focus,invalidate])
  useFrame((_,dt)=>{
    const cam=camera as OrthographicCamera
    const fit=line?Math.min(size.width/10.82,size.height/7.35):Math.min(size.width/9.85,size.height/8.05)
    const targetZoom=inspect?(line?Math.min(size.width/4.6,size.height/4.95):fit*2.45):fit
    const blend=reduceMotion||!zoom.current?1:1-Math.exp(-8*Math.min(dt,.07))
    const target=inspect?[focus[0],focus[1]+.7,focus[2]]:[0,line?1.48:.5,0]
    const c=center.current
    for(let i=0;i<3;i++)c[i]+=(target[i]-c[i])*blend
    yaw.current+=(rotation-yaw.current)*blend
    zoom.current+=(targetZoom-zoom.current)*blend
    cam.zoom=zoom.current
    const targetPitch=line?(inspect?2.4:4.2):inspect?5.8:9
    elevation.current+=(targetPitch-elevation.current)*blend
    const pitch=elevation.current
    cam.position.set(c[0]+Math.sin(yaw.current)*10,c[1]+pitch,c[2]+Math.cos(yaw.current)*10)
    cam.lookAt(c[0],c[1],c[2])
    cam.updateProjectionMatrix()
    if(Math.abs(zoom.current-targetZoom)+Math.abs(yaw.current-rotation)+Math.abs(c[0]-target[0])+Math.abs(c[2]-target[2])+Math.abs(c[1]-target[1])+Math.abs(pitch-targetPitch)>.002)invalidate()
  })
  return null
}

const colors:Record<FormationNode['material'],string>={
  water:'#539dd8',glass:'#a7dbdf',metal:'#95a8ba',stone:'#ccb998',fire:'#f28456',
  light:'#f6e8b7',energy:'#f8bd5a',vegetation:'#6d9f74',fabric:'#d79389',custom:'#ece6d8',
}
function Scene(props:Props){
  const {stations,design,theme,selection,onSelect,view,reduceMotion}=props
  const palette=FILE_FOLDER_PALETTES[theme]
  const wire=view==='Blueprint',parts=view==='Parts'
  const plus=theme==='plus-white-gold'
  const rim=wire?'#7fdee3':palette.accent
  const body=wire?'#c1efff':palette.structure
  const nodes=(design?.nodes||[]).filter(n=>n.kind!=='foundation').slice(0,8)
  const selectedIndex=stations.findIndex(s=>s.blueprintKey===selection)
  const picked=nodes.find(n=>n.id===selection)
  const focus:Point=picked?anchor(picked):selectedIndex>=0?location(selectedIndex,stations.length):[0,0,0]
  if(parts)focus[1]+=picked ? .45+nodes.indexOf(picked)*.29 : .8
  return <>
    <Rig {...props} focus={props.trial?PRESS_FOCUS:focus}/>
    <EnterpriseMaterialLighting intensity={.53}/>
    <hemisphereLight args={['#f0f7ff','#8196a8',1.1]}/>
    <directionalLight position={[-4,8,5]} intensity={1.95} color="#fff3e2" castShadow={!wire}
      shadow-mapSize={[512,512]} shadow-camera-left={-5.6} shadow-camera-right={5.6}
      shadow-camera-top={5.6} shadow-camera-bottom={-5.6} shadow-normalBias={.018} shadow-bias={-.0004}/>
    <directionalLight position={[3,3,-4]} intensity={1.4} color="#ccefff"/>
    {!wire&&<mesh receiveShadow rotation={[-Math.PI/2,0,0]} position={[0,-.46,0]}>
      <planeGeometry args={[32,32]}/><shadowMaterial transparent opacity={.24}/>
    </mesh>}
    {props.trial?<PackingLine frame={props.trial} theme={theme}/>:<>
    <gridHelper args={[38,76,wire?'#4b93ae':'#9bb1bb',wire?'#2b5670':'#c5d4d9']} position={[0,-.45,0]}/>
    <Disc r={4.32} h={.18} y={-.35} color={wire?ink:steel} surface={wire?undefined:'metal'}/>
    <Disc r={4.32} h={.05} y={-.235} color={rim} surface={plus&&!wire?'gold':undefined}/>
    <Disc r={4.29} h={.15} y={-.135} color={wire?'#154560':'#506879'} surface={wire?undefined:plus?'marble':'paving'}/>
    {[2.28,2.38,3.54,4.18].map(r=><mesh key={r} rotation={[-Math.PI/2,0,0]} position={[0,-.05,0]}>
      <ringGeometry args={[r-.012,r+.012,96]}/><meshBasicMaterial color={rim}/>
    </mesh>)}
    <Disc r={1.99} h={.35} y={.1} color={body} wire={wire}/>
    <Disc r={2.02} h={.08} y={.29} color={rim}/>
    <Disc r={1.97} h={.1} y={.37} color={wire?ink:'#b6c7d3'} surface={wire?undefined:plus?'marble':'metal'}/>
    {nodes.map((node,i)=>{
      const [x,y,z]=anchor(node)
      const [w,h,d]=node.size
      const selected=node.id===selection
      return <Travel key={node.id} at={[x,y+(parts ? .45+i*.29 : 0),z]} reduce={reduceMotion}>
        <group scale={[w*.53,h*.72,d*.53]} onClick={e=>{e.stopPropagation();onSelect(node.id)}}>
          <Disc r={.61} h={.1} y={.05} color={selected?aqua:rim}/>
          <Instrument kind={node.name.toLowerCase()} body={wire?body:colors[node.material]} rim={selected?aqua:rim} wire={wire}/>
        </group>
      </Travel>
    })}
    {stations.map((station,i)=>{
      const [x,,z]=location(i,stations.length)
      const selected=station.blueprintKey===selection
      const state=station.state
      const accent=selected?aqua:state==='active'?'#66ddb2':state==='building'?brass:rim
      const fraction=state==='building'?MathUtils.clamp((station.progress||0)/100,0,1):1
      const height=state==='building' ? .1+.9*fraction : 1
      const outline=wire||(!parts&&['planned','unavailable','unknown','funding_gate'].includes(state))
      return <group key={station.blueprintKey} rotation={[0,Math.atan2(x,z),0]}>
        <Box at={[0,0,2.63]} size={[.068,.04,1.32]} color={accent}/>
        <group position={[0,0,3.52]} onClick={e=>{e.stopPropagation();onSelect(station.blueprintKey)}}>
          <Disc r={.76} h={.13} y={.02} color={accent}/>
          <Disc r={.68} h={.11} y={.14} color={wire?ink:'#b6c7d3'} surface={wire?undefined:plus?'gold':'metal'}/>
          {selected&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.1,0]}>
            <ringGeometry args={[.8,.88,48]}/><meshBasicMaterial color={aqua}/>
          </mesh>}
          <Travel at={[0,.2+(parts ? .8 : 0),0]} scale={parts?1:height} reduce={reduceMotion}>
            <Instrument kind={station.blueprintKey} body={outline?'#a7d3e3':body} rim={accent} wire={outline}/>
          </Travel>
          {(station.system?.configuration?.appliedParts||station.build?.applied_parts||[]).slice(0,5).map((_,j)=>
            <Travel key={j} at={[(j-2)*.21,parts ? .42 : .21,.48]} reduce={reduceMotion}>
              <Box size={[.16,.13,.14]} at={[0,0,0]} color={brass} wire={wire}/>
            </Travel>)}
          {state==='building'&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.21,0]}>
            <ringGeometry args={[.6,.73,48,1,0,Math.PI*2*fraction]}/><meshBasicMaterial color={brass}/>
          </mesh>}
        </group>
      </group>
    })}
    </>}
  </>
}

export default function FileFolderAssemblyScene(props:Props){
  return <Canvas shadows={{type:PCFShadowMap}} orthographic camera={{position:[5,10,11],near:.1,far:80}} dpr={[1,1.5]}
    frameloop="demand" gl={{antialias:true,alpha:true,powerPreference:'low-power'}}
    fallback={<span>Use the station selector below to inspect the plan.</span>}>
    <Scene {...props}/>
  </Canvas>
}
