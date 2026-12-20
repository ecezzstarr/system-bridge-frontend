// Compatibility interface for retired deployment controls. No external execution.
export const WEAVE_CLOUD={project:'',region:'',service:'weave-owned',triggerLocation:''}
export function cloudBuildControlStatus(){return {...WEAVE_CLOUD,previewConfigured:false,promoteConfigured:false}}
export async function triggerWeaveCloudBuild(action:'preview'|'promote'):Promise<{action:string;operationName:string|null;triggerId:string;sourceRef:string;raw:unknown}>{
  throw new Error('Legacy cloud deployment retired. Use the Weave Release Workshop on owned hardware.')
}
