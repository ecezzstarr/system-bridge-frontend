const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
const load=require('./helpers/load-ts-module.cjs')
const {equipmentClass,equipmentForm,isInstallableEquipment,equipmentPrice}=load('lib/file-folder-equipment.ts')
const {INSTITUTIONAL_KITS,INSTITUTIONAL_PARTS,INSTITUTIONAL_BLUEPRINTS}=load('lib/file-folder-institutional-catalog.ts')
const {isBuildPartCompatible}=load('lib/file-folder-build-compatibility.ts')
const source=ts.createSourceFile('seed.ts',fs.readFileSync('lib/client-file-folder-world.ts','utf8'),ts.ScriptTarget.Latest,true)
const wanted=['items','accessibleParts','liveBuildUpgrades','customerDoorParts','blueprints']
const seed={}
function walk(node){if(ts.isVariableDeclaration(node)&&wanted.includes(node.name.getText(source))&&node.initializer&&ts.isArrayLiteralExpression(node.initializer)){
 const key=node.name.getText(source)
 seed[key]=node.initializer.elements.map(row=>row.elements.map(e=>{
 if(ts.isStringLiteral(e))return e.text
 if(ts.isNumericLiteral(e))return Number(e.text)
 if(e.kind===ts.SyntaxKind.NullKeyword)return null
 if(e.kind===ts.SyntaxKind.FalseKeyword)return false
 throw new Error('Unsupported catalog value: '+e.getText(source))
 }))
 }ts.forEachChild(node,walk)}
walk(source)
for(const key of wanted)assert.ok(seed[key]?.length,key)
const record=(row,type)=>({item_key:row[0],name:row[1],category:row[2],description:row[3],price_flame_coin:row[4],build_effect:type==='kit'?'component':row[5],effect_value:type==='kit'?0:row[6],published:type==='kit'?row[5]!==false:true,type})
const items=[...seed.items.map(r=>record(r,'kit')),...INSTITUTIONAL_KITS.map(r=>record(r,'kit')),...seed.accessibleParts.map(r=>record(r,'part')),...seed.liveBuildUpgrades.map(r=>record(r,r[5]==='speed_boost'?'boost':'part')),...seed.customerDoorParts.map(r=>record(r,'included')),...INSTITUTIONAL_PARTS.map(r=>record(r,'part'))]
const plans=[...seed.blueprints,...INSTITUTIONAL_BLUEPRINTS].map(r=>({blueprint_key:r[0],name:r[1],district:r[2],system_type:r[3],description:r[4],build_hours:r[5],required_item_key:r[6],required_item_quantity:r[7],published:r[8]!==false}))
const counts={}
const seen=new Set()
for(const item of items){
 assert.ok(!seen.has(item.item_key),'duplicate '+item.item_key);seen.add(item.item_key)
 assert.equal(equipmentClass(item),item.type,item.item_key)
 assert.equal(isInstallableEquipment(item),['part','boost'].includes(item.type),item.item_key)
 assert.equal(equipmentPrice(item.price_flame_coin),item.price_flame_coin,item.item_key)
 assert.ok(equipmentForm(item),item.item_key)
 if(item.published)counts[item.type]=(counts[item.type]||0)+1
 if(item.type==='included')assert.equal(item.price_flame_coin,0,item.item_key)
 if(item.type==='part')assert.ok(plans.some(p=>p.published&&isBuildPartCompatible(item.build_effect,p.system_type)),item.item_key)
}
for(const plan of plans){
 assert.ok(equipmentForm(plan),plan.blueprint_key)
 assert.ok(plan.build_hours>0,plan.blueprint_key)
 if(plan.required_item_key){const kit=items.find(i=>i.item_key===plan.required_item_key)
 assert.ok(kit,plan.blueprint_key);assert.equal(kit.type,'kit');assert.ok(plan.required_item_quantity>0)
 if(plan.published)assert.equal(kit.published,true,plan.blueprint_key)
 }else assert.equal(plan.required_item_quantity,0)
}
for(const bad of [null,undefined,'','nan',-1,Infinity])assert.equal(equipmentPrice(bad),null)
assert.equal(equipmentPrice('0'),0)
assert.equal(equipmentPrice('3.5'),3.5)
assert.equal(isInstallableEquipment({item_key:'planning_kit',category:'formation',build_effect:'component'}),false)
assert.equal(isInstallableEquipment({item_key:'door_foundation_frame',category:'door_part',build_effect:'component'}),false)
assert.equal(isInstallableEquipment({item_key:'interface_module',category:'build_part',build_effect:'component'}),true)
assert.equal(isBuildPartCompatible('route_capacity','customer_door'),false)
assert.equal(isBuildPartCompatible('route_capacity','route_station'),true)
const ui=fs.readFileSync('components/system-switch/file-folder-open-world.tsx','utf8')
const api=fs.readFileSync('app/api/client/file-folder-world/route.ts','utf8')
assert.ok(ui.includes('data-ff-equipment-bench')&&ui.includes('Compatible published blueprints')&&ui.includes('equipmentPrice(selectedPart?.price_flame_coin)'))
assert.ok(api.includes('!isInstallableEquipment(item)')&&fs.readFileSync('lib/file-folder-equipment-purchase.ts','utf8').includes("equipmentClass(item)==='included'"))
assert.ok(ui.includes('!partFits||Number(inventory.get(selectedPart.item_key)||0)<1'))
assert.ok(ui.includes('EquipmentRender item={blueprint} mode="blueprint"'))
assert.ok(ui.includes("equipmentClass(item)==='included'"))
assert.ok(fs.existsSync('public/weave/file-folder/assets/equipment-photo-atlas.webp'))
assert.ok(fs.existsSync('public/fonts/weave-manrope-latin.woff'))
const render=fs.readFileSync('components/system-switch/file-folder-equipment-render.tsx','utf8');assert.ok(render.includes('equipment-photo-atlas.webp')&&render.includes('data-equipment-photo'))
if(process.argv.includes('--json'))console.log(JSON.stringify({items,plans,counts},null,2))
else console.log('Catalog equipment audit:',counts,plans.filter(p=>p.published).length+' published blueprints, '+plans.filter(p=>!p.published).length+' unpublished; all seed keys, prices, required kits, module compatibility, visual forms and entry-point gates passed')
