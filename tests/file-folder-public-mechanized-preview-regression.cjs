const assert=require('node:assert/strict')
const fs=require('node:fs')
const read=path=>fs.readFileSync(path,'utf8')

const model=read('components/public/file-folder-mechanized-preview.tsx')
const page=read('app/file-folder-preview/page.tsx')
const pro=read('components/public/pro-file-folder-preview.tsx')
const purchase=read('app/file-folder/page.tsx')
const plus=read('components/system-switch/file-folder-plus-radiant-world.tsx')

for(const tier of ['standard','pro','premium','plus']){
 assert(model.includes(tier+':{base:'),'Every preview tier must have its own physically distinct architecture: '+tier)
 assert(page.includes("id: '"+tier+"'"),'Do not remove a File Folder tier from the public comparison: '+tier)
}
assert(model.includes('<AdaptiveCanvas')&&model.includes('<OrbitControls'),
 'A mechanized preview must be real client-side 3D with orbit and zoom controls')
assert(model.includes('<extrudeGeometry')&&model.includes('<MechanizedGear')&&
 model.includes('<Landmark')&&model.includes('<WorkingDistrict'),
 'Architectural models must include gear geometry, sculpted buildings and separate districts')
assert(model.includes('prefers-reduced-motion: reduce')&&
 model.includes("if(rotor.current&&!reducedMotion)"),
 'Motion must stop on reduced-motion preference')
assert(model.includes('SceneRecovery')&&model.includes('fallback='),
 'WebGL recovery and loading fallback must exist')
assert(model.includes('public architectural models')||model.includes('Public architectural models'),
 'Preview must be explicitly identified as a non-operating concept')
assert(model.includes('equipment at rest')&&model.includes('<FileFolderWorkshopRoom tier={tier}/>'),
 'No public preview may represent fictional sales or active Client systems')
assert(!model.includes('fetch(')&&!model.includes("'/api/")&&
 !model.includes('localStorage')&&!model.includes('sessionStorage'),
 'The preview must not read private Client state or manipulate purchases')
assert(model.includes("tier==='plus'")&&model.includes('FileFolderLuxuryMaterial'),
 'Plus concept must use its approved marble and gold PBR implementation')
assert(model.includes('CityMaterial'),'Other tiers retain repository-owned physical texture atlas')

assert(['<OpenWorkshop/>','<OperationsCampus/>','<FabricationEstate/>','<ConnectedEnterprise/>'].every(landmark=>model.includes(landmark)),
 'Every exterior must have its own building layout, not just a different material')
assert(page.includes('tier.image')&&page.includes('mechanizedTier===tier.id')&&
 page.includes('View tier artwork')&&page.includes('Explore mechanized 3D'),
 'Keep artwork and 3D as separate public views for all four tiers')
assert(pro.includes('PRO_FILE_FOLDER_REFERENCE.posterAssetPath')&&
 pro.includes('viewMechanized')&&pro.includes('<FileFolderMechanizedPreview tier="pro"/>'),
 'Bridger and public Pro prospect previews must use the same approved art and optional 3D model')
assert(!pro.includes("['Operations', 'Active']"),
 'Demonstration cannot imply that a Client business is actually active')
assert(purchase.includes('data-public-purchase-tier-model={tier}')&&
 purchase.includes('<FileFolderMechanizedPreview tier={tier}/>')&&
 purchase.includes('Compare all four File Folder environments'),
 'Public tier selection must provide an optional 3D inspection of the selected tier')
assert(purchase.includes("params.get('tier')")&&
 purchase.includes("tier === 'premium'")&&
 purchase.includes("tier === 'plus'")&&
 purchase.includes("fetch('/api/public/file-folder/purchase'")&&
 purchase.includes("paymentMethod: 'trx'") && !purchase.includes('Continue to Paystack'),
 '3D previews must not disturb the public TRX-only purchase workflow')
assert(plus.includes('<PlusMechanizedDistrict')&&plus.includes('FileFolderLuxuryMaterial'),
 'Live Plus world must remain physically mechanized beyond its public concept preview')
// The fallback is truthful art, not an empty model with inert controls.
assert(model.includes('data-file-folder-preview-fallback')&&model.includes("'/weave/file-folder-preview/'+tier+'.webp'")&&
 model.includes('onWorldReady={()=>setReadyView(view)}')&&model.includes('readyView===view&&'),
 'Only display orbit/workshop controls once a real frame rendered; preserve tier artwork on unavailable devices')
const material=read('app/weave-industrial-materials.css')
const campus=read('components/weave/department-buildings.module.css')
const workshop=read('components/weave/department-building-interior.module.css')
const room=read('components/system-switch/file-folder-workshop-room.tsx')
const surfaces=read('components/system-switch/file-folder-enterprise-surfaces.tsx')
let textureBytes=0
for(const finish of ['porcelain','machined-aluminum','limestone','champagne-brass']){
 const asset='public/weave/materials/'+finish+'.webp'
 const bytes=fs.readFileSync(asset)
 assert.equal(bytes.subarray(0,4).toString(),'RIFF')
 assert.equal(bytes.subarray(8,12).toString(),'WEBP')
 textureBytes+=bytes.length
 assert(material.includes('/weave/materials/'+finish+'.webp'))
}
assert(textureBytes<150000,'Bound combined compressed material maps for phones')
assert(campus.includes('/weave/materials/limestone.webp')&&campus.includes('/weave/materials/porcelain.webp')&&
 workshop.includes('/weave/materials/machined-aluminum.webp'),
 'The real department entrances and workshop threshold must use the company material library')
assert(material.includes(':has([data-file-folder-preview-fallback])')&&
 material.includes('[data-file-folder-model-controls]')&&material.includes('forced-colors:active'))
assert(room.includes('detailed surface="floor"')&&room.includes('detailed surface="metal"')&&
 surfaces.includes('preparedWorkshopMaps')&&surfaces.includes('THREE.SRGBColorSpace')&&
 surfaces.includes('if(detailed)return <WorkshopDetailMaterial'),
 'Close-range room materials use bounded shared maps and retain legacy tier material elsewhere')
// The preview explains capabilities and current construction incentives, not
// the removed private territory or an unsubstantiated per-price speed claim.
const load=require('./helpers/load-ts-module.cjs')
const {WORLD_RULES}=load('lib/world/constants.ts')
const {FILE_FOLDER_PRICING}=load('lib/file-folder-pricing.ts')
const threshold=WORLD_RULES.FILE_FOLDER_PUBLIC_DOOR_THRESHOLD_FLAME_COIN
const initialMultiplier=amount=>Math.min(WORLD_RULES.CLIENT_BUILD_SPEED_MAX,Math.max(WORLD_RULES.CLIENT_BUILD_SPEED_MIN,amount/threshold))
assert.equal(initialMultiplier(FILE_FOLDER_PRICING.standardMinimumFlameCoin),WORLD_RULES.CLIENT_BUILD_SPEED_MIN)
assert.equal(initialMultiplier(FILE_FOLDER_PRICING.standardMaximumFlameCoin),WORLD_RULES.CLIENT_BUILD_SPEED_MIN)
assert(initialMultiplier(FILE_FOLDER_PRICING.premiumFlameCoin)>initialMultiplier(FILE_FOLDER_PRICING.standardMaximumFlameCoin))
assert(page.includes('Every purchase amount in the current Standard range starts at the same minimum construction speed')&&
 page.includes('Additional verified participation may increase build speed'))
assert(purchase.includes('TRX · starting build funding')&&
 purchase.includes('Every price in the Standard range starts at the same minimum construction speed')&&
 !purchase.includes('TRX · building power'))

assert(page.includes('categorized private owner directory with a shared published build catalog')&&
 page.includes('private Sound Room with DJ')&&page.includes('Premium begins with faster construction than Standard'))
assert(page.includes('Illustrative fabrication concept, not current private navigation')&&
 !page.includes('dedicated fabrication territory')&&!page.includes('Choose your starting building power within this range'))
assert(read('components/system-switch/client-file-folder-operating-environment.tsx').includes('if(!panelOpen)return <ClientMachineConsole'))
assert(read('app/api/client/system-switch/route.ts').includes("premium_dj_enabled:fileFolderTier==='premium'||fileFolderTier==='plus'"))
assert(read('lib/client-file-folder-world.ts').includes('WHERE b.published=true')&&
 read('lib/client-file-folder-world.ts').includes('FROM weave_file_folder_items'))
console.log('Four-tier public mechanized File Folder preview, material maps and purchase safeguards: OK')
