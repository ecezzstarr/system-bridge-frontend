export type FlameModel = 'eight' | 'echo' | 'river'
export const FLAME_MODEL_BOARD = {
  eight: {name:'Eight',purpose:'Code, releases, and Administrations studies'},
  echo: {name:'Echo',purpose:'Personal conversation and Weave workshop tools'},
  river: {name:'River',purpose:'Conversation and guidance about Weave'},
} as const
export function allowedFlameModels(role:string):readonly FlameModel[]{
  if(role==='admin')return ['eight','echo','river']
  return ['echo','river']
}
export function defaultFlameModel(role:string):FlameModel{return role==='admin'?'eight':'echo'}
export const FLAME_BOARD_OPEN='weave:active-flame-board-open'
