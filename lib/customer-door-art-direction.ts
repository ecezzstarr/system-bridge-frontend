export const SCENE_MATERIALS = {
  paper:'Warm paper',
  graphite:'Graphite',
  linen:'Linen',
  daylight:'Daylight',
} as const

export type SceneMaterial = keyof typeof SCENE_MATERIALS
export type SceneArtDirection = {
  material:SceneMaterial
  frame:'landscape'|'portrait'|'square'
  fit:'contain'|'cover'
  motion:'rise'|'push'|'still'
  focusX:number
  focusY:number
  zoom:number
  alt:string
}
export type StoryArtDirection = {hero:SceneArtDirection;detail:SceneArtDirection}

export const DEFAULT_SCENE:SceneArtDirection={
  material:'paper',frame:'landscape',fit:'contain',motion:'rise',focusX:50,focusY:50,zoom:100,alt:'',
}

const integer = (value:unknown,min:number,max:number,fallback:number) =>
  typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value))):fallback

export function normalizeSceneArtDirection(value:unknown):SceneArtDirection{
  const inpt=value&&typeof value==='object'?value as Record<string,unknown>:{}
  return {
    material:typeof inpt.material==='string'&&Object.hasOwn(SCENE_MATERIALS,inpt.material)?inpt.material as SceneMaterial:'paper',
    frame:inpt.frame==='square'||inpt.frame==='portrait'?inpt.frame:'landscape',
    fit:inpt.fit==='cover'?'cover':'contain',
    motion:inpt.motion==='push'||inpt.motion==='still'?inpt.motion:'rise',
    focusX:integer(inpt.focusX,0,100,50),
    focusY:integer(inpt.focusY,0,100,50),
    zoom:integer(inpt.zoom,100,160,100),
    alt:typeof inpt.alt==='string'?inpt.alt.trim().slice(0,160):'',
  }
}

export function normalizeStoryArtDirection(value:unknown):StoryArtDirection{
  const inpt=value&&typeof value==='object'?value as Record<string,unknown>:{}
  return {hero:normalizeSceneArtDirection(inpt.hero),detail:normalizeSceneArtDirection(inpt.detail)}
}
