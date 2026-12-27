const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')

const root=fs.readFileSync(path.join(__dirname,'../app/page.tsx'),'utf8')
const grounds=fs.readFileSync(path.join(__dirname,'../app/company-grounds/page.tsx'),'utf8')
assert.match(root,/return <ProfessionalHomepage\s*\/>/,'The professional company homepage is the single public entrance')
assert.doesNotMatch(root,/CompanyOpenWorldLaunch|WEAVE_NATIVE_GROUNDS|company-grounds\/3d/,'Public home never starts or links to the 3D company grounds')
assert.doesNotMatch(root,/weave-public-home|weave-home-hero|data-home-plus-file-folder/,'The old long-form homepage must not appear underneath Company Grounds')
assert.match(grounds,/data-weave-company-home="company-grounds"/,'The former approved Company Grounds artwork remains at its explicit legacy route')
assert.ok(grounds.includes('Company services and Reach requests') && grounds.includes('href="/register"'), 'Public services and registration survive the visual replacement')
const source=fs.readFileSync(path.join(__dirname,'../app/company-overview/page.tsx'),'utf8')
const required=[
  'The Company of Time',
  'Interaction in Motion presents',
  'The Weave of Presence',
  'System Switch — Bridge of Radiance',
  'Stability',
  'Hope',
  'A Time',
  'Dream',
  'Weave of Presence Ltd is a company of people.',
  'Company Loop 1 · Flame Event',
  'Burning River',
  'Company Loop 2 · Country Event',
  'Country Formation',
  'Company Loop 3 · Individual Event',
  'Self Upliftment',
  'data-home-plus-file-folder="official-picture"',
  'plus-file-folder-white-official.webp',
  'What WEAVE Builds',
  'From the work you know to the business you envision.',
  'Client Access Point',
  'Already a WEAVE Client?',
  'href="/client/login"',
  'href="/client/register"',
  'Find your place in the company.',
  "registration: '/register?role=agent'",
  "registration: '/register?role=bridger'",
  "enter: '/login?portal=admin'",
  'data-home-farm-to-family',
  'Flame has a place inside participation',
  'Flame is Weave’s trained operational intelligence, provided by Administrations.',
  'data-weave-participation-guide',
  'data-weave-public-entry-world="true"',
]
for(const phrase of required)assert.ok(source.includes(phrase),'Homepage missing: '+phrase)
assert.ok(source.includes('data-home-company-worldwide="true"'),'Homepage must explain WEAVE across borders')
assert.ok(source.includes('Across borders'),'Homepage must present WEAVE as globally oriented')

// The Country Formation heading belongs exclusively to Loop 2. Keep its
// identity separate from Loop 3 and preserve country-neutral homepage copy.
const loopTwoStart=source.indexOf('weave-home-loop-country')
const loopThreeStart=source.indexOf('weave-home-loop-time')
assert.ok(loopTwoStart>=0 && loopThreeStart>loopTwoStart,'Keep distinct Loop 2 and Loop 3 sections')
const loopTwoCopy=source.slice(loopTwoStart,loopThreeStart)
assert.match(loopTwoCopy,/Country Formation/,'Loop 2 keeps its official country event identity')
const outsideLoopTwo=source.slice(0,loopTwoStart)+source.slice(loopThreeStart)
assert.doesNotMatch(outsideLoopTwo,/\bNigeria(?:n)?\b/i,
  'Homepage must not use Nigeria/Nigerian outside Company Loop 2')
for(const component of [
  'components/reach-delivery/public-request-form.tsx',
  'components/reach-delivery/request-tracker.tsx',
  'components/weave-logo.tsx',
]){
  const text=fs.readFileSync(path.join(__dirname,'..',component),'utf8')
  assert.doesNotMatch(text,/\bNigeria(?:n)?\b/i,
    'Visible homepage component must remain country-neutral: '+component)
}

const order=[
  'data-company-of-time="introduction"',
  'data-home-plus-file-folder="official-picture"',
  'data-home-what-weave-builds',
  'data-home-client-access',
  'data-home-staff-entry',
]
let last=-1
for(const marker of order){
 const next=source.indexOf(marker)
 assert.ok(next>last,'Homepage section order incorrect: '+marker)
 last=next
}
assert.ok(!source.includes('<ProFileFolderPreview'),'Homepage presents Plus poster, not Pro product preview')
assert.ok(!source.includes('visitor avatar'),'Homepage should not advertise a humanoid visitor avatar')
const crypto=require('node:crypto')
const poster=fs.readFileSync(path.join(__dirname,'../public/weave/plus-file-folder-white-official.webp'))
assert.equal(crypto.createHash('sha256').update(poster).digest('hex'),
 'f35abcf28c07a47b751a76397b1863873db4d189533bcae9a48716c813a8fea5',
 'Homepage must include the verified optimized version of 389215.png, not a substitute')

// The Company of Time is typography within one Plus-inspired river landscape,
// not a sequence of opaque bordered cards. Existing product artwork is untouched.
const theme=fs.readFileSync(path.join(__dirname,'../app/weave-home-burning-river.css'),'utf8')
const layout=fs.readFileSync(path.join(__dirname,'../app/layout.tsx'),'utf8')
for(const marker of [
  'weave-public-home',
  'weave-home-hero',
  'weave-home-departments',
  'weave-home-plus-world',
  'weave-home-plus-image',
  'weave-home-work-section',
  'weave-home-staff-position',
  'weave-home-participation',
])assert.ok(source.includes(marker),'Homepage world composition missing: '+marker)
assert.ok(!source.includes('bg-[#061427]/75'),'Homepage must not restore dark-blue enclosing cards')
assert.ok(!source.includes('rounded-[1.4rem]'),'Homepage must not nest section cards')
assert.ok(theme.includes('[data-public-weave-world] .weave-home-plus-image'),
  'Approved Plus artwork must remain fully visible')
assert.ok(theme.includes('background: transparent')&&theme.includes('border-radius: 0'),
  'Homepage lettering and entrances should sit on the living world rather than opaque cards')
assert.ok(theme.includes("url('/weave/home-burning-river-theme.svg')"),
  'Keep approved river-blue and light-fire identity in the background')
assert.ok(theme.includes('@media (max-width: 680px)'),'Homepage must have narrow-phone layout')
assert.ok(theme.includes('prefers-reduced-motion'),'Homepage must respect reduced motion')
assert.ok(theme.includes('one-nigerian'),'Homepage must preserve the following company loop')
assert.ok(layout.includes("import './weave-home-burning-river.css'"),
  'Page-specific landscape CSS must load after the shared theme')

// Scroll surfaces belong to Plus porcelain rather than old navy/black panels.
// The correction is homepage-scoped; Flame Event keeps its own atmosphere.
const finish=fs.readFileSync(path.join(__dirname,'../app/weave-expression.css'),'utf8')
assert.ok(finish.includes('Homepage scroll continuity.'),'Keep the dedicated light scroll treatment')
assert.ok(finish.includes(':has([data-public-weave-world]) body'),'Avoid navy overscroll behind home')
assert.ok(finish.includes('[data-public-weave-world] .weave-home-nav'),'Navigation needs a light surface')
assert.ok(finish.includes('[data-public-weave-world] .weave-home-footer'),'Footer needs a light surface')
assert.ok(finish.includes('.weave-home-reach,.weave-home-reach-tracking'),
  'The public Reach flow must keep matching light form controls')
assert.ok(finish.includes('background: #fff;'),'Reach input fields need a white reading surface')
assert.ok(!finish.includes('[data-flame-event-location] .weave-home-nav'),
  'Never apply the homepage styling to the separate Flame Event')
assert.ok(layout.includes("import './weave-expression.css'"),
  'Premium home finishing rules must load after the original homepage skin')

console.log('The Company of Time homepage source checks passed')

assert.equal(require('node:crypto').createHash('sha256').update(
  fs.readFileSync(path.join(__dirname,'../public/images/weave-open-world-home.jpg'))
).digest('hex'),'57b1367249d10e2e9709961cba85073d353943a3a0436c1a614be015cf2fddc1')
assert.match(grounds,/<dialog ref=\{entrances\}[\s\S]*?<nav id="grounds-entrances"[\s\S]*?<\/nav>[\s\S]*?<\/dialog>/)
assert.match(grounds,/href="\/reach-delivery"/)


/* The uploaded artwork is the single official interactive homepage. */
const groundsCss=fs.readFileSync(path.join(__dirname,'../app/company-grounds/grounds.module.css'),'utf8')
assert.ok(grounds.includes('OFFICIAL_GROUNDS_IMAGE') && grounds.includes('weave-company-file-folder.webp'), 'Approved company File Folder artwork must be used')
assert.ok(grounds.includes('FALLBACK_GROUNDS_IMAGE'), 'Retain a working image fallback')
assert.ok(grounds.includes('doors.map(door=>renderDoor(door,true))'), 'Department buildings remain interactive')
assert.ok(grounds.includes('publicActions.map(action=>'), 'Embedded public buttons must function')
assert.ok(grounds.includes('onPointerMove={moveLook}') && grounds.includes('onTouchMove={movePinch}'), 'Camera interaction responds to drag and pinch')
assert.ok(grounds.includes('onKeyDown={useKeyboard}'), 'Keyboard controls remain available')
assert.ok(grounds.includes('router.push(href)'), 'Building entrances reach real Weave routes')
assert.ok(grounds.includes('if(user&&user.role!==door.role)'), 'Department restrictions remain')
for(const href of ['/register','/file-folder-preview','/system-switch/world']) assert.ok(grounds.includes(href), href+' accessible')
assert.ok(groundsCss.includes('transform:perspective(1600px)'), 'Image camera has perspective')
assert.ok(groundsCss.includes('prefers-reduced-motion:reduce'), 'Accessible reduced-motion fallback exists')
assert.ok(groundsCss.includes('width:min(100%,133.333svh)'), 'Full image fits the viewport')
for(const name of ['mobileHeader','mobileIntroduction','mobileExplore','groundEntrances','desktopFooter']) assert.ok(!grounds.includes('styles.'+name), 'No duplicate introduction: '+name)

assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../public/images/weave-official-hybrid-home.jpg'))).digest('hex'), 'bbe2056bba2e56dc35479160d9aad03ad2527504a5dbafaf9c34f324167d082b', 'Approved homepage must stay byte-for-byte identical to the user upload')

/* WEAVE 3D campus functional contract — original image stays unchanged. */
const liveGrounds3d=fs.readFileSync(path.join(__dirname,'../app/company-grounds/3d/page.tsx'),'utf8')
const modelPath=path.join(__dirname,'../public/models/weave-company-grounds.glb')
const modelBytes=fs.readFileSync(modelPath)
assert.equal(modelBytes.subarray(0,4).toString('ascii'),'glTF','Company Grounds must be actual glTF/GLB geometry, not an image')
assert.equal(modelBytes.readUInt32LE(4),2,'Three.js requires glTF 2.0 format')
assert.ok(modelBytes.length>100000&&modelBytes.length<8*1024*1024,'3D geometry is present and bounded for mobile devices')
const glbJsonLength=modelBytes.readUInt32LE(12)
assert.equal(modelBytes.subarray(16,20).toString('ascii'),'JSON','3D model must include a valid glTF JSON scene chunk')
const glbScene=JSON.parse(modelBytes.subarray(20,20+glbJsonLength).toString('utf8').trim())
const glbNames=(glbScene.nodes||[]).map(node=>node.name||'')
for(const prefix of ['HOPE_','STABILITY_','ADMIN_','DREAM_','MANAGEMENT_','SUNSHINE_','BURNING_RIVER_','ESTATE_','MARKET_'])
  assert.ok(glbNames.some(name=>name.startsWith(prefix)),'The GLB must contain a selectable real mesh for '+prefix)
assert.ok(glbNames.some(name=>name.startsWith('RIG_SUNSHINE_MECHANIZED_WHEEL')),'The Sunshine kinetic assembly is present')
assert.ok((glbScene.animations||[]).length>0,'3D animated machinery must be exported into GLB, not only the Blender editor')
assert.ok(grounds.includes('href="/company-grounds/3d"'),'Official Company Grounds sign opens real 3D environment')
assert.ok(grounds.includes("const OFFICIAL_GROUNDS_IMAGE = '/images/weave-company-file-folder.webp'"),'Main homepage uses approved company File Folder artwork')
const resourceManifest=fs.readFileSync(path.join(__dirname,'../lib/environment-downloads.ts'),'utf8')
for(const assetPath of ['/models/weave-company-grounds.glb','/weave/flame-event/country-formation-crossing-official.webp']){
  const bytes=fs.readFileSync(path.join(__dirname,'../public',assetPath))
  const revision=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
  assert.ok(resourceManifest.includes(assetPath)&&resourceManifest.includes(revision)&&resourceManifest.includes('bytes: '+bytes.length),'Resource catalog must match shipped bytes for '+assetPath)
}
assert.ok(liveGrounds3d.includes('useGLTF(resourceUrl(resources.grounds))'),'3D view loads the versioned downloadable scene geometry')
assert.ok(liveGrounds3d.includes('onClick={click}')&&liveGrounds3d.includes('identifyPlace(e.object.name)'),'Interactive buildings resolve to named 3D mesh objects')
assert.ok(liveGrounds3d.includes('OrbitControls')&&liveGrounds3d.includes('maxDistance'),'Orbit and zoom controls remain available')
assert.ok(liveGrounds3d.includes('if(role&&user&&role!==user.role)'),'Unauthorized role crossing is denied from 3D model')
assert.ok(liveGrounds3d.includes('router.push(resolvePath(place))'),'3D entrances navigate to real Weave routes')
assert.ok(liveGrounds3d.includes('href="/file-folder-preview"')&&liveGrounds3d.includes('href="/register"'),'Public registration and preview entrance remain reachable')
console.log('WEAVE 3D campus functional contract passed')

assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../public/images/weave-company-file-folder.webp'))).digest('hex'),'f0a07c75d686f65afa24cf9b79862fb17f2a29c049fc448274be1aaf04028de1','New uploaded homepage bytes must remain unchanged')
assert.ok(groundsCss.includes('aspect-ratio:4/3') && grounds.includes('height={1152}'),'New artwork is not stretched')
