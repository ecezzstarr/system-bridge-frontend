'use client'
import {useEffect} from 'react'
import {useThree} from '@react-three/fiber'
import {PMREMGenerator} from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'

/** One small reflection probe per mounted scene. Preserves authored colors,
 * avoids network HDR downloads and releases GPU resources on scene exit. */
export function EnterpriseMaterialLighting({intensity=.55}:{intensity?:number}){
 const {gl,scene}=useThree()
 useEffect(()=>{
  // Bake broad window reflections once for the glass, brushed metal and water.
  const studio=new RoomEnvironment()
  const generator=new PMREMGenerator(gl)
  const reflections=generator.fromScene(studio,0,.1,100,{size:64})
  studio.dispose()
  generator.dispose()
  const previousEnvironment=scene.environment
  const previousIntensity=scene.environmentIntensity
  scene.environment=reflections.texture
  scene.environmentIntensity=intensity
  return ()=>{
   scene.environment=previousEnvironment
   scene.environmentIntensity=previousIntensity
   reflections.dispose()
  }
 },[gl,scene,intensity])
 return null
}
