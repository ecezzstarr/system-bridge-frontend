'use client'

import { createContext, useContext, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Html } from '@react-three/drei'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { COMPANY_GROUND_DEPARTMENTS, CompanyGroundTimeline, type CurrentCompanyEvent, type GroundRole } from './company-event-ground'
import styles from './company-event-ground.module.css'

type Department = typeof COMPANY_GROUND_DEPARTMENTS[number]
type Material = 'stone' | 'roof' | 'glass' | 'brass' | 'road'

const districts = {
  bridger: {position:[-8,0,-10] as const, roof:'#477687', light:'#c5eef3'},
  agent:   {position:[8,0,-10] as const, roof:'#6c5843', light:'#ffe3ac'},
  client:  {position:[-8,0,8] as const, roof:'#449183', light:'#c7f3e3'},
  admin:   {position:[8,0,8] as const, roof:'#404c66', light:'#ffe0a4'},
}

const StoneTexture = createContext<CanvasTexture|null>(null)

function useLimestone() {
  const map=useMemo(()=>{
    const surface=document.createElement('canvas')
    surface.width=surface.height=128
    const ctx=surface.getContext('2d')
    if(ctx){
      ctx.fillStyle='#f6ebd3'
      ctx.fillRect(0,0,128,128)
      for(let y=0;y<128;y+=2)for(let x=0;x<128;x+=2){
        const n=(x*83+y*41+x*y*11)%31
        ctx.fillStyle='rgba(65,43,23,'+n/325+')'
        ctx.fillRect(x,y,2,2)
      }
      ctx.strokeStyle='#b7a586'
      ctx.lineWidth=1
      for(let y=0;y<128;y+=16){
        ctx.beginPath();ctx.moveTo(0,y+.5);ctx.lineTo(128,y+.5)
        for(let x=(y%32===0?0:16);x<128;x+=32){ctx.moveTo(x+.5,y);ctx.lineTo(x+.5,y+16)}
        ctx.stroke()
      }
    }
    const texture=new CanvasTexture(surface)
    texture.colorSpace=SRGBColorSpace
    texture.wrapS=texture.wrapT=RepeatWrapping
    return texture
  },[])
  useEffect(()=>()=>map.dispose(),[map])
  return map
}

function Block({at,size,kind='stone',tint}:{at:[number,number,number];size:[number,number,number];kind?:Material;tint?:string}) {
  const stone=useContext(StoneTexture)
  return <mesh position={at}>
    <boxGeometry args={size}/>
    {kind==='stone'?<meshStandardMaterial map={stone} bumpMap={stone} bumpScale={.035} roughness={.87}/>:kind==='glass'
      ?<meshStandardMaterial color="#233f48" emissive={tint??'#82cbc5'} emissiveIntensity={.26} roughness={.32} metalness={.25}/>
      :<meshStandardMaterial color={tint??(kind==='brass'?'#c5a46e':'#91866c')} roughness={kind==='road'?.92:.54} metalness={kind==='brass'?.5:.07}/>}
  </mesh>
}

function Pavilion({department,role}:{department:Department;role:GroundRole}) {
  const {position,roof,light}=districts[department.role]
  const own=role===department.role
  const href=own?department.href:role==='visitor'?department.guest:null
  const w=6.4,d=4.5
  const mainHeight=department.role==='admin'?4.5:department.role==='agent'?2.5:3.1
  const enter=(event:{stopPropagation:()=>void;delta:number})=>{
    if(!href||event.delta>5)return
    event.stopPropagation()
    window.location.assign(href)
  }
  return <group position={position} name={department.name}>
    <mesh position={[.36,-.495,.92]} rotation={[-Math.PI/2,0,0]} scale={[1.28,1,1]}>
      <circleGeometry args={[3.55,24]}/><meshBasicMaterial color="#21352d" transparent opacity={.4} depthWrite={false}/>
    </mesh>
    <Block at={[0,-.34,.5]} size={[7.6,.24,7]} kind="road" tint="#ddd0b4"/>
    <Block at={[0,-.17,0]} size={[7.1,.32,5.4]}/>
    <group onClick={href?enter:undefined}>
      <Block at={[0,mainHeight/2,0]} size={[w,mainHeight,d]}/>
      <Block at={[0,mainHeight-.02,0]} size={[w+.4,.24,d+.35]} kind="brass"/>
      {department.role==='bridger'&&[-1.85,0,1.85].map((x,i)=><group key={x}>
        <Block at={[x,mainHeight+.65-i*.16,-.45]} size={[1.6,1.3-i*.32,3]} kind="glass" tint={light}/>
        <Block at={[x,mainHeight+1.35-i*.32,-.45]} size={[1.75,.17,3.2]} kind="roof" tint={roof}/>
      </group>)}
      {department.role==='agent'&&[-1.6,1.6].map(x=><mesh key={x} position={[x,mainHeight+.55,0]} rotation={[Math.PI/2,0,Math.PI/4]}>
        <cylinderGeometry args={[1.8,1.8,4.65,4,1,false,0,Math.PI]}/>
        <meshStandardMaterial color={roof} roughness={.7} side={2}/>
      </mesh>)}
      {department.role==='client'&&<>
        <Block at={[0,mainHeight+.42,0]} size={[4.6,.84,3.4]} kind="glass" tint={light}/>
        <Block at={[0,mainHeight+.9,0]} size={[4.8,.17,3.6]} kind="roof" tint={roof}/>
        {[-2.37,-1.4,-.47,.47,1.4,2.37].map(x=><Block key={x} at={[x,mainHeight+.39,1.79]} size={[.08,.83,.13]} kind="brass"/>)}
      </>}
      {department.role==='admin'&&<>
        <Block at={[0,mainHeight+.55,-.2]} size={[3.3,1.1,3.2]} kind="roof" tint={roof}/>
        <Block at={[0,mainHeight+1.2,-.2]} size={[2.25,.25,2.1]} kind="brass"/>
        <mesh position={[0,mainHeight+1.75,-.2]}>
          <octahedronGeometry args={[.48,0]}/><meshStandardMaterial color={light} emissive={light} emissiveIntensity={.45}/>
        </mesh>
      </>}
      {[-2.62,-1.67,1.67,2.62].map(x=><group key={x}>
        <Block at={[x,1.25,2.28]} size={[.61,1.35,.12]} kind="glass" tint={light}/>
        <Block at={[x,.55,2.37]} size={[.73,.1,.23]} kind="brass"/>
        {department.role==='admin'&&<Block at={[x,3.4,2.28]} size={[.61,1.45,.12]} kind="glass" tint={light}/>}
      </group>)}
      {[-1.03,1.03].map(x=><Block key={x} at={[x,1.07,2.64]} size={[.21,2.15,.27]}/>)}
      <Block at={[0,1.02,2.31]} size={[1.62,2,.15]} kind="glass" tint={href?light:'#355563'}/>
      <Block at={[0,2.24,2.66]} size={[2.45,.15,1.02]} kind="brass"/>
      <Block at={[0,.02,2.72]} size={[2.9,.18,1.15]} kind="road" tint="#d9c49c"/>
    </group>
    <Html center position={[position[0]<0?.65:-.65,.64,3.48]} zIndexRange={[18,16]} className={styles.anchored}>
      {href?<Link href={href} prefetch={false} data-ground-building={department.role} className={styles.plaque}>
        <span>{department.name}</span><span aria-hidden="true">↗</span>
      </Link>:<span data-ground-building={department.role} className={styles.plaque} aria-label={department.name+' · Department access'}>{department.name}</span>}
    </Html>
  </group>
}

function Cypress({x,z,tall}:{x:number;z:number;tall:number}){
  return <group position={[x,0,z]}>
    <mesh position={[0,tall*.08,0]}><cylinderGeometry args={[.08,.16,.76,7]}/><meshStandardMaterial color="#735b42"/></mesh>
    <mesh position={[0,tall*.51,0]} scale={[.67,tall*.58,.64]}>
      <dodecahedronGeometry args={[1,0]}/><meshStandardMaterial color={tall>2.2?'#38654d':'#547757'} roughness={.95}/>
    </mesh>
  </group>
}

export function CompanyGroundsArchitecture({event,role}:{event:CurrentCompanyEvent;role:GroundRole}) {
  const stone=useLimestone()
  return <group name="company-grounds">
    <StoneTexture.Provider value={stone}>
      {COMPANY_GROUND_DEPARTMENTS.map(department=><Pavilion key={department.role} department={department} role={role}/>)}
      {[-8,8].map(x=><group key={x} position={[x,0,0]}>
        <Block at={[0,-.44,0]} size={[2.3,.12,32]} kind="road" tint="#c2b496"/>
        <Block at={[0,-.37,.3]} size={[5.5,.1,5.6]} kind="road" tint="#ddc69d"/>
        {[-2.1,2.1].map(z=><group key={z}>
          <Block at={[x>0?-2.28:2.28,.54,z]} size={[.11,1.85,.11]} kind="brass"/>
          <Block at={[x>0?-2.28:2.28,1.49,z]} size={[.28,.34,.28]} kind="glass" tint="#ffdc90"/>
        </group>)}
      </group>)}
      {[-1,1].flatMap(side=>[-15.6,-12.4,-6.3,5.6,11.4,14.2,16.4].map((z,i)=>
        <Cypress key={side+':'+z} x={side*(i%2===0?5.7:10.65)} z={z} tall={1.9+(i%3)*.37}/>
      ))}
      {[-8,8].map(x=><group key={'approach-'+x}>
        <Block at={[x,-.43,17]} size={[4.6,.12,6.3]} kind="road" tint="#c6b693"/>
        {[-1.6,1.6].map(d=><Block key={d} at={[x+d,-.355,17]} size={[.08,.045,6.3]} kind="brass"/>)}
      </group>)}
      {[-1,1].map(side=><group key={'orchard-'+side}>
        {Array.from({length:10},(_,i)=><Cypress key={i} x={side*(5.5+(i%5)*2.6)} z={-17.3-Math.floor(i/5)*4.3+(i%2)*.55} tall={2.5+(i%4)*.43}/>)}
        <Block at={[side*8.4,-.4,-16.85]} size={[5.2,.15,4.2]} kind="road" tint="#ad9c7d"/>
        <Block at={[side*8.4,-.43,-24]} size={[1.7,.1,12]} kind="road" tint="#b6a17f"/>
      </group>)}
      <Block at={[0,.36,.5]} size={[16.5,.28,2.8]} kind="road" tint="#d7c8a6"/>
      {[-.91,1.91].map(z=><Block key={z} at={[0,.81,z]} size={[16.5,.14,.1]} kind="brass"/>)}
      <Block at={[0,1.12,1.91]} size={[7,.85,.13]} kind="roof" tint="#34423d"/>
    </StoneTexture.Provider>
    <Html center position={[0,1.62,2.02]} zIndexRange={[10,3]} className={styles.anchored}>
      <div className={styles.bridgeSign}><CompanyGroundTimeline event={event}/></div>
    </Html>
  </group>
}
