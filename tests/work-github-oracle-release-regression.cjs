const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const ts=require('typescript')
const root=path.resolve(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
const github=read('lib/weave-github-release.ts')
const api=read('app/api/admin/work-github-release/route.ts')
const admin=read('app/api/admin/release-workshop/route.ts')
const release=read('lib/weave-release-workshop.ts')
const host=read('selfhost/release-worker.py')
const workerApi=read('app/api/system/release-worker/route.ts')
const deploy=read('selfhost/deploy-production.sh')
const page=read('app/(app)/admin/release-workshop/page.tsx')
const panel=read('components/admin/work-github-oracle-flow.tsx')
const doc=read('docs/work-github-oracle-release-pipeline.md')
const env=read('selfhost/.env.example')

assert(github.includes("REPO='ecezzstarr/system-bridge-frontend'"),'Only canonical source repository is used')
assert(github.includes("'/pulls?state=open&base=main"),'Open Work PRs appear to Administration')
assert(github.includes("head_sha:sha"),'Production Check uses an exact commit SHA')
assert(github.includes("run.head_sha?.toLowerCase()===sha.toLowerCase()"),'Results must belong to the exact SHA')
assert(github.includes("run.head_branch==='main'"),'Main CI cannot be confused with a branch PR check')
assert(github.includes("run.event==='pull_request'"),'PR CI is checked independently')
assert(github.includes("found.conclusion==='success'"),'Only successful checks qualify')
assert(github.includes("candidate.sha!==expected.toLowerCase()"),'Main change after review blocks deployment')
assert(github.includes("candidate.check.state!=='passed'"),'Fail closed on missing or failed CI')
assert(github.includes("MERGE #"),'Merge requires precise Administration confirmation')
assert(github.includes("head!==input.headSha.toLowerCase()"),'PR updates invalidate merge approval')
assert(github.includes("pr?.draft")&&github.includes("pr?.base?.ref!=='main'"),'Draft and non-main PRs are blocked')
assert(github.includes("check.state!=='passed'"),'PR check required before merge')
assert(github.includes("method:'PUT',write:true"),'Promotion delegates to protected GitHub merge API')
assert(github.includes("sha:head,merge_method:'squash'"),'Exact reviewed head used for merge')
assert(!github.includes('bypass_branch_protection'),'Never bypass GitHub branch protections')
assert(github.includes('weave_git_promotions'),'Merge audit survives across requests')
assert(api.includes('requireWorkshopAuthorization'),'Sensitive GitHub promotions are Admin-only')
assert(api.includes('mergeApprovedWorkPull'),'No arbitrary shell or GitHub endpoint exposed')
assert(admin.includes('await assertDeployableMain'),'Application rechecks exact main CI before deploy queue')
assert(admin.includes('targetSha:String(body?.targetSha||\'\').toLowerCase()'),'Admin deployment passes pinned SHA')
assert(release.includes("if(!fullReleaseSha(input.targetSha))throw new Error('Select the exact CI-verified main commit"),'Unpinned releases are refused')
assert(release.includes('${input.action},${input.targetSha},'),'Every release job stores selected SHA')
assert(host.includes('if not target or not SHA.fullmatch(target):'),'Host refuses unpinned release')
assert(host.includes('if target.lower() != main.lower():'),'Host refuses deployment if main changes')
assert(host.includes('is_good_ci(target'),'Host independently validates main Production Check')
assert(host.includes('pinned-main-v2'),'Host worker advertises exact SHA capability')
assert(workerApi.includes("body.capabilities.includes('pinned-main-v2')"),'Legacy workers are denied new release claims')
assert(deploy.includes('WEAVE_DEPLOY_TARGET_SHA'),'Docker script receives exact SHA')
assert(deploy.includes('wait_for_health "https://${DOMAIN}/api/health"'),'Public health is checked')
assert(panel.includes('data-work-github-oracle-flow="admin"'),'Admin can inspect Work-to-Oracle stages')
assert(panel.includes('merge_work_pr'),'Admin can authorize explicit GitHub PR merge')
assert(panel.includes('onMainChange(null)'),'Unreachable GitHub invalidates previous deploy permission')
assert(page.includes('WorkGithubOracleFlow'),'Existing Release Workshop is connected')
assert(page.includes("githubMain?.check.state!=='passed'"),'Deploy button gated by successful CI')
assert(page.includes("targetSha:mode==='rollback'?selected:githubMain?.sha"),'Deploy uses reviewed SHA')
assert(env.includes('WEAVE_HOST_PROVIDER=oracle'),'Oracle worker identity is configurable')
assert(doc.includes('ONE')===false || doc.length>1000,'Operator setup documentation exists')

const compiled=ts.transpileModule(github,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
}}).outputText
const mainSha='a'.repeat(40)
const prSha='b'.repeat(40)
const run=(sha,branch,event,conclusion='success')=>({
  head_sha:sha,head_branch:branch,event,status:'completed',conclusion,created_at:'2026-11-08T00:00:00Z',
})

function loadGithub(fetch,env={},clock=Date){
  const exports={}
  vm.runInNewContext(compiled,{
    exports,fetch,process:{env},URLSearchParams,AbortSignal,setTimeout,Date:clock,
    require:(name)=>name==='@/lib/weave-github-workshop-audit'?{isWindowsWorkshopHost:()=>false,hasWindowsWorkshopAudit:async()=>true}:{sql:async()=>[]},
  })
  return exports
}

async function exerciseHandoff(){
  const requests=[]
  let time=Date.parse('2026-11-08T11:00:00Z')
  class Clock extends Date {
    constructor(){super(time)}
    static now(){return time}
  }
  let visibleMain=mainSha
  let mainRunStatus='completed'
  const gh=loadGithub(async(url,options)=>{
    const route=new URL(url)
    const authenticated=Boolean(options.headers.Authorization)
    requests.push({route,authenticated})
    if(authenticated)return new Response(null,{status:401})
    if(route.pathname.endsWith('/branches/main'))return Response.json({commit:{sha:visibleMain}})
    if(route.pathname.endsWith('/pulls'))return Response.json([{number:325,head:{sha:prSha}}])
    if(route.searchParams.get('event')==='pull_request'){
      return Response.json({workflow_runs:[run(prSha,'feat/weave-world-map','pull_request')]})
    }
    return Response.json({workflow_runs:[{...run(visibleMain,'main','push'),status:mainRunStatus}]})
  },{WEAVE_GITHUB_READ_TOKEN:'invalid-test-token'},Clock)
  const [first,second]=await Promise.all([gh.workGithubReleaseBoard(),gh.workGithubReleaseBoard()])
  assert.equal(first.main,second.main,'Concurrent refreshes share the same main verification')
  assert.equal(first.main.check.state,'passed')
  assert.equal(first.pulls[0].check.state,'passed')
  assert.equal(first.pulls[0].securityCheck.state,'passed')
  assert.equal(first.main.securityCheck.state,'passed')
  assert.equal(first.pulls[0].mergeReady,true)
  assert.equal(first.issues.length,0)
  assert.equal(requests.filter(request=>!request.authenticated).length,6,'Board uses six public reads even with multiple rows')
  assert.equal((await gh.workGithubReleaseBoard()).main,first.main,'Public reads use a shared cache')

  visibleMain='c'.repeat(40)
  mainRunStatus='queued'
  time+=1000
  const afterMerge=await gh.workGithubReleaseBoard(true)
  assert.equal(afterMerge.main.sha,visibleMain,'Manual refresh detects a merge made directly in GitHub')
  assert.equal(afterMerge.main.check.state,'pending','The old passed check cannot unlock the new SHA')
  assert.notEqual(afterMerge.mainCheckedAt,first.mainCheckedAt)
  assert.equal(afterMerge.fetchedAt,first.fetchedAt,'Refreshing main does not repeat pull request discovery')
  assert.equal(requests.filter(request=>!request.authenticated).length,9)
  await assert.rejects(gh.assertDeployableMain(mainSha),/main changed/)
  await assert.rejects(gh.assertDeployableMain(visibleMain),/has not passed/)
  mainRunStatus='completed'
  time+=3*60*1000
  const passed=await gh.workGithubReleaseBoard()
  assert.equal(passed.main.check.state,'passed','Automatic main refresh picks up the newly passed check')
  assert.equal(passed.fetchedAt,first.fetchedAt)

  const unavailable=loadGithub(async url=>{
    if(url.includes('/branches/main'))return Response.json({commit:{sha:mainSha}})
    if(url.includes('/pulls?'))return new Response(null,{status:503})
    if(url.includes('event=pull_request'))return Response.json({workflow_runs:[]})
    return Response.json({workflow_runs:[run(mainSha,'main','pull_request')]})
  })
  const partial=await unavailable.workGithubReleaseBoard()
  assert.equal(partial.main.sha,mainSha)
  assert.equal(partial.main.check.state,'missing','A PR run from a branch called main cannot verify deployment')
  assert.equal(partial.pullsAvailable,false)
  assert.match(partial.issues[0],/Open pull requests.*503/)
  await assert.rejects(unavailable.assertDeployableMain(mainSha),/has not passed/)
}

async function exerciseWindowsRelease(){
  let changed=false, mode='missing', hits=0
  const gh=loadGithub(async url=>{
    const p=new URL(url).pathname
    if(p.endsWith('/branches/main'))return Response.json({commit:{sha:changed?prSha:mainSha}})
    if(p.includes('/windows-release-candidate.yml/runs')){
      hits++
      return Response.json({workflow_runs:mode==='missing'?[{...run(prSha,'main','workflow_dispatch'),id:10}]:
        [{...run(mainSha,'main','workflow_dispatch',mode==='failed'?'failure':'success'),id:42,status:mode==='building'?'in_progress':'completed'}]})
    }
    if(p.endsWith('/42/artifacts'))return Response.json({artifacts:[{id:19,name:'weave-windows-candidate-'+mainSha,expired:mode==='expired',size_in_bytes:100,digest:'sha256:'+'b'.repeat(64)}]})
    return Response.json({workflow_runs:[run(mainSha,'main','push')]})
  })
  assert.equal((await gh.inspectWindowsReleasePackage(mainSha)).status,'missing','Wrong SHA package is not presented')
  for(const [input,expected] of [['building','building'],['failed','failed'],['expired','artifact_missing'],['valid','ready']]){
    mode=input;const actual=await gh.inspectWindowsReleasePackage(mainSha)
    assert.equal(actual.status,expected);assert.match(actual.runUrl,/\/actions\/runs\/42$/)
  }
  changed=true
  await assert.rejects(gh.inspectWindowsReleasePackage(mainSha),/main changed/)
  assert.equal(hits,5,'Newer main is refused before package lookup')
  const w={exports:{}}
  vm.runInNewContext(ts.transpileModule(release,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
    exports:w.exports,process:{platform:'win32',env:{WEAVE_RELEASE_SHA:mainSha}},
    require:n=>n==='@/lib/db'?{sql:()=>{throw Error('Windows must not touch the Linux queue')}}:{},
  })
  assert.equal((await w.exports.getReleaseWorkshopState()).executionMode,'windows_manual')
  assert.equal((await w.exports.getReleaseWorkshopState()).activeRelease,mainSha)
  await assert.rejects(w.exports.requestReleaseJob({action:'deploy_latest',confirmation:'DEPLOY'}),/cannot queue Linux releases/)
  assert.match(page,/data-windows-package-handoff/)
  for(const label of ['Approve verified package','Confirm laptop is ready','Verify the live release']){
    assert.ok(page.includes(label),'missing guided Windows action '+label)
  }
  assert.doesNotMatch(page,/windowsPhrase/)
  assert.match(page,/action:'inspect_windows_package',targetSha:eligibleSha/)
  assert.match(page,/confirmation:phrases\[action\]/)
  assert.match(page,/window\.confirm\(prompts\[action\]\)/)
  assert.match(workerApi,/if\(isWindowsReleaseHost\(\)\)/)
  assert.match(read('.github/workflows/windows-release-candidate.yml'),/EXPECTED_SHA -cne \$env:WEAVE_RELEASE_SHA/)
}
async function exerciseWindowsDispatch(){
  let current=mainSha, dispatches=0, security='success', mode='missing'
  const fetch=async(url,opts)=>{
    const u=new URL(url)
    const p=u.pathname
    if(opts.method==='POST'){
      dispatches++
      assert.equal(p,'/repos/ecezzstarr/system-bridge-frontend/actions/workflows/windows-release-candidate.yml/dispatches')
      assert.equal(opts.headers.Authorization,'Bearer dedicated-test-package-credential')
      assert.deepEqual(JSON.parse(opts.body),{ref:'main',inputs:{expected_sha:mainSha}})
      return new Response(null,{status:204})
    }
    if(p.endsWith('/branches/main'))return Response.json({commit:{sha:current}})
    if(p.includes('windows-release-candidate.yml/runs')){
      return Response.json({workflow_runs:mode==='missing'?[]:[{...run(mainSha,'main','workflow_dispatch'),id:42,status:'in_progress'}]})
    }
    return Response.json({workflow_runs:[run(mainSha,'main','push',p.includes('/security-check.yml')?security:'success')]})
  }
  const gh=()=>loadGithub(fetch,{WEAVE_GITHUB_WINDOWS_PACKAGE_TOKEN:'dedicated-test-package-credential'})
  await assert.rejects(loadGithub(fetch,{WEAVE_GITHUB_PROMOTION_TOKEN:'not-a-package-credential'}).startWindowsReleasePackage(mainSha,'BUILD'),/not configured/)
  await assert.rejects(gh().startWindowsReleasePackage(mainSha,'DEPLOY'),/Confirm the build/)
  current=prSha
  await assert.rejects(gh().startWindowsReleasePackage(mainSha,'BUILD'),/main changed/)
  current=mainSha;security='failure'
  await assert.rejects(gh().startWindowsReleasePackage(mainSha,'BUILD'),/Security Check/)
  security='success';mode='building'
  assert.equal((await gh().startWindowsReleasePackage(mainSha,'BUILD')).runUrl.split('/').at(-1),'42')
  assert.equal(dispatches,0,'Refuse stale or failed evidence; never duplicate a known GitHub run')
  mode='missing'
  const service=gh()
  const requests=await Promise.all([service.startWindowsReleasePackage(mainSha,'BUILD'),service.startWindowsReleasePackage(mainSha,'BUILD')])
  assert(requests.every(r=>r.status==='building'&&r.runUrl===null),'Accept dispatch without inventing a GitHub run URL')
  assert.equal(dispatches,1,'Only one dispatch on concurrent requests')
  assert.match(admin,/requireWorkshopAuthorization/)
  assert.match(admin,/build_windows_package/)
  assert.match(page,/Build this exact Windows package/)
}
exerciseHandoff().then(exerciseWindowsRelease).then(exerciseWindowsDispatch).then(()=>{
  console.log('PASS: GitHub handoff, partial failures, credential fallback, and exact main CI gate')
}).catch(error=>{console.error(error);process.exitCode=1})
