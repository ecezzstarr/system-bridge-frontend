/** The public directory uses commissioned/public records; it never invents
 * listings, available bookings, or capabilities from private drafts. */
export const DIRECTORY_CATEGORIES=[
 {key:'all',label:'All'}, {key:'shops',label:'Shops'}, {key:'services',label:'Services'},
 {key:'platforms',label:'Platforms'}, {key:'learning',label:'Learning'}, {key:'media',label:'Media'},
] as const
export type DirectoryCategory=typeof DIRECTORY_CATEGORIES[number]['key']
export function parseDirectoryCategory(input:unknown):DirectoryCategory{
 return DIRECTORY_CATEGORIES.find(item=>item.key===input)?.key||'all'
}
export function matchesHostedCategory(theme:string,category:DirectoryCategory):boolean{
 return category==='all'||(category==='shops'&&theme==='commerce')||(category==='platforms'&&theme==='platform')
}
export function matchesDoorCategory(door:any,category:DirectoryCategory):boolean{
 return category==='all'||
  (category==='shops'&&door.has_products===true)||
  (category==='services'&&door.has_services===true)||
  (category==='platforms'&&door.has_public_platform===true)||
  (category==='learning'&&door.has_public_learning===true)||
  (category==='media'&&door.has_public_media===true)
}
