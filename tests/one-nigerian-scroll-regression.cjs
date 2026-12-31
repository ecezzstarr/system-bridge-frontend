/* Company Loop 2 must not replace Loop 1 or obstruct live operations. */
const fs=require('node:fs')
const assert=require('node:assert/strict')
const read=path=>fs.readFileSync(path,'utf8')

const event=read('lib/company-loop-two.ts')
const registry=read('lib/company-loops.ts')
const scroll=read('components/events/company-loop-two-scroll.tsx')
const app=read('app/(app)/layout.tsx')
const client=read('app/client/layout.tsx')
const theme=read('app/weave-theme.css')
const world=read('components/world/weave-world-environment.tsx')
const atmosphere=read('components/events/flame-event-role-atmosphere.tsx')

assert.match(event,/2026-12-01T00:00:00\+01:00/)
assert.match(event,/2027-02-28T23:59:59\.999\+01:00/)
assert.match(event,/timeZone:'Africa\/Lagos'/)
assert.match(event,/COMPANY_LOOP_THREE_STARTS_AT/)
assert.match(event,/2027-03-01T00:00:00/)
assert.match(event,/hasCompanyLoopThreeStarted/)
assert.match(event,/name: 'Country Formation'/)
assert.match(event,/Company Loop 2 — Country Event: Country Formation/)
assert.match(event,/COMPANY_LOOP_THREE_TITLE = 'Self Upliftment'/)
assert.match(registry,/title = 'Country Formation'/)
assert.match(registry,/title = 'Self Upliftment'/)
assert.match(registry,/IN \('One Nigerian','One Nigeria'\)/)
assert.match(registry,/IN \('Company Loop 3','From my God will lead me to my God is'\)/)
assert.match(registry,/ELSE purpose/)
assert.match(registry,/ELSE boundaries/)

assert.equal(Date.parse('2027-03-01T00:00:00+01:00') -
  Date.parse('2027-02-28T23:59:59.999+01:00'), 1)
const authoredPassages=[
  // The original six scroll passages are frozen and remain in author order.
  "Let us have what is known as bad government. Weave will fix it and it will all be like bad was all a stepping stone for wherever I am, there's a way.",
  'Hope. Bridgers department: wordings.',
  'An so we arrived for where faith moves presence follows',
  'Stability Agent department: Where Presence moves family moves with that Stability came into being for who will feed the country if not Weave',
  'Administration: with that saying a new frontier opened before us who are Hope in being.',
  'A bridge is forming between us and those who have heard of our Burning River soil an outreach from Hope begins in time while Stability sustains',
  'Dream Lovely, Lord/Lady ownership department: Weave had promised us presence, the kind like the burning love of God for his creations, the kind that makes a man sings in love after a hard day at work. Our dreams are laid at the file folder where we can be conscious even while sleeping and dreaming lovely cause we have Weave of presence and our legions rotating around our success.',
  'Administration department: Hope let\'s form a bridge with those who has dreams and can dream lovely as we welcome them into the Weave of Presence.',
]
let lastIndex=-1
for(const passage of authoredPassages){
  const index=event.indexOf(passage)
  assert.ok(index>lastIndex,'Authored scroll must preserve wording and order: '+passage)
  lastIndex=index
}
assert.match(event,/client: \{department:'Dream Lovely, Lord\/Lady ownership department',words:ONE_NIGERIAN_SCROLL_PASSAGES\[4\]\.text\}/)
assert.match(event,/ONE_NIGERIAN_SCROLL_PASSAGES\.map\(passage => passage\.text\)\.join/)
assert.match(scroll,/data-one-nigerian-verbatim-scroll/)
assert.match(scroll,/\{ONE_NIGERIAN_SCROLL_TEXT\}/)
assert.match(registry,/WHERE NOT EXISTS \(SELECT 1 FROM company_loops WHERE loop_number = 2\)/)
assert.match(registry,/WHERE loop_number = 2/)
assert.match(registry,/WHERE NOT EXISTS .*loop_number = 3/)
assert.match(registry,/COMPANY_LOOP_THREE_STARTS_AT/)
assert.match(registry,/Reconcile only the original generated description/)
assert.match(scroll,/roleOperatingGuideForPath/)
assert.match(scroll,/transitTrainingForPath/)
assert.match(scroll,/user\.id\+':'\+role/) // Daily marker is bound to role and user.
assert.match(scroll,/aria-expanded=\{open\}/)
assert.match(scroll,/What am I doing here\?/)
assert.match(scroll,/localStorage\.setItem/)
assert.doesNotMatch(app,/<CompanyLoopTwoScroll\b/)
assert.doesNotMatch(client,/<CompanyLoopTwoScroll\b/)
assert.doesNotMatch(world,/root\.dataset\.weaveLoopTheme\s*=/)
assert.match(world,/root\.dataset\.weaveCompanyLoop='2'/)
assert.match(world,/root\.dataset\.weaveCompanyLoop='3'/)
assert.match(world,/delete root\.dataset\.weaveLoopTheme/)
assert.ok(atmosphere.includes('{active&&!loopTwo&&('),'Loop 2 must not add a platform banner')
assert.doesNotMatch(atmosphere,/#008751|data-country-event-host/)
assert.match(atmosphere,/Self Upliftment · Company Loop 3 · Individual Event · Started March 1, 2027/)
assert.match(atmosphere,/company-loop-3/)
assert.doesNotMatch(theme,/data-weave-loop-theme="one-nigerian"|weave-loop2-scroll/)
assert.doesNotMatch(read('app/weave-expression.css'),/\[data-weave-loop-theme="one-nigerian"\]/)
assert.match(app,/<AppHeader\b/)
assert.match(client,/<AppHeader\b/)
console.log('Country Formation schedule and neutral company chrome regression checks passed')

const {isOneNigerianLoopActive,hasCompanyLoopThreeStarted,getFlameEventGround}=require('./helpers/load-ts-module.cjs')('lib/company-loop-two.ts')
assert.equal(isOneNigerianLoopActive(new Date('2026-11-30T23:59:59.999+01:00')),false)
assert.equal(isOneNigerianLoopActive(new Date('2026-12-01T00:00:00+01:00')),true)
assert.equal(isOneNigerianLoopActive(new Date('2027-02-28T23:59:59.999+01:00')),true)
assert.equal(isOneNigerianLoopActive(new Date('2027-03-01T00:00:00+01:00')),false)
assert.match(read('lib/weave-event.ts'),/return isOneNigerianLoopActive\(now\)/)

assert.equal(hasCompanyLoopThreeStarted(new Date('2027-02-28T23:59:59.999+01:00')),false)
assert.equal(hasCompanyLoopThreeStarted(new Date('2027-03-01T00:00:00+01:00')),true)

assert.equal(getFlameEventGround(new Date('2026-11-30T22:59:59.999Z')),'burning-river')
assert.equal(getFlameEventGround(new Date('2026-11-30T23:00:00.000Z')),'country-formation')
assert.equal(getFlameEventGround(new Date('2027-02-28T22:59:59.999Z')),'country-formation')
assert.equal(getFlameEventGround(new Date('2027-02-28T23:00:00.000Z')),'self-upliftment')

const gateway=read('components/events/burning-river-official-gateway.tsx')
const asset=fs.readFileSync('public/weave/flame-event/country-formation-crossing-official.webp')
assert.equal(require('node:crypto').createHash('sha256').update(asset).digest('hex'),'9e01e8eed7c29edce4d83371b13b3e264d5e7117f89aca650ed54b354d03b2d1')
assert.equal(asset.toString('ascii',0,4),'RIFF')
assert.equal(asset.toString('ascii',8,12),'WEBP')
assert.match(gateway,/burning-river-crossing-official\.webp/)
assert.match(gateway,/country-formation-crossing-official\.webp/)
assert.match(gateway,/width:1024,height:1536/)
assert.match(gateway,/poster&&missingPoster!==poster\.id/)
for(const name of ['river','staff','visitor','customer']) assert.ok(gateway.includes('data-gateway-image-entrance="'+name+'"'))
for(const href of ['worldHref','staffEntrance','customerHref']) assert.ok(gateway.includes('href={'+href+'}'))
assert.match(read('components/events/position-event-world.tsx'),/<BurningRiverOfficialGateway staff staffHref=/)
assert.match(read('components/events/flame-event-public-mobile.tsx'),/<BurningRiverOfficialGateway carrierCode=/)
console.log('Country Formation poster, exact UTC+01:00 transitions, and shared gateway routes verified')
