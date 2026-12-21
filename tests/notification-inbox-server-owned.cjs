const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const route='app/api/notifications/route.ts'
const id='00000000-0000-4000-8000-000000000001'
const other='00000000-0000-4000-8000-000000000002'
const statement=[]
const sql=async(strings,...args)=>{
 const source=strings.join('?')
 assert(!source.includes('INSERT INTO notifications'))
 statement.push({source,args})
 if(source.includes('COUNT(*)'))return [{total:1,unread:1}]
 if(source.includes('SELECT id,type,title'))return [{id,type:'company_staff_update',title:'Server-generated test notice'}]
 return []
}
const deps={'next/server':{NextResponse:{json:(body,opts)=>Response.json(body,opts)}},'@/lib/auth-api':{getAuthUser:async req=>req.headers.has('x-test-user')?{id,role:req.headers.get('x-test-user')}:null},'@/lib/db':{sql}}
const m={exports:{}}
const js=ts.transpileModule(fs.readFileSync(route,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
new Function('module','exports','require',js)(m,m.exports,n=>deps[n]||require(n))
const request=(method,role,body,qs='')=>new Request('http://localhost/api/notifications'+qs,{method,headers:role?{'x-test-user':role}:{},...(body===undefined?{}:{body:JSON.stringify(body)})})
async function run(){
 assert.equal((await m.exports.POST(request('POST',null,{}))).status,401)
 for(const role of ['client','agent','bridger','admin'])for(const type of ['message','company_staff_update','other']){
  const denied=await m.exports.POST(request('POST',role,{userId:other,type,title:'Synthetic test',link:'https://example.invalid'}))
  assert.equal(denied.status,405)
  assert.equal(denied.headers.get('Allow'),'GET, PUT, PATCH')
 }
 assert.equal(statement.length,0)
 const read=await m.exports.GET(request('GET','client',undefined,'?userId='+other))
 assert.equal(read.status,200)
 assert.equal((await read.json()).notifications[0].type,'company_staff_update')
 assert(statement.every(q=>q.args.includes(id)&&!q.args.includes(other)))
 const patch=await m.exports.PATCH(request('PATCH','client',{notificationId:other}))
 assert.equal(patch.status,200)
 assert.match(statement.at(-1).source,/WHERE user_id = \?::uuid/)
 assert.deepEqual(statement.at(-1).args,[id,other])
 console.log('PASS: in-app notices are server-owned; authenticated reading and acknowledgement remain owner-scoped')
}
run().catch(error=>{console.error(error);process.exitCode=1})
