import {findNamedFlamePage} from '@/lib/weave-action-search'
import {sql} from '@/lib/db'
import type {FlameDirection,FlameMovement} from '@/lib/flame-environment'
import {normalizeEnvironmentPageRoute,WEAVE_ENVIRONMENT_REGISTRY} from '@/lib/weave-environment-registry'

const denied=():FlameMovement=>({kind:'navigation',state:'blocked',summary:'That page is not available from your current workspace.',directions:[]})

export function decideEchoNamedPage(entries:FlameDirection[],hidden:ReadonlySet<string>):FlameMovement{
  const directions=entries.filter(page=>!hidden.has(page.href)&&!hidden.has(normalizeEnvironmentPageRoute(page.href)))
  if(!directions.length)return denied()
  // Do not auto-select if the spoken name matched several distinct pages,
  // even when only one currently has a visible door.
  if(entries.length!==1)return {kind:'navigation',state:'ready',summary:'I found more than one page with that name. Choose the named door or ask me to open one of the listed options.',directions:directions.slice(0,6)}
  return {kind:'navigation',state:'ready',summary:'Opening '+directions[0].title+'. The page still checks your access.',directions,navigate:directions[0].href}
}

/** Respect existing Environment Organizer visibility without loading its UI or writing schema. */
export async function echoNamedPage(entries:FlameDirection[]):Promise<FlameMovement>{
  if(!entries.length)return denied()
  try{
    const [table]=await sql`SELECT to_regclass('weave_environment_surfaces') IS NOT NULL AS present`
    let hidden=new Set<string>()
    if(table?.present){
      const paths=[...new Set(entries.flatMap(page=>[page.href,normalizeEnvironmentPageRoute(page.href)]))]
      const keys=WEAVE_ENVIRONMENT_REGISTRY.map(surface=>surface.key)
      const settings=await sql`SELECT route,is_visible FROM weave_environment_surfaces
        WHERE route=ANY(${paths}::text[]) AND surface_key=ANY(${keys}::text[])`
      hidden=new Set(settings.filter(row=>row.is_visible===false).map(row=>String(row.route)))
    }
    return decideEchoNamedPage(entries,hidden)
  }catch{
    return {kind:'navigation',state:'blocked',summary:'I could not verify that page is available right now. Try again shortly.',directions:[]}
  }
}

/** Role comes from the caller's verified session, not from the message body. */
export async function resolveFlamePlace(role:string,message:string){
  const match=findNamedFlamePage(role,message)
  return match?await echoNamedPage(match.entries):null
}
