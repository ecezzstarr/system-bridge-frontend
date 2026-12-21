const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const exists=p=>fs.existsSync(path.join(__dirname,'..',p))

const world=read('app/system-switch/world/page.tsx')
const oldWorld=read('app/flame-event/world/page.tsx')
const oldPlaza=read('app/system-switch/customer-doors/page.tsx')
const oldHosted=read('app/system-switch/customer-doors/[slug]/page.tsx')
const staffGate=read('app/system-switch/page.tsx')
const eventGate=read('components/events/burning-river-official-gateway.tsx')
const land=read('components/world/weave-open-world-landscape.tsx')
const visual=read('components/events/burning-river-live-world.tsx')
const atlas=read('components/events/weave-world-atlas.tsx')
const scene=read('components/events/weave-world-scene.tsx')
const food=read('components/events/burning-river-food-store-3d.tsx')
const market=read('app/market/page.tsx')
const directMarket=read('app/market/[slug]/page.tsx')
const owner=read('components/system-switch/client-customer-door-panel.tsx')
const api=read('app/api/system-switch/open-world/route.ts')
const source=read('app/api/events/flame/open-world/route.ts')
const publicDomains=read('lib/weave-open-world-domains.ts')

assert.ok(world.includes('data-weave-open-world="system-switch"'),'Weave Open World belongs to System Switch')
assert.ok(world.includes('data-system-switch-container="file-folder-world"'),'System Switch contains Client File Folder worlds')
assert.ok(world.includes('data-company-loop-event={event}')&&world.includes('useActiveFlameEvent()'),'The scheduled company event is not the permanent world name')
assert.ok(atlas.includes('>Weave Open World</h1>'),'Correct public world name is shown')
assert.ok(visual.includes('Company Loop 1 · Burning River')&&visual.includes("feed.event?.status==='active'"),'Burning River is a dated event within the world, not the world')
assert.ok(visual.includes('data-weave-open-world="system-switch-file-folder-world"'),'Shared real-world rendering belongs to System Switch')
assert.ok(land.includes('name="physical-ground-forest-and-paths"'),'3D geography is real geometry')
assert.ok(land.includes('CanvasTexture')&&land.includes('LandMaterial')&&land.includes('WorldFootpath'),'The shared landscape has actual terrain material and verified building approaches')
assert.ok(land.includes('function WorldRidge')&&land.includes('snow-peaks')&&land.includes('ember-highlands'),'Burning River reference informs real snowy and ember terrain geometry')
assert.ok(land.includes('function RiverCrossing')&&land.includes('name="bridge-of-radiance"'),'Bridge of Radiance crossings are physical geometry in the shared world')
assert.ok(land.includes('Approved Burning River art guides the real scene')&&!land.includes('backgroundImage'),'Approved world-map art guides live geography without replacing it with wallpaper')
assert.ok(exists('public/weave/open-world/weave-open-world-official.jpg'),'Approved replacement Open World artwork is installed in the repository')
assert.ok(scene.includes('<WeaveOpenWorldLandscape domains={domains} placing={placing} onPlace={onPlace} campus={Boolean(eventGround)}/>'),'Physical landscape is mounted under Client domains')
assert.ok(!visual.includes("backgroundImage:\"url('/weave/open-world/weave-open-world-official.jpg')"),'The reference image is not rendered as an image wallpaper behind fake world geometry')
assert.ok(scene.includes('new THREE.ShaderMaterial')&&scene.includes('water.uniforms.time.value'),'Event water and fire move on actual 3D surfaces')
assert.ok(scene.includes('<DomainCastle')&&visual.includes('publicHref(selectedDomain)')&&visual.includes('tapCastle'),'Real Client-built world and commissioned Customer Door gates remain clickable')
assert.ok(visual.includes('requestedDoor')&&visual.includes('setSelected(match.domainId)'),'A direct Client link focuses the actual public building')
assert.doesNotMatch(scene,/BurningRiverFoodStore3D/,'The shared 3D land is reserved for Client File Folders')
assert.doesNotMatch(visual,/FlameEventFoodStore|burningRiverFoodHref|WEAVE Food Store/,'Open World navigation and fallback exclude food ordering')
assert.ok(visual.includes("'/api/system-switch/open-world?page='"),'World data reads from canonical System Switch endpoint')
assert.ok(api.includes('readVerifiedClientDomains')&&source.includes('getPublicBurningRiverWorld'),'Canonical API preserves source-of-truth purchases, builds and open doors')
assert.ok(publicDomains.includes('customerDoor:{open:doorOpen,href:doorOpen'),'No Customer Door link is published without verified commissioning')
assert.ok(staffGate.includes('href="/system-switch/world?via=system-switch"'),'Agent, Bridger and Administration cross the actual System Switch Gate')
assert.ok(eventGate.includes('/system-switch/world'),'Company Loop event entrance opens permanent Weave world')
assert.ok(eventGate.includes('<Link href={customerHref}')&&!eventGate.includes('onCustomerDoor'),'The official Customer Door hotspot always enters Weave Open World, never mounts a second mini-world')
const eventArrival=read('components/events/flame-event-public-mobile.tsx')
assert.ok(eventArrival.includes('<BurningRiverOfficialGateway carrierCode={carrierCode}/>')&&!eventArrival.includes('<FlameEventPublicPreview'),'The Burning River event is separate from the System Switch land')
for(const page of [oldWorld,oldPlaza,oldHosted])assert.ok(page.includes("redirect('/system-switch/world"),'Retired avatar plazas and old event links redirect without leaving lost pages')
assert.ok(!oldPlaza.includes('<SystemSwitchDoorPlaza/>')&&!oldHosted.includes('<HostedFileFolderVisit'),'The removed avatar plaza is no longer mounted')
assert.ok(market.includes('/system-switch/world#domains')&&!market.includes('cross as avatars'),'Visitors browse one world with no avatar or joystick')
assert.ok(directMarket.includes("query.via!=='system-switch'"),'A public Customer Door does not send a visitor back into the world repeatedly')
assert.ok(owner.includes('Preview my Customer Door in Weave Open World'),'Owner can preview from its real public world')
assert.ok(exists('app/system-switch/customer-doors/page.tsx')&&exists('app/system-switch/customer-doors/[slug]/page.tsx'),'Historical URLs remain redirected, not deleted or broken')
assert.ok(visual.includes("action==='request_connection'")&&visual.includes("action==='respond_connection'"),'Client-owned consented company-event collaboration is preserved')
console.log('PASS: Permanent WEAVE Open World, separate Company Loop event, physical Client land and commissioned Customer Doors')


// Production load regression: texture/font networking and a ten-second API timeout
// must not strand the entire Open World or show a permanent empty 3D canvas.
const worldFood3D=read('components/events/burning-river-food-store-3d.tsx')
assert.ok(!worldFood3D.includes('<Text '),'World storefront cannot suspend on external Drei font downloads')
assert.ok(worldFood3D.includes('<Html center position='),'Storefront signage must remain visible without external font fetching')
assert.ok(visual.includes("setStatus('unavailable')")&&visual.includes('if(mounted&&!document.hidden)'),
  'World feed timeout must leave the loading state, including watchdog-aborted requests')
assert.ok(visual.includes('Retry land connection')&&scene.includes('fallback={<div')&&scene.includes('webglcontextlost'),
  'Keep an in-world retry and WebGL failure path')
assert.ok(scene.includes('<Suspense fallback={<meshStandardMaterial')&&land.includes('<Suspense fallback={<meshStandardMaterial'),
  '3D terrain and Client castles must remain visible while the atlas loads')
assert.ok(world.includes("import {BurningRiverLiveWorld} from '@/components/events/burning-river-live-world'")&&!world.includes('ssr:false'),
  'The interactive atlas must be part of the first route render')
assert.ok(visual.includes("eventGround?'world':'map'")&&visual.includes("import('./weave-world-scene')"),
  'Current Company events open in 3D; the historical atlas remains map-first')
assert.ok(atlas.includes('/weave/open-world/weave-open-world-official.jpg')&&atlas.includes('data-weave-live-region={region}'),
  'The approved art frames live geographic markers')
assert.ok(atlas.includes('data-map-hotspot')&&atlas.includes('Bridge of Radiance · System Switch Gate')&&
  atlas.includes("onDomains({tier:'plus'})")&&atlas.includes("onDomains({tier:'pro'})"),
  'Artwork labels open real region and tier filters or the original gate')
assert.ok(atlas.includes('onError={()=>setArtFailed(true)}')&&visual.includes('WorldGraphicsBoundary')&&
  visual.includes('onReady={()=>setSceneReady(true)}')&&visual.includes("getContext('webgl2')"),
  'Unavailable artwork retains working controls and unavailable 3D returns to the map')
assert.ok(visual.includes('feed.page!==page'),'A deep link checks each page before advancing')
for(const label of ['Staff Entrance','Visitor Entrance','Customer Door','World Map','Domains','Explore','Community','Guide']){
  assert.ok(atlas.includes(label),'Atlas preserves '+label)
}
assert.ok(atlas.includes('element.showModal()')&&visual.includes("doorList?Boolean(publicHref(d))"),
  'Use one dialog and list only commissioned public entrances under Customer Doors')
for(const source of [scene,land,food]){
  assert.doesNotMatch(source,/<(?:group|mesh)\b[^<]*?\sdata-[\w-]+(?:=|\s|>)/,
    'Three.js scene nodes must use native properties rather than DOM data attributes')
}
const worldFeed=read('app/api/events/flame/open-world/route.ts')
assert.ok(worldFeed.includes('void reconciliation.catch')&&worldFeed.includes("getFlameEvent().catch"),
  'Database maintenance and event metadata cannot block already verified public Client land')
