const assert = require('node:assert/strict')
const fs = require('node:fs')
const load = require('./helpers/load-ts-module.cjs')
const {
  normalizeCustomerDoorStory, customerDoorOfferAction, findCustomerDoorStoryRelease
}=load('lib/customer-door-story.ts')
const id='11111111-1111-4111-8111-111111111111'
assert.deepEqual(normalizeCustomerDoorStory(),{offerId:'',systemSlug:'',heroImage:'',detailImage:'',detail:''})
assert.deepEqual(normalizeCustomerDoorStory({offerId:id,systemSlug:'stock-1',heroImage:'https://images.example.test/example.png',detailImage:'javascript:alert(1)',detail:'  One step  '}),{
  offerId:id,systemSlug:'stock-1',heroImage:'https://images.example.test/example.png',detailImage:'',detail:'One step',
})
for (const input of ['http://example.test/image','https://user:pass@example.test/image','//example.test/image','data:image/png;base64,abc']) {
  assert.equal(normalizeCustomerDoorStory({heroImage:input}).heroImage,'')
}
assert.equal(normalizeCustomerDoorStory({offerId:'unknown',systemSlug:'../private',detail:'x'.repeat(800)}).detail.length,450)
assert.equal(normalizeCustomerDoorStory({offerId:'unknown',systemSlug:'../private'}).systemSlug,'')
assert.equal(customerDoorOfferAction('product').action,'Order product')
assert.equal(customerDoorOfferAction('service').action,'Request service')
assert.equal(customerDoorOfferAction('digital').action,'Request digital offer')
assert.equal(customerDoorOfferAction('crypto').action,'Send enquiry')

const { normalizeSceneArtDirection, DEFAULT_SCENE }=load('lib/customer-door-art-direction.ts')
assert.deepEqual(normalizeSceneArtDirection({material:'__proto__',frame:'5px;display:none',fit:'bad',motion:'unlimited',focusX:-200,focusY:400,zoom:999}),{
  ...DEFAULT_SCENE,focusX:0,focusY:100,zoom:160,
})
const reusable='https://images.example.test/source.png'
const composed=normalizeCustomerDoorStory({heroImage:reusable,detailImage:reusable,artDirection:{
  hero:{material:'graphite',frame:'portrait',fit:'cover',motion:'push',focusX:22,zoom:140,alt:'The original product'},
  detail:{material:'linen',frame:'square',focusY:76,zoom:150},
}})
assert.equal(composed.heroImage,reusable)
assert.equal(composed.detailImage,reusable)
assert.deepEqual(composed.artDirection.hero,{...DEFAULT_SCENE,material:'graphite',frame:'portrait',fit:'cover',motion:'push',focusX:22,zoom:140,alt:'The original product'})
assert.deepEqual(composed.artDirection.detail,{...DEFAULT_SCENE,material:'linen',frame:'square',focusY:76,zoom:150})
assert.deepEqual(normalizeCustomerDoorStory(composed),composed)

async function run(){
  const calls=[]
  const schema={publications:'weave_system_store_publications',versions:'weave_system_store_versions'}
  let row={public_slug:'stock',system_name:'Stock',summary:'Track units',version_name:'1.0',price:'30'}
  const sql=async(strings,...params)=>{
    const query=strings.join('?')
    calls.push({query,params})
    return query.includes('to_regclass')?[schema]:row?[row]:[]
  }
  assert.equal(await findCustomerDoorStoryRelease(sql,id,'FF-1',''),null)
  assert.equal(calls.length,0)
  assert.deepEqual(await findCustomerDoorStoryRelease(sql,id,'FF-1','stock'),{name:'Stock',slug:'stock',summary:'Track units',version:'1.0',paid:true})
  assert.deepEqual(calls[1].params,[id,'FF-1','stock'])
  assert.match(calls[1].query,/p\.client_id=\?::uuid AND p\.file_number=\?/)
  assert.match(calls[1].query,/v\.publication_id=p\.id/)
  assert.match(calls[1].query,/p\.status='approved' AND v\.review_status='approved'/)
  assert.match(calls[1].query,/s\.status='active'/)
  row=null
  assert.equal(await findCustomerDoorStoryRelease(sql,id,'FF-1','other-owner-or-withdrawn'),null)
  const publicWorld=fs.readFileSync('app/api/public/client-world/[slug]/route.ts','utf8')
  assert.match(publicWorld,/\{story: _story, \.\.\.publicEnvironment\}/)
  const motion=fs.readFileSync('components/public/customer-door-story.module.css','utf8')
  assert.match(motion,/@media \(prefers-reduced-motion: no-preference\)/)
  console.log('PASS: Customer Door story normalization, actions, release scope and reduced motion')
}
run().catch(error=>{console.error(error);process.exitCode=1})
