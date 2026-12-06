const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')

const employment=read('lib/legion-employment.ts')
const auth=read('lib/auth-api.ts')
const lifestyle=read('app/(app)/weave/lifestyles/page.tsx')
const legionPage=read('app/(app)/weave/lifestyles/legion/page.tsx')
const legionApi=read('app/api/weave/lifestyles/legion/route.ts')
const clientMarket=read('app/api/client/enterprise/legion-market/route.ts')
const clientRecruitment=read('app/(app)/client/enterprise/legions/page.tsx')
const enterprisePanel=read('components/system-switch/enterprise-dream-panel.tsx')
const oldLegionRoute=read('app/api/client/enterprise/legions/route.ts')
const appLayout=read('app/(app)/layout.tsx')

assert.ok(employment.includes('legion_lifestyle_applications'),'Legion Lifestyle stores applications and Client invitations')
assert.ok(employment.includes('source_user_id')&&employment.includes('source_role'),'Enterprise Legions preserve the originating Agent or Bridger identity')
assert.ok(employment.includes("employment_status='active'"),'Legion employment has an explicit active state')
assert.ok(auth.includes("role:'legion'")&&auth.includes('baseRole:user.role'),'Active Legion runtime auth suspends normal Agent/Bridger API identity while preserving the base role')
assert.ok(lifestyle.includes('title="LEGION"')&&lifestyle.includes('exclusive employment'),'Lifestyle catalog exposes Legion as Client enterprise employment')
assert.ok(legionPage.includes('Apply to be Legion')&&legionPage.includes('Accept exclusive Legion employment'),'Eligible Agents and Bridgers can apply or accept Client invitations')
assert.ok(legionPage.includes('Bridgers who own Agentic-Bridger can apply')&&legionPage.includes('Agent position with no monthly subscription'),'Legion UI states that active Agents enter free while Bridgers own permanent Agentic-Bridger')
assert.ok(legionApi.includes("baseRole==='agent'")&&legionApi.includes('An active Agent account is required')&&legionApi.includes('Attain Agentic-Bridger once for 11 System Switch'),'Legion application gate distinguishes free Agent position from one-time Agentic-Bridger attainment')
assert.ok(clientMarket.includes("u.role='agent'")&&clientMarket.includes("bridger_agentic_purchases"),'Client recruitment accepts active Agents without subscription while retaining Agentic ownership checks')
assert.ok(clientMarket.includes("String(application.role)==='agent'")&&clientMarket.includes('The Bridger applicant must own Agentic-Bridger'),'Client acceptance only checks permanent Agentic ownership for Bridgers')
assert.ok(clientRecruitment.includes('Search available people')&&clientRecruitment.includes('Offer employment terms'),'Client Legion Quarter has search and bilateral employment offer controls')
assert.ok(clientMarket.includes("status='offered'")&&legionApi.includes("action==='accept_offer'"),'Exclusive Legion begins only when Agent or Bridger accepts Client pay terms')
assert.ok(enterprisePanel.includes('/client/enterprise/legions')&&!enterprisePanel.includes('onClick={addLegion}'),'Enterprise Dream routes Legion creation through recruitment instead of manual entry')
assert.ok(oldLegionRoute.includes('Manual Legion creation is closed'),'Legacy manual Legion creation endpoint is retired')
assert.ok(appLayout.includes("router.replace('/weave/lifestyles/legion')")&&appLayout.includes('data-legion-exclusive'),'Protected app runtime locks an accepted Legion into the Client employment environment')

console.log('Legion Lifestyle keeps free Agent eligibility, permanent Agentic-Bridger ownership, Client recruitment and exclusive employment')

async function checkLightweightPosition(){
  const ts=require('typescript')
  const routes={}
  let identity=null
  let marketplaceCalls=0
  const forbidden=()=>{marketplaceCalls++;throw Error('A position check must not load marketplace data')}
  const deps={
    'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
    '@/lib/auth-api':{getAuthUser:async()=>identity},
    '@/lib/db':{sql:forbidden},
    '@/lib/weave-lifestyle':{getLifestyleAccess:forbidden},
    '@/lib/legion-employment':{ensureLegionEmploymentSchema:forbidden,getActiveLegionEmployment:forbidden},
  }
  const source=ts.transpileModule(legionApi,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  new Function('exports','require',source)(routes,key=>deps[key]||{})
  const req={nextUrl:new URL('https://weave.example/api/weave/lifestyles/legion?scope=position')}
  assert.equal((await routes.GET(req)).status,401)
  identity={role:'client'}
  assert.equal((await routes.GET(req)).status,403)
  for(const role of ['agent','bridger']){
    identity={role}
    const response=await routes.GET(req)
    assert.deepEqual(await response.json(),{success:true,employment:{active:false}})
    assert.equal(response.headers.get('cache-control'),'private, no-store')
  }
  identity={role:'legion',baseRole:'bridger'}
  assert.equal((await routes.GET(req)).status,503,'Unknown employment must not open normal work')
  identity={role:'legion',baseRole:'bridger',legionId:'fixture'}
  assert.deepEqual(await (await routes.GET(req)).json(),{success:true,employment:{active:true}})
  assert.equal(marketplaceCalls,0)
  console.log('PASS: workspace position status is session-scoped, fail-closed and independent of marketplace reads')
}
checkLightweightPosition().catch(error=>{console.error(error);process.exitCode=1})
