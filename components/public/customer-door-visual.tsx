import { DEFAULT_SCENE, normalizeSceneArtDirection, type SceneArtDirection } from '@/lib/customer-door-art-direction'
import styles from './customer-door-story.module.css'

export function CustomerDoorVisual({ url, alt, art, preview=false }:{
  url:string; alt:string; art?:SceneArtDirection; preview?:boolean
}){
  const shot=art?normalizeSceneArtDirection(art):DEFAULT_SCENE
  const point=`${shot.focusX}% ${shot.focusY}%`
  return <figure
    data-story-visual
    data-material={shot.material}
    data-frame={shot.frame}
    data-motion={preview?'still':shot.motion}
    className={`${styles.visual} relative m-0 min-w-0 overflow-hidden rounded-2xl`}
  >
    {/* Client assets are not proxied or altered; these are display parameters only. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={url} alt={shot.alt||alt} loading={preview?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full"
      style={{objectFit:shot.fit,objectPosition:point,transformOrigin:point,transform:`scale(${shot.zoom/100})`}}/>
  </figure>
}
