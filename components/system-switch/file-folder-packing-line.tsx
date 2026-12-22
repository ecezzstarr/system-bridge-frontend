'use client'

import { memo, useLayoutEffect, useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import { Object3D, type InstancedMesh } from 'three'
import { INFEED, EXIT, type LineFrame } from '@/lib/file-folder-line-trial'
import { FILE_FOLDER_PALETTES, type FileFolderThemeId } from '@/lib/file-folder-world-presets'
import { WorkshopMaterial, type FinishKind } from './file-folder-workshop-material'

type Point = [number, number, number]
const dark = '#203343', pale = '#e3ebf0', steel = '#b2c2cf'
const pitch = .8
const pressX = (INFEED - EXIT) * pitch / 2
const length = (INFEED + EXIT + 1) * pitch
export const PRESS_FOCUS: Point = [pressX, 1.18, 0]

function Rail({ at, size, color = steel, surface }: { at: Point; size: Point; color?: string; surface?: FinishKind }) {
  return <mesh position={at} castShadow receiveShadow>
    <boxGeometry args={size}/>
    {surface ? <WorkshopMaterial surface={surface} color={color}/> :
      <meshStandardMaterial color={color} metalness={.68} roughness={.31}/>}
  </mesh>
}

function Shaft({ at, radius, height, color = steel }: { at: Point; radius: number; height: number; color?: string }) {
  return <mesh position={at} castShadow>
    <cylinderGeometry args={[radius, radius, height, 24]}/>
    <meshStandardMaterial color={color} metalness={.84} roughness={.24}/>
  </mesh>
}

const Frame = memo(function Frame({ theme }: { theme: FileFolderThemeId }) {
  const plus = theme === 'plus-white-gold'
  const { accent } = FILE_FOLDER_PALETTES[theme]
  const trim = plus ? 'gold' : 'metal'
  return <>
    <RoundedBox args={[9.64, .26, 3.6]} position={[0, -.15, 0]} radius={.1} smoothness={2} receiveShadow>
      <WorkshopMaterial surface={plus ? 'marble' : 'paving'} color="#c6d0d6" repeat={3}/>
    </RoundedBox>
    {[-1, 1].map(side => <group key={side}>
      <Rail size={[9.2, .04, .052]} at={[0, 0, 1.52 * side]} color={dark}/>
      <Rail size={[length, .26, .1]} at={[0, 1.01, .63 * side]} color={pale} surface="metal"/>
      <Rail size={[length, .045, .035]} at={[0, 1.04, .695 * side]} color={accent} surface={trim}/>
      {[-3.95, -1.9, pressX, 3.95].map(x => <group position={[x, 0, .52 * side]} key={x}>
        <Shaft at={[0, .065, 0]} radius={.19} height={.14} color={dark}/>
        <Shaft at={[0, .18, 0]} radius={.105} height={.13}/>
        <Rail at={[0, .59, 0]} size={[.18, .71, .19]} color={steel}/>
        <Rail at={[0, .45, -side * .26]} size={[.115, .1, .52]} color={dark}/>
      </group>)}
      <Rail size={[length - .5, .11, .1]} at={[0, .45, side * .52]} color={dark}/>
      <Rail size={[length, .065, .05]} at={[0, 1.29, side * .55]} color={steel}/>
      {[-4.28, -2.24, -.34, 1.94, 4.28].map(x => <Rail key={x}
        size={[.065, .33, .08]} at={[x, 1.16, side * .58]} color={dark}/>)}
    </group>)}
    <Rail at={[0, .89, 0]} size={[length, .09, 1.18]} color={dark}/>
    <group position={[pressX, 0, 0]}>
      {[-1, 1].map(side => <group key={side}>
        <Rail size={[1.72, .15, .48]} at={[0, .085, 1.02 * side]} color={dark}/>
        {[-.69, .69].map(x => <group key={x}>
          <Rail at={[x, 1.55, side * .94]} size={[.13, 2.87, .17]} surface="metal" color={pale}/>
          <Rail at={[x, 1.54, side * 1.034]} size={[.051, 2.72, .018]} color={dark}/>
        </group>)}
        <mesh position={[0, 1.85, side * .93]}>
          <boxGeometry args={[1.26, 1.99, .027]}/>
          <meshPhysicalMaterial color="#80c8d6" roughness={.12} clearcoat={1} transparent opacity={.18} depthWrite={false}/>
        </mesh>
        <Rail at={[0, .82, side * .94]} size={[1.35, .08, .12]} color={steel}/>
      </group>)}
      <RoundedBox args={[1.8, .39, 2.26]} position={[0, 3, 0]} radius={.07} smoothness={2} castShadow>
        <WorkshopMaterial surface="metal" color={pale}/>
      </RoundedBox>
      <Rail at={[0, 2.96, 0]} size={[1.83, .1, 2.29]} color={accent} surface={trim}/>
      <Shaft at={[0, 3.45, 0]} radius={.3} height={.55}/>
      {[3.24, 3.72].map(y => <Shaft key={y} at={[0, y, 0]} radius={.35} height={.09} color={dark}/>)}
      <Shaft at={[-.61, 3.44, .74]} radius={.055} height={.5}/>
      <Shaft at={[-.61, 3.63, .74]} radius={.095} height={.24} color={dark}/>
      <mesh position={[-.61, 3.69, .74]}>
        <cylinderGeometry args={[.106, .106, .132, 16]}/><meshStandardMaterial emissive="#14c794"/>
      </mesh>
      <Rail at={[.77, 1.95, 1.16]} size={[.57, .73, .18]} color={dark}/>
      <mesh position={[.77, 2.04, 1.256]}>
        <planeGeometry args={[.42, .35]}/><meshStandardMaterial color="#11314c" emissive="#0e4559"/>
      </mesh>
      {[.26, .17, .31].map((w, i) => <mesh key={w} position={[.59 + w / 2, 2.14 - i * .09, 1.259]}>
        <planeGeometry args={[w, .035]}/><meshBasicMaterial color={i === 1 ? '#59dec4' : '#c8edf0'}/>
      </mesh>)}
      {[.65, .88].map((x, i) => <mesh key={x} position={[x, 1.73, 1.274]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[.063, .063, .055, 16]}/><meshStandardMaterial color={i ? '#ee6345' : '#4ee5b3'}/>
      </mesh>)}
    </group>
  </>
})

// All 32 rollers share one geometry and one draw call. The surface velocity
// matches the belt's slot pitch. Stopped cartons accumulate behind the press.
const rollers = 32
const radius = .131
function Rollers({ time }: { time: number }) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const shaft = new Object3D()
    shaft.rotation.set(Math.PI / 2, -time * pitch / radius, 0)
    for (let index = 0; index < rollers; index++) {
      shaft.position.set(((index + .5) / rollers - .5) * length, 1.05, 0)
      shaft.updateMatrix()
      mesh.current.setMatrixAt(index, shaft.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  }, [time])
  return <instancedMesh args={[undefined, undefined, rollers]} ref={mesh} receiveShadow>
    <cylinderGeometry args={[radius, radius, 1.2, 16]}/>
    <meshStandardMaterial color={pale} metalness={.73} roughness={.3} flatShading/>
  </instancedMesh>
}

const Carton = memo(function Carton({ packed }: { packed: boolean }) {
  return <>
    <mesh castShadow receiveShadow>
      <boxGeometry args={[.66, .61, .72]}/>
      <meshStandardMaterial color="#c18b50" roughness={.86}/>
    </mesh>
    <mesh>
      <boxGeometry args={[.12, .618, .726]}/>
      <meshStandardMaterial color={packed ? '#0e7f71' : '#e8bb80'} roughness={.46}/>
    </mesh>
    {packed && <mesh position={[.174, .032, 0]}>
      <boxGeometry args={[.195, .159, .73]}/><meshStandardMaterial color="#fff7ee"/>
    </mesh>}
  </>
})

export function PackingLine({ frame, theme }: { frame: LineFrame; theme: FileFolderThemeId }) {
  return <>
    <Frame theme={theme}/>
    <Rollers time={frame.time}/>
    <group position={[pressX, 2.394 - .5 * frame.press, 0]}>
      <Shaft at={[0, .54, 0]} radius={.142} height={1.02}/>
      {[-.44, .44].map(x => <Shaft key={x} at={[x, .54, 0]} radius={.054} height={1.02}/>)}
      <Rail at={[0, 0, 0]} size={[1.08, .145, 1.01]} color="#efa43e"/>
      <Rail at={[0, -.086, 0]} size={[.69, .027, .81]} color={dark}/>
    </group>
    {frame.parcels.map(parcel => <group key={parcel.id} position={[pressX + parcel.position * pitch, 1.486, 0]}>
      <Carton packed={parcel.packed}/>
    </group>)}
  </>
}
