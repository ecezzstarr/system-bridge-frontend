const assert=require('node:assert/strict')
module.exports=async function checkFlameBoards(browser,origin){
 for(const [role,path,start] of [['admin','/admin/dashboard','eight'],['client','/client/dashboard','echo']]){
  const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  try{
   await context.addInitScript(role=>{
    localStorage.setItem('ssb_auth_token','model-board-fixture')
    localStorage.setItem('ssb_auth_user',JSON.stringify({
     id:'11111111-1111-4111-8111-111111111111',role,name:'Fixture',email:'fixture@example.invalid',
    }))
   },role)
   let posts=0
   let nativePosts=0
   const called={eight:0,echo:0,river:0}
   await context.route('**/api/**',r=>{
    const req=r.request(),endpoint=new URL(req.url()).pathname
    if(endpoint.startsWith('/api/eight/')){
     called.eight++
     return r.fulfill({json:endpoint.endsWith('/study')?{brief:null,runningSince:null,latestFinishedAt:null}:{operator:true,history:[{role:'eight',content:'Eight’s previous release review'}]}})
    }
    if(endpoint==='/api/personal-flame'){
     called.echo++
     return r.fulfill({json:{messages:[{role:'assistant',content:'Echo’s previous conversation',mode:'native'}]}})
    }
    if(endpoint==='/api/flame/river-board'){
     called.river++
     const messages=[{role:'assistant',content:'River’s previous guidance'}]
     if(req.method()==='POST'){
      if(req.postDataJSON().mode==='procedure'){nativePosts++;assert.deepEqual(req.postDataJSON(),{message:'What does pH mean?',mode:'procedure',allowProvider:false,units:role==='admin'?0:1});messages.push({role:'assistant',content:'The pH scale describes acidity.'})}
      else {posts++;assert.deepEqual(req.postDataJSON(),{message:'How do workshops fit together?',allowProvider:true,units:role==='admin'?0:5})}
      messages.push({role:'assistant',content:'River’s new reply'})
     }
     return r.fulfill({json:{ready:true,units:role==='admin'?0:5,nativeUnits:role==='admin'?0:1,messages}})
    }
    return r.fulfill({json:{success:true,active:false,items:[],sessionValid:true,needsAcceptance:false,employment:{active:false}}})
   })
   const page=await context.newPage()
   await page.goto(origin+path,{timeout:100000,waitUntil:'domcontentloaded'})
   const board=page.locator('[data-flame-primary-workspace]')
   const picker=board.getByRole('combobox',{name:'Flame model'})
   const echo=board.getByRole('textbox',{name:'Message Echo',exact:true})
   const river=board.getByRole('textbox',{name:'Message River',exact:true})
   const eight=board.getByRole('textbox',{name:'Message Eight',exact:true})
   await (role==='admin'?eight:echo).waitFor({timeout:50000})
   assert.equal(await picker.inputValue(),start)
   assert.equal(called.river,0)
   if(role==='admin'){
    assert.equal(called.echo,0)
    await board.getByText('Eight’s previous release review',{exact:true}).waitFor()
    await eight.fill('Private Eight draft')
   }else{
    assert.equal(called.eight,0)
    assert.equal(await picker.locator('option[value="eight"]').count(),0)
   }
   await picker.selectOption('echo')
   await board.getByText('Echo’s previous conversation',{exact:true}).waitFor()
   await echo.fill('Echo draft')
   await picker.selectOption('river')
   await board.getByText('River’s previous guidance',{exact:true}).waitFor()
   assert.equal(await board.locator('[data-flame-composer-input]').count(),1)
   assert.equal(await echo.count(),0)
   assert.equal(await river.inputValue(),'','Echo’s unfinished message does not cross to River')
   await river.fill('How do workshops fit together?')
   await board.getByRole('button',{name:'Review River message',exact:true}).click()
   assert.equal(posts,0)
   await board.getByRole('button',{name:'Send to River',exact:true}).click()
   await board.getByText('River’s new reply',{exact:true}).waitFor()
   assert.equal(posts,1)
   await river.fill('What does pH mean?')
   await board.getByRole('button',{name:'Review River message',exact:true}).click()
   await board.getByText('This uses', {exact:false}).waitFor()
   assert.equal(nativePosts,0)
   await board.getByRole('button',{name:'Send to River',exact:true}).click()
   await board.getByText('The pH scale describes acidity.',{exact:true}).waitFor()
   assert.equal(nativePosts,1);assert.equal(posts,1)
   await picker.selectOption('echo')
   await echo.waitFor()
   assert.equal(await echo.inputValue(),'Echo draft')
   if(role==='admin'){
    await picker.selectOption('eight')
    await eight.waitFor()
    assert.equal(await eight.inputValue(),'Private Eight draft')
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  }finally{await context.close()}
 }
 console.log('PASS: one mounted Flame panel, model-specific chats and drafts, River consent, and role access')
}
