const assert=require('node:assert/strict')
const load=require('./helpers/load-ts-module.cjs')
const {REGIONAL_WORKSPACE_PATH,regionalAssignmentUrl}=load('lib/regional-first-work.ts')

module.exports=async function regionalFirstWorkMobile(browser,origin){
 const manager='11111111-1111-4111-8111-111111111111',lead='22222222-2222-4222-8222-222222222222'
 const id='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444'
 const member={user_id:lead,name:'Lead Fixture',role:'agent',position:'Distribution Manager',level:'direct',lead_user_id:null}
 const second={id:other,title:'Check another outlet',instructions:'Verify its hours',assigned_user_id:lead,assigned_name:member.name,status:'in_progress',work_date:'2026-12-09'}
 const missing='55555555-5555-4555-8555-555555555555'
 let assignment,posts=0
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
   if(new URL(req.url()).pathname==='/api/regional-manager/entry-bonuses')return r.fulfill({json:{months:[],members:[]}})
   if(new URL(req.url()).pathname!==('/api/regional-manager/workspace'))return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   if(req.method()==='GET'){
    return r.fulfill({json:{mode:user===manager?'manager':'member',managerId:manager,team:user===manager?[member]:[],membership:user===manager?null:member,
     tasks:assignment?[assignment,second]:[],checkins:[],supportAvailable:false,supportQueue:[],summary:null,metrics:null}})
   }
   posts++
   const body=req.postDataJSON()
   if(body.action==='assign'){
    assert.equal(user,manager);assert.equal(body.memberId,lead);assert.equal(body.title,'Confirm the first local outlet')
    assignment={id,title:body.title,instructions:body.instructions,assigned_user_id:lead,assigned_name:member.name,status:'assigned',work_date:'2026-12-09'}
    return r.fulfill({json:{success:true,taskId:id}})
   }
   assert.equal(body.action,'task_progress');assert.equal(body.taskId,id)
   if(body.status==='in_progress'){
    assert.equal(user,lead);assert(['assigned','returned'].includes(assignment.status));assert.equal(body.note,undefined)
   }
   if(body.status==='submitted'){assert.equal(assignment.status,'in_progress');assignment.evidence_note=body.note}
   if(['completed','returned'].includes(body.status)){assert.equal(user,manager);assert.equal(assignment.status,'submitted');assignment.manager_note=body.note}
   assignment.status=body.status
   return r.fulfill({json:{success:true,status:body.status}})
  })
  return ctx.newPage()
 }
 const go=async (page,url)=>{await page.bringToFront();return page.goto(origin+url,{waitUntil:'domcontentloaded',timeout:90000})}
 const notOverflow=async page=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 const focus=async page=>page.waitForFunction(id=>document.activeElement?.id==='regional-assignment-'+id,id)
 const task=(page,taskId=id)=>page.locator('#regional-assignment-'+taskId)
 const assignmentNote=(page,taskId)=>task(page,taskId).getByRole('textbox',{name:'Task progress or review note'})
 try{
  const rm=await open(manager)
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
  const worker=await open(lead)
  await go(worker,regionalAssignmentUrl(id))
  await focus(worker)
  assert.equal(await assignmentNote(worker).count(),0)
  await worker.getByRole('button',{name:'Begin work',exact:true}).click()
  await task(worker).getByRole('button',{name:'Submit evidence',exact:true}).waitFor()
  await assignmentNote(worker).fill('One outlet available; confirm stock before taking any order.')
  await task(worker).getByRole('button',{name:'Submit evidence',exact:true}).click()
  await worker.getByText('Evidence sent for Regional Manager review.',{exact:true}).waitFor()
  await notOverflow(worker)
  await go(rm,regionalAssignmentUrl(id))
  await focus(rm)
  await rm.getByText('Work evidence: One outlet available;',{exact:false}).waitFor()
  await assignmentNote(rm).fill('Please confirm the number of units the outlet can receive.')
  await rm.getByRole('button',{name:'Return for correction',exact:true}).click()
  await rm.getByText('Returned with your review note.',{exact:true}).waitFor()
  await go(worker,regionalAssignmentUrl(id))
  await focus(worker)
  const draft='Opening hours pending confirmation in this separate assignment.'
  await assignmentNote(worker,other).fill(draft)
  await task(worker).getByText('Correction requested: Please confirm',{exact:false}).waitFor()
  await task(worker).getByText('Previous evidence: One outlet',{exact:false}).waitFor()
  await task(worker).getByRole('button',{name:'Resume work',exact:true}).click()
  const resubmit=task(worker).getByRole('button',{name:'Submit revised evidence',exact:true})
  await resubmit.waitFor()
  assert.equal(await resubmit.isEnabled(),false)
  assert.equal(await assignmentNote(worker,other).inputValue(),draft)
  await task(worker).getByText('Correction requested: Please confirm',{exact:false}).waitFor()
  await assignmentNote(worker).fill('The outlet confirmed it can receive six units on Monday.')
  await resubmit.click()
  await worker.getByText('Evidence sent for Regional Manager review.',{exact:true}).waitFor()
  assert.equal(await assignmentNote(worker,other).inputValue(),draft)
  await notOverflow(worker)
  await go(rm,regionalAssignmentUrl(id))
  await focus(rm)
  await task(rm).getByText('Work evidence: The outlet confirmed',{exact:false}).waitFor()
  await assignmentNote(rm).fill('Confirmed the revised evidence and approved the work.')
  await rm.getByRole('button',{name:'Approve completion',exact:true}).click()
  await rm.getByText('Completion recorded.',{exact:true}).waitFor()
  assert.equal(posts,7)
  await go(worker,regionalAssignmentUrl(missing))
  await worker.getByText('This assignment is not available in your current work records.',{exact:true}).waitFor()
  assert.notEqual(await worker.evaluate(()=>document.activeElement.id),'regional-assignment-'+missing)
  console.log('PASS: regional pair returns and resumes work at 360px without losing another assignment’s draft')
 }finally{await Promise.all(contexts.map(ctx=>ctx.close()))}
}
