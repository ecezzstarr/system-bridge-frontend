'use client'

import { Component, Suspense, type ReactNode } from 'react'
import { useLoader } from '@react-three/fiber'
import { TextureLoader } from 'three'
import { CITY_ATLAS, CityFinish, type CitySurface } from './file-folder-city-material'
import { LUXURY_SURFACES, LuxuryFinish } from './file-folder-luxury-material'

// A failed optional download resolves to an empty texture once per URL.
// Rejecting the shared loader promise would report one error for every mesh.
class WorkshopLoader extends TextureLoader {
  load(...[url, ready, progress]: Parameters<TextureLoader['load']>) {
    const texture = super.load(url, ready, progress, () => ready?.(texture))
    return texture
  }
}

// Keep the model usable if the device cannot derive the surface maps.
class FinishBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export type FinishKind = CitySurface | 'marble' | 'gold'
type FinishProps = { surface: FinishKind; color: string; repeat?: number }

function Surface({ surface, color, repeat = 1, fallback }: FinishProps & { fallback: ReactNode }) {
  const url = surface === 'gold' ? LUXURY_SURFACES[1] : surface === 'marble' ? LUXURY_SURFACES[0] : CITY_ATLAS
  const texture = useLoader(WorkshopLoader, url)
  if (!texture.image) return fallback
  return surface === 'marble' || surface === 'gold'
    ? <LuxuryFinish source={texture} color="#ffffff" gold={surface === 'gold'}/>
    : <CityFinish atlas={texture} kind={surface} tint={color} tileX={repeat} tileY={repeat}/>
}

export function WorkshopMaterial(props: FinishProps) {
  const metal = props.surface === 'metal' || props.surface === 'gold'
  const fallback = <meshStandardMaterial color={props.color} metalness={metal ? .64 : .16} roughness={.4}/>
  return <FinishBoundary fallback={fallback}>
    <Suspense fallback={fallback}><Surface {...props} fallback={fallback}/></Suspense>
  </FinishBoundary>
}
