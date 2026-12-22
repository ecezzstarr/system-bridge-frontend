'use client'

import { Component, Suspense, type ReactNode } from 'react'
import { CityMaterial, type CitySurface } from './file-folder-city-material'
import { FileFolderLuxuryMaterial } from './file-folder-luxury-material'

// A missing texture must leave the underlying model and controls available.
class FinishBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export type FinishKind = CitySurface | 'marble' | 'gold'
export function WorkshopMaterial({ surface, color, repeat = 1 }: {
  surface: FinishKind; color: string; repeat?: number
}) {
  const fallback = <meshStandardMaterial color={color} metalness={surface === 'metal' || surface === 'gold' ? .64 : .16} roughness={.4}/>
  return <FinishBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
      {surface === 'marble' || surface === 'gold'
        ? <FileFolderLuxuryMaterial color="#ffffff" gold={surface === 'gold'}/>
        : <CityMaterial kind={surface} tint={color} tileX={repeat} tileY={repeat}/>}
    </Suspense>
  </FinishBoundary>
}
