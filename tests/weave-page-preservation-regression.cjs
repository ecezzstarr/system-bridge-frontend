const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
// These 193 page routes existed on main before the visual rollout.
// Changing visuals is NEVER permission to silently remove or redirect a page.
// Intentional future route removal requires an explicit edit and a separate review.
const preservedPages=[
  "app/(app)/admin/access-recovery/page.tsx",
  "app/(app)/admin/ad-workshop/page.tsx",
  "app/(app)/admin/agent-channels/page.tsx",
  "app/(app)/admin/agility/page.tsx",
  "app/(app)/admin/bridge-ai/page.tsx",
  "app/(app)/admin/bridge-templates/page.tsx",
  "app/(app)/admin/bridger-numbers/page.tsx",
  "app/(app)/admin/cakes/page.tsx",
  "app/(app)/admin/campaign-flame/page.tsx",
  "app/(app)/admin/carrier-food-payments/page.tsx",
  "app/(app)/admin/client-build-catalog/page.tsx",
  "app/(app)/admin/client-deposits/page.tsx",
  "app/(app)/admin/client-messages/page.tsx",
  "app/(app)/admin/client-vault/page.tsx",
  "app/(app)/admin/company-guidance/page.tsx",
  "app/(app)/admin/control-center/page.tsx",
  "app/(app)/admin/customer-door-settlements/page.tsx",
  "app/(app)/admin/dashboard/page.tsx",
  "app/(app)/admin/departmental-registration/page.tsx",
  "app/(app)/admin/deployment-records/page.tsx",
  "app/(app)/admin/dev-workshop/page.tsx",
  "app/(app)/admin/development-agents/page.tsx",
  "app/(app)/admin/distribution-studio/page.tsx",
  "app/(app)/admin/dj-workshop/page.tsx",
  "app/(app)/admin/electrolyte/page.tsx",
  "app/(app)/admin/email-outreach/page.tsx",
  "app/(app)/admin/ember/page.tsx",
  "app/(app)/admin/enterprise-dream/page.tsx",
  "app/(app)/admin/enterprise-systems/page.tsx",
  "app/(app)/admin/environment-organizer/page.tsx",
  "app/(app)/admin/file-folder-sales-manager/page.tsx",
  "app/(app)/admin/flame-event/page.tsx",
  "app/(app)/admin/food-bridge/page.tsx",
  "app/(app)/admin/food-escrow/page.tsx",
  "app/(app)/admin/food-preparation-manager/page.tsx",
  "app/(app)/admin/functions/page.tsx",
  "app/(app)/admin/guidance-staff/page.tsx",
  "app/(app)/admin/hub/page.tsx",
  "app/(app)/admin/infrastructure/page.tsx",
  "app/(app)/admin/legion-releases/page.tsx",
  "app/(app)/admin/loop-workshop/page.tsx",
  "app/(app)/admin/orders/page.tsx",
  "app/(app)/admin/origin-systems/page.tsx",
  "app/(app)/admin/outreach/page.tsx",
  "app/(app)/admin/page.tsx",
  "app/(app)/admin/payments/page.tsx",
  "app/(app)/admin/prospect-engine/page.tsx",
  "app/(app)/admin/subscriptions/page.tsx",
  "app/(app)/admin/system-store/page.tsx",
  "app/(app)/admin/video-ad-workshop/page.tsx",
  "app/(app)/admin/visual-systems/page.tsx",
  "app/(app)/admin/weave-flame-coin-sales/page.tsx",
  "app/(app)/admin/weave-trx-sales/page.tsx",
  "app/(app)/admin/workshop/page.tsx",
  "app/(app)/agent-chat/[clientId]/[position]/page.tsx",
  "app/(app)/agent/bridge-radiance/page.tsx",
  "app/(app)/agent/bridgers/page.tsx",
  "app/(app)/agent/cakes/page.tsx",
  "app/(app)/agent/channels/page.tsx",
  "app/(app)/agent/commissions/page.tsx",
  "app/(app)/agent/creative/page.tsx",
  "app/(app)/agent/dashboard/page.tsx",
  "app/(app)/agent/distribution/page.tsx",
  "app/(app)/agent/food-order/page.tsx",
  "app/(app)/agent/functions/page.tsx",
  "app/(app)/agent/outlet-training/page.tsx",
  "app/(app)/agent/presence/page.tsx",
  "app/(app)/agent/stability-supply/page.tsx",
  "app/(app)/agent/store/page.tsx",
  "app/(app)/agent/work/page.tsx",
  "app/(app)/agility/page.tsx",
  "app/(app)/arena/page.tsx",
  "app/(app)/authority/page.tsx",
  "app/(app)/authority/workshops/page.tsx",
  "app/(app)/bridger/bridge-ai/page.tsx",
  "app/(app)/bridger/bridge-radiance/page.tsx",
  "app/(app)/bridger/clients/page.tsx",
  "app/(app)/bridger/crossing-notebook/page.tsx",
  "app/(app)/bridger/dashboard/page.tsx",
  "app/(app)/bridger/email-outreach/page.tsx",
  "app/(app)/bridger/functions/page.tsx",
  "app/(app)/bridger/numbers/page.tsx",
  "app/(app)/bridger/presence/page.tsx",
  "app/(app)/bridger/subscription/page.tsx",
  "app/(app)/casino/page.tsx",
  "app/(app)/client-interactions/page.tsx",
  "app/(app)/client/enterprise/legions/page.tsx",
  "app/(app)/clients/page.tsx",
  "app/(app)/communications/page.tsx",
  "app/(app)/company-chat/[position]/page.tsx",
  "app/(app)/company-chat/page.tsx",
  "app/(app)/company/loops/page.tsx",
  "app/(app)/dashboard/page.tsx",
  "app/(app)/distribution-studio/page.tsx",
  "app/(app)/district/[district]/page.tsx",
  "app/(app)/echo/page.tsx",
  "app/(app)/electrolyte/page.tsx",
  "app/(app)/ember/page.tsx",
  "app/(app)/enterprise/legions-notebook/page.tsx",
  "app/(app)/event/page.tsx",
  "app/(app)/fund-wall/page.tsx",
  "app/(app)/ledger/page.tsx",
  "app/(app)/lounge/page.tsx",
  "app/(app)/manager/dashboard/page.tsx",
  "app/(app)/marketplace/page.tsx",
  "app/(app)/places/page.tsx",
  "app/(app)/presence/page.tsx",
  "app/(app)/private-ground/page.tsx",
  "app/(app)/profiles/page.tsx",
  "app/(app)/receipts/page.tsx",
  "app/(app)/referrals/page.tsx",
  "app/(app)/roles/page.tsx",
  "app/(app)/search/page.tsx",
  "app/(app)/settings/page.tsx",
  "app/(app)/system-switch/flame-event/page.tsx",
  "app/(app)/video-ad-studio/page.tsx",
  "app/(app)/video-feed/page.tsx",
  "app/(app)/wallet/deposit-withdraw/page.tsx",
  "app/(app)/wallet/page.tsx",
  "app/(app)/weave/carrier/food/page.tsx",
  "app/(app)/weave/carrier/page.tsx",
  "app/(app)/weave/file-folder/[fileNumber]/page.tsx",
  "app/(app)/weave/lifestyles/ace/page.tsx",
  "app/(app)/weave/lifestyles/agentic-bridger/page.tsx",
  "app/(app)/weave/lifestyles/food-preparation/page.tsx",
  "app/(app)/weave/lifestyles/food/page.tsx",
  "app/(app)/weave/lifestyles/legion/page.tsx",
  "app/(app)/weave/lifestyles/mandate/forensic-food/page.tsx",
  "app/(app)/weave/lifestyles/mandate/inbox/page.tsx",
  "app/(app)/weave/lifestyles/mandate/page.tsx",
  "app/(app)/weave/lifestyles/page.tsx",
  "app/(app)/weave/market/prospects/page.tsx",
  "app/(app)/weave/page.tsx",
  "app/(app)/weave/standing/page.tsx",
  "app/(auth)/client-register/page.tsx",
  "app/(auth)/forgot-password/page.tsx",
  "app/(auth)/login/page.tsx",
  "app/(auth)/manager/login/page.tsx",
  "app/(auth)/manager/register/page.tsx",
  "app/(auth)/register/page.tsx",
  "app/(auth)/reset-password/page.tsx",
  "app/admin/file-number-engine/page.tsx",
  "app/bridge/[code]/page.tsx",
  "app/carrier/ace/[matchId]/page.tsx",
  "app/carrier/food/[code]/bridger/page.tsx",
  "app/carrier/food/[code]/page.tsx",
  "app/client-login/page.tsx",
  "app/client/admin-chat/page.tsx",
  "app/client/arena/page.tsx",
  "app/client/casino/page.tsx",
  "app/client/chat/[position]/page.tsx",
  "app/client/dashboard/page.tsx",
  "app/client/deposit/page.tsx",
  "app/client/district/[district]/page.tsx",
  "app/client/event/page.tsx",
  "app/client/functions/page.tsx",
  "app/client/login/page.tsx",
  "app/client/loops/page.tsx",
  "app/client/page.tsx",
  "app/client/presence/page.tsx",
  "app/client/register/page.tsx",
  "app/client/settings/page.tsx",
  "app/client/system-store/page.tsx",
  "app/client/system-switch/flame-event/page.tsx",
  "app/client/system-switch/page.tsx",
  "app/client/withdraw/page.tsx",
  "app/download/page.tsx",
  "app/enterprise/[slug]/page.tsx",
  "app/enterprise/page.tsx",
  "app/file-folder-preview/page.tsx",
  "app/file-folder/page.tsx",
  "app/flame-event/page.tsx",
  "app/food-store/page.tsx",
  "app/lifestyle/page.tsx",
  "app/market/[slug]/page.tsx",
  "app/market/page.tsx",
  "app/page.tsx",
  "app/privacy/page.tsx",
  "app/river/connect/page.tsx",
  "app/store/[slug]/page.tsx",
  "app/stream/[slug]/page.tsx",
  "app/stream/page.tsx",
  "app/support/page.tsx",
  "app/system-store/[slug]/page.tsx",
  "app/system-store/page.tsx",
  "app/system-switch/bridge-radiance/flame-coin/page.tsx",
  "app/system-switch/bridge-radiance/trx/page.tsx",
  "app/system-switch/customer-doors/[slug]/page.tsx",
  "app/system-switch/customer-doors/page.tsx",
  "app/system-switch/page.tsx",
  "app/terms/page.tsx",
  "app/video-service/[code]/page.tsx",
  "app/weave-register/page.tsx"
]
for(const page of preservedPages){
  assert.ok(fs.existsSync(path.join(root,page)),'Visual changes must retain existing page: '+page)
}
const app=fs.readFileSync(path.join(root,'app/(app)/layout.tsx'),'utf8')
const client=fs.readFileSync(path.join(root,'app/client/layout.tsx'),'utf8')
const visual=fs.readFileSync(path.join(root,'components/world/weave-existing-page-image.tsx'),'utf8')
const work=fs.readFileSync(path.join(root,'app/(app)/agent/work/page.tsx'),'utf8')
assert.ok(app.includes('<EnvironmentPageGuard><DepartmentBuildingInterior>{children}</DepartmentBuildingInterior></EnvironmentPageGuard>'),'App route guard and children are intact')
assert.ok(client.includes('<EnvironmentPageGuard><DepartmentBuildingInterior>{children}</DepartmentBuildingInterior></EnvironmentPageGuard>'),'Client route guard and children are intact')
assert.ok(visual.includes('if(!visual)return null'),'Visuals do not replace unmapped working pages')
assert.ok(visual.includes('usePathname()'),'Correct route chooses its own visual, not a global fake page')
assert.ok(work.includes('href={item.href}'),'Existing Agent Work cards still open their original destinations')
for(const route of ['app/lifestyle/page.tsx','app/flame-event/page.tsx','app/carrier/food/[code]/page.tsx','app/market/[slug]/page.tsx','app/system-switch/page.tsx','app/client/system-switch/page.tsx']){
  assert.ok(fs.existsSync(path.join(root,route)),'Public/Client crossing route retained: '+route)
}
const images=[
 '/weave/bridge-of-radiance-portrait.svg',
 '/weave/flame-event/burning-river-world.svg',
 '/weave/file-folder/assets/blueprint-foundry.svg',
 '/weave/file-folder/assets/system-formation.svg',
 '/weave/file-folder/assets/customer-door.svg',
 '/weave/file-folder/assets/enterprise-expansion.svg',
 '/weave/file-folder/assets/operations-module.svg',
 '/weave/file-folder/assets/payments-module.svg',
 '/weave/file-folder/assets/formation-yard.svg',
 '/weave/file-folder/assets/ai-automation.svg',
 '/weave/file-folder/assets/network-module.svg',
 '/weave-food/agility.jpeg',
 '/weave-food/electrolyte.jpeg',
 '/weave-food/ember.jpg',
 '/weave-food/weave-family-products.avif',
 '/weave-food/daisy-pastries-original.png',
]
for(const url of images){assert.ok(fs.existsSync(path.join(root,'public',url)),'Existing image retained: '+url)}
// A direct URL must obey the same department boundary as Company Grounds doors.
const ts=require('typescript')
const accessSource=fs.readFileSync(path.join(root,'lib/company-guidance-access.ts'),'utf8')
const accessModule={exports:{}}
const accessJs=ts.transpileModule(accessSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
new Function('exports',accessJs)(accessModule.exports)
const enter=accessModule.exports.canEnterDepartmentPath
for(const [route,role] of [
  ['/bridger/my-prospects','bridger'], ['/agent/work','agent'],
  ['/admin/native-foundry','admin'], ['/weave/lifestyles','agent'],
  ['/wallet','client'],
]) assert.equal(enter(route,role),true,route+' remains authorized')
for(const [route,role] of [
  ['/admin/dashboard','bridger'], ['/agent/distribution','admin'],
  ['/bridger/bridge-ai','agent'], ['/admin/orders','client'],
  ['/agent/work?tab=stock','bridger'],
]) assert.equal(enter(route,role),false,route+' rejects crossing from '+role)
const groundsSource=fs.readFileSync(path.join(root,'app/company-grounds/page.tsx'),'utf8')
const groundsCss=fs.readFileSync(path.join(root,'app/company-grounds/grounds.module.css'),'utf8')
for(const name of ['Hope','Stability','Administrations · A Time','Dream Lovely'])
  assert.ok(groundsSource.includes("name:'"+name+"'"),name+' still has its building')
assert.doesNotMatch(groundsSource,/name:'(Forensics|Mandate|Attorney)'/,'Oversight remains inside Administrations')
assert.ok(groundsSource.includes('OFFICIAL_GROUNDS_IMAGE') && groundsSource.includes('weave-company-file-folder.webp'), 'User-approved image, not the prior poster')
assert.ok(groundsSource.includes('FALLBACK_GROUNDS_IMAGE'), 'Existing official picture remains a network fallback')
assert.ok(groundsCss.includes('width:min(100%,133.333svh)'), 'Artwork fits the stable viewport without browser toolbars resizing it')
assert.ok(groundsCss.includes('aspect-ratio:4/3'), 'Artwork preserves its original proportions')
assert.match(groundsCss, /touch-action:pan-x/, 'Portrait uses native horizontal movement before explicit exploration')
assert.match(groundsSource, /<NextLink \{\.\.\.props\} prefetch=\{false\}/, 'Entry hotspots do not prefetch destination code')
assert.match(groundsSource, /ARTWORK_DEADLINE_MS = [1-9]\d*/, 'Slow artwork has a finite deadline')
assert.match(groundsSource, /artworkFailed\?'Artwork unavailable/, 'Both image failures keep the directory reachable')
assert.match(groundsSource, /<a href="\/login">Sign in<\/a>/, 'Sign-in does not depend on image readiness')
assert.match(groundsSource, /event\.pointerType==='mouse'\|\|exploring\)event\.currentTarget\.setPointerCapture/, 'Native touch is not captured before exploration')
assert.match(fs.readFileSync(path.join(root,'components/world/company-depth-camera.tsx'),'utf8'), /pathname==='\/'\|\|pathname==='\/company-grounds'/, 'Company Grounds runs only its own camera')
assert.ok(groundsCss.includes('transform:perspective(1600px)'), 'Cinematic camera works over same image')
assert.ok(groundsSource.includes('doors.map(door=>renderDoor(door,true))'), 'Buildings retain working entrances')
assert.ok(groundsSource.includes('publicActions.map(action=>'), 'Image buttons link to registration and preview pages')
assert.ok(groundsSource.includes('onTouchMove={movePinch}') && groundsSource.includes('onPointerMove={moveLook}'), 'Mobile pinch and pointer exploration supported')
assert.ok(groundsSource.includes('if(user&&user.role!==door.role)'), 'Private role permissions unchanged')
assert.ok(groundsSource.includes('href="/register">Join Weave</Link>') && groundsSource.includes('href="/file-folder-preview">Explore File Folders</Link>'), 'Accessible directory preserved')
assert.ok(!groundsSource.includes('styles.mobileIntroduction') && !groundsSource.includes('styles.groundEntrances'), 'No second homepage or extra captions')
const layoutBoundary=fs.readFileSync(path.join(root,'app/(app)/layout.tsx'),'utf8')
assert.match(layoutBoundary,/canEnterDepartmentPath\(pathname, user\?\.role\)/)
assert.match(layoutBoundary,/router\.replace\(ownDashboard\)/)

console.log('PASS: All '+preservedPages.length+' existing Weave page routes and selected crossing, operating links, media remain available')