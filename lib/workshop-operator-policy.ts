// null means singleton fallback; an invalid explicit list authorizes nobody.
export function workshopOperatorIds(value:string|undefined):string[]|null {
 const configured=value?.trim()
 if(!configured)return null
 const ids=configured.split(',').map(id=>id.trim().toLowerCase())
 return ids.every(id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))?[...new Set(ids)]:[]
}
