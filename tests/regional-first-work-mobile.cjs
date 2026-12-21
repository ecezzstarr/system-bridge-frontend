const assert=require('node:assert/strict')
const load=require('./helpers/load-ts-module.cjs')
const {REGIONAL_WORKSPACE_PATH,regionalAssignmentUrl}=load('lib/regional-first-work.ts')

module.exports=async function regionalFirstWorkMobile(browser,origin){
 const manager='11111111-1111-4111-8111-111111111111',lead='22222222-2222-4222-8222-222222222222'
 const id='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444'
 const member={user_id:lead,name:'Lead Fixture',role:'agent',position:'Distribution Manager',level:'direct',lead_user_id:null}
 const {regionalNextWorkMovement}=load('lib/echo-regional-next-work.ts')
 let assignment,posts=0,lookups=0
 const contexts=[]
 async function open(user){
  const ctx=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  contexts.push(ctx)
  await ctx.addInitScript(user=>{
   localStorage.setItem('ssb_auth_token','regional-work-fixture')
   localStorage.setItem('ssb_auth_user',JSON.stringify(user))
  },{id:user,role:'agent',name:user===manager?'Regional Fixture':'Lead Fixture',email:'fixture@example.invalid'})
  await ctx.route('**/api/**',async r=>{
   const req=r.request()
   if(new URL(req.url()).pathname==='/api/personal-flame'){
    if(req.method()==='GET')return r.fulfill({json:{messages:[]}})
    assert.equal(user,lead)
    const body=req.postDataJSON()
    assert.equal(body.message,'What is my next regional assignment?')
    if(body.previewOnly)return r.fulfill({json:{movement:null}})
    lookups++
    const movement=regionalNextWorkMovement(200,{mode:'member',next:assignment?{id:assignment.id,status:assignment.status}:null})
    return r.fulfill({json:{movement,liveRead:true,messages:[
      {role:'user',content:body.message,mode:'native'},{role:'assistant',content:movement.summary,mode:'native',movement},
    ]}})
   }
   if(new URL(req.url()).pathname==='/api/regional-manager/entry-bonuses')return r.fulfill({json:{months:[],members:[]}})
   if(new URL(req.url()).pathname!==('/api/regional-manager/workspace'))return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   if(req.method()==='GET'){
    return r.fulfill({json:{mode:user===manager?'manager':'member',managerId:manager,team:user===manager?[member]:[],membership:user===manager?null:member,
     tasks:assignment?[assignment]:[],checkins:[],supportAvailable:false,supportQueue:[],summary:null,metrics:null}})
   }
   posts++
   const body=req.postDataJSON()
   if(body.action==='assign'){
    assert.equal(user,manager);assert.equal(body.memberId,lead);assert.equal(body.title,'Confirm the first local outlet')
    assignment={id,title:body.title,instructions:body.instructions,assigned_user_id:lead,assigned_name:member.name,status:'assigned',work_date:'2026-12-09'}
    return r.fulfill({json:{success:true,taskId:id}})
   }
   assert.equal(body.action,'task_progress');assert.equal(body.taskId,id)
   if(body.status==='in_progress')assert.equal(assignment.status,'assigned')
   if(body.status==='submitted'){assert.equal(assignment.status,'in_progress');assignment.evidence_note=body.note}
   if(body.status==='completed'){assert.equal(user,manager);assert.equal(assignment.status,'submitted');assignment.manager_note=body.note}
   assignment.status=body.status
   return r.fulfill({json:{success:true,status:body.status}})
  })
  return ctx.newPage()
 }
 const go=async(page,url)=>{
  await page.bringToFront()
  return page.goto(origin+url,{waitUntil:'domcontentloaded',timeout:90000})
 }
 const notOverflow=async page=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 const focus=async page=>page.waitForFunction(id=>document.activeElement?.id==='regional-assignment-'+id,id)
 const assignmentNote=page=>page.getByRole('textbox',{name:'Task progress or review note'})
 try{
  const rm=await open(manager)
  const worker=await open(lead)
  const askEcho=async()=>{
   await go(worker,'/flame')
   const echo=worker.getByRole('region',{name:'Echo workspace conversation',exact:true})
   await echo.getByRole('textbox',{name:'Message Echo',exact:true}).fill('What is my next regional assignment?')
   await echo.getByRole('button',{name:'Send message',exact:true}).click()
   return echo
  }
  const empty=await askEcho()
  await empty.getByText('There’s no recent regional assignment for you to start or continue.',{exact:true}).waitFor()
  assert.equal(await empty.getByRole('button',{name:'Open my assignment',exact:true}).count(),0)
  assert.equal(posts,0)
  await go(rm,REGIONAL_WORKSPACE_PATH)
  await rm.getByRole('button',{name:'Draft the first assignment'}).click({timeout:40000})
  const title=rm.getByRole('textbox',{name:'Assignment title'})
  await title.fill('Confirm the first local outlet')
  assert.equal(await rm.getByRole('combobox',{name:'Approved direct report'}).inputValue(),lead)
  assert.match(await rm.getByLabel('Exact work instructions and expected evidence').inputValue(),/one priority/)
  assert.equal(posts,0)
  await notOverflow(rm)
  await rm.getByRole('button',{name:'Assign work',exact:true}).click()
  await rm.getByText('Assignment saved.',{exact:false}).waitFor()
  assert.equal(posts,1)
  const active=await askEcho()
  await active.getByRole('button',{name:'Open my assignment',exact:true}).click()
  await worker.waitForURL(url=>url.pathname===REGIONAL_WORKSPACE_PATH&&url.searchParams.get('assignment')===id)
  assert.equal(lookups,2)
  await focus(worker)
  await assignmentNote(worker).fill('Reviewing which outlet can take the first order.')
  await worker.getByRole('button',{name:'Begin work',exact:true}).click()
  await worker.getByRole('button',{name:'Submit evidence',exact:true}).waitFor()
  await assignmentNote(worker).fill('One outlet available; confirm stock before taking any order.')
  await worker.getByRole('button',{name:'Submit evidence',exact:true}).click()
  await worker.getByText('Evidence sent for Regional Manager review.',{exact:true}).waitFor()
  await notOverflow(worker)
  await go(rm,regionalAssignmentUrl(id))
  await focus(rm)
  await rm.getByText('Work evidence: One outlet available;',{exact:false}).waitFor()
  await assignmentNote(rm).fill('Confirmed the initial review and recorded the next step.')
  await rm.getByRole('button',{name:'Approve completion',exact:true}).click()
  await rm.getByText('Completion recorded.',{exact:true}).waitFor()
  assert.equal(posts,4)
  await go(worker,regionalAssignmentUrl(other))
  await worker.getByText('This assignment is not available in your current work records.',{exact:true}).waitFor()
  assert.notEqual(await worker.evaluate(()=>document.activeElement.id),'regional-assignment-'+other)
  console.log('PASS: Echo finds no work until assigned, then opens the Lead’s exact task; manager accepts evidence at 360px')
 }finally{await Promise.all(contexts.map(ctx=>ctx.close()))}
}
