// Execute the actual authenticated route against a synthetic SQL adapter.
// No database, wallet, account, provider or network is used by this test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const load=require('./helpers/load-ts-module.cjs')
const equipment=load('lib/file-folder-equipment.ts')
const compatibility=load('lib/file-folder-build-compatibility.ts')
const client='11111111-1111-4111-8111-111111111111',build='22222222-2222-4222-8222-222222222222',folder='FF-FIXTURE'
const parts={
 door:{item_key:'door_foundation_frame',name:'Door Frame',category:'door_part',build_effect:'component',effect_value:0,price_flame_coin:0},
 kit:{item_key:'planning_kit',name:'Planning Kit',category:'formation',build_effect:'component',effect_value:0,price_flame_coin:5},
 part:{item_key:'basic_interface_part',name:'Basic Interface',category:'accessible_part',build_effect:'component',effect_value:1,price_flame_coin:3},
 route:{item_key:'manual_route_part',name:'Manual Route',category:'accessible_part',build_effect:'route_capacity',effect_value:1,price_flame_coin:5},
}
const code=ts.transpileModule(fs.readFileSync('app/api/client/file-folder-world/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
async function run(action,item,{token='fixture',active=true,owned=true,snapshotFailure=false,checkOnly=false}={}){
 const mutations=[],reads=[];let meter=0
 const sql=async(strings,...values)=>{
  const query=strings.join('?').replace(/\s+/g,' ').trim()
  reads.push(query)
  if(query.startsWith('SELECT id,name,file_number FROM users'))return [{id:client,name:'Fixture',file_number:folder}]
  if(query.startsWith('SELECT id,file_number,status,workshop_type FROM client_file_folders'))return [{id:'folder',file_number:folder,status:'active'}]
  if(query.includes('FROM weave_file_folder_items'))return item?[item]:[]
  if(query.startsWith('SELECT id,title,status,system_type FROM client_file_folder_builds'))return active?[{id:build,status:'building',title:'Operations',system_type:'operations_board'}]:[]
  if(query.startsWith('WITH debited AS')){mutations.push({query,values});return owned?[{order_id:'order',balance_after:4}]:[]}
  if(query.startsWith('WITH consumed AS')){mutations.push({query,values});return owned?[{part_id:'part',purchase_speed_multiplier:1}]:[]}
  throw Error('Unexpected SQL '+query)
 }
 const nop=async()=>{}
 const deps={
  '@/lib/file-folder-equipment':equipment,'@/lib/file-folder-build-compatibility':compatibility,
  '@/lib/flame-enterprise-plan':{},'@/lib/flame-usage':{withFlameUsage:async(_id,_role,_op,callback)=>{meter++;return callback()}},
  '@/lib/company-flame':{resolveFileFolderFlameAction:v=>v,fileFolderFlameExecution:()=>({execution:'native'})},
  '@/lib/file-folder-platform-projects':{},'@/lib/pro-file-folder-activation':{getProActivationState:async()=>null},
  '@/lib/client-file-folder-tier':{},'@/lib/pro-regional-manager-activation':{},
  'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}},
  '@/lib/file-folder-equipment-purchase':{purchaseFileFolderEquipment:async input=>{
    assert.equal(input.clientId,client);assert.equal(input.fileNumber,folder);assert.equal(input.quantity,1);assert.equal(input.ownerRole,'client')
    if(!item||equipment.equipmentClass(item)==='included'||equipment.equipmentPrice(item.price_flame_coin)===null||!owned)return {ok:false,status:409,purchaseState:'not_committed'}
    mutations.push({query:'atomic purchase',values:[Number(input.quotedPrice)]});return {ok:true,requestId:input.requestId,orderId:'order',receiptNumber:'receipt',balanceAfter:'4'}
   },readFileFolderPurchase:async input=>{assert.equal(input.clientId,client);assert.equal(input.fileNumber,folder);return {state:'committed',requestId:input.requestId,orderId:'order',receiptNumber:'receipt',balanceAfter:'4'}}},
  '@/lib/client-file-folder':{getFileFolderDb:()=>sql,ensureClientFileFolderSchema:nop},
  '@/lib/client-vault':{resolveClientToken:async token=>token?client:null},'@/lib/client-money-environment':{ensureClientMoneyEnvironment:nop},
  '@/lib/client-file-folder-world':{ensureFileFolderWorldSchema:nop,getFileFolderWorldSnapshot:async()=>{if(snapshotFailure)throw Error('Synthetic snapshot failure after confirmed purchase');return {inventory:[]}}},
  '@/lib/client-build-economy':{CLIENT_BUILD_SPEED_MAX:5},'@/lib/weave-interaction-motion':{fileFolderMotion:()=>({kind:'river'})},
  '@/lib/system-events':{},'@/lib/client-business-store':{},'@/lib/file-folder-module-connections':{},'@/lib/file-folder-module-runtime':{ensureFileFolderModuleRuntimeSchema:nop},
  '@/lib/file-folder-customer-request-intake':{acceptFileFolderCustomerRequest:async input=>{
    assert.equal(input.clientId,client);assert.equal(input.fileNumber,folder)
    assert.equal(input.systemId,build);assert.equal(input.eventId,'33333333-3333-4333-8333-333333333333')
    mutations.push({query:'explicit owner intake'})
    return {success:true,entryId:'fixture_entry',sourceOrderId:'fixture_order',alreadyRecorded:false}
  }}
 }
 const exports={}
 vm.runInNewContext(code,{exports,require:id=>{assert.ok(id in deps,id);return deps[id]},console})
 const req={nextUrl:{pathname:'/api/client/file-folder-world',searchParams:new URLSearchParams(checkOnly?'purchaseRequestId=33333333-3333-4333-8333-333333333333':'')},headers:{get:()=>token?'Bearer '+token:null},json:async()=>({action,item_key:item?.item_key||'unknown',build_id:build,system_id:build,event_id:'33333333-3333-4333-8333-333333333333',quantity:1,quoted_price:String(item?.price_flame_coin??''),request_id:'33333333-3333-4333-8333-333333333333'})}
 const response=checkOnly?await exports.GET(req):await exports.POST(req)
 return {...response,mutations,reads,meter}
}
;(async()=>{
 for(const item of [parts.door,parts.kit]){
  const r=await run('apply_build_item',item);assert.equal(r.status,409);assert.equal(r.mutations.length,0)
 }
 for(const item of [parts.door,{...parts.part,price_flame_coin:-3},{...parts.part,price_flame_coin:null}]){
  const r=await run('purchase_item',item);assert.equal(r.status,409);assert.equal(r.mutations.length,0)
 }
 const unauth=await run('purchase_item',parts.part,{token:''});assert.equal(unauth.status,401);assert.equal(unauth.mutations.length,0)
 const anonIntake=await run('accept_customer_request',null,{token:''});assert.equal(anonIntake.status,401);assert.equal(anonIntake.mutations.length,0);assert.equal(anonIntake.meter,0)
 const manualIntake=await run('accept_customer_request',null);assert.equal(manualIntake.status,200);assert.equal(manualIntake.body.success,true);assert.equal(manualIntake.body.entryId,'fixture_entry');assert.equal(manualIntake.mutations.length,1);assert.equal(manualIntake.mutations[0].query,'explicit owner intake');assert.equal(manualIntake.meter,0)
 const wrong=await run('apply_build_item',parts.route);assert.equal(wrong.status,409);assert.equal(wrong.mutations.length,0);assert.equal(wrong.body.gate,'module_compatibility')
 const inactive=await run('apply_build_item',parts.part,{active:false});assert.equal(inactive.status,409);assert.equal(inactive.mutations.length,0)
 const purchased=await run('purchase_item',parts.part);assert.equal(purchased.status,200);assert.equal(purchased.mutations.length,1);assert.equal(purchased.mutations[0].query,'atomic purchase');assert.equal(purchased.meter,0);assert.equal(purchased.body.purchase.state,'committed');assert.equal(purchased.mutations[0].values[0],3)
 const afterSnapshot=await run('purchase_item',parts.part,{snapshotFailure:true});assert.equal(afterSnapshot.status,200);assert.equal(afterSnapshot.body.world,null);assert.equal(afterSnapshot.body.purchase.state,'committed');assert.equal(afterSnapshot.meter,0)
 const receipt=await run('purchase_item',parts.part,{checkOnly:true});assert.equal(receipt.body.purchase.receiptNumber,'receipt');assert.equal(receipt.meter,0);assert.equal(receipt.mutations.length,0)
 const anonStatus=await run('purchase_item',parts.part,{checkOnly:true,token:''});assert.equal(anonStatus.status,401)
 const empty=await run('apply_build_item',parts.part,{owned:false});assert.equal(empty.status,409)
 const applied=await run('apply_build_item',parts.part);assert.equal(applied.status,200);assert.equal(applied.mutations.length,1);assert.match(applied.mutations[0].query,/quantity=quantity-1/);assert.match(applied.mutations[0].query,/client_id=\?::uuid AND file_number=\?/);assert.ok(applied.mutations[0].values.includes(build))
 console.log('Actual File Folder route with synthetic SQL: no unauthorized purchase, negative price, kit/Door misuse or incompatible installation; correct TRX debit and owned scoped installation.')
})().catch(e=>{console.error(e);process.exitCode=1})
