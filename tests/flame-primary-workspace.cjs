const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const shell=read('components/flame-primary-workspace.tsx')
assert.match(shell, /!isAuthenticated\|\|!user\?\.id\|\|\(role&&user\.role!==role\)/)
assert.ok(shell.includes("key={user.id+':'+position}"),'databoards are scoped to the signed-in account and role')
assert.match(shell, /Flame model/)
assert.match(shell, /data-flame-databoard/)
assert.match(shell, /activeFlame==='eight'\?<EightPrimaryConsole/)
assert.match(shell, /activeFlame==='river'\?<RiverModelBoard/)
assert.match(shell, /<PersonalFlame primary=\{!standalone\}/)
assert.doesNotMatch(shell, /tabpanel|echoVisited/)
assert.match(shell, /Operations console/);assert.match(shell, /Work with Flame/)
assert.match(shell, /Other workshop tools/)
assert.match(shell, /aria-expanded=\{showTools\} aria-controls=\{toolsId\}/)
assert.match(shell, /min-h-11[^"\n]+focus-visible:outline-ring/)
assert.match(shell, /\{showTools&&children\}/)
assert.ok(shell.indexOf('<PersonalFlame primary=')<shell.indexOf('{showTools&&children}'),'Flame precedes manual tools')
const models=read('lib/flame-model-board.ts')
assert.match(models,/role==='admin'\)return \['eight','echo','river'\]/)
assert.match(models,/return \['echo','river'\]/)
for(const [role,file,legacy] of [
  ['agent','app/(app)/agent/dashboard/page.tsx','AgentWorkplace'],
  ['bridger','app/(app)/bridger/dashboard/page.tsx','BridgerWorkplace'],
  ['admin','app/(app)/admin/dashboard/page.tsx','AdminWorkplace'],
  ['client','app/client/dashboard/page.tsx','DepartmentBuildings'],
]){
  const page=read(file)
  assert.ok(page.includes('<FlamePrimaryWorkspace role="'+role+'">'),role+' starts with the authorized conversation')
  assert.match(page,new RegExp('const '+legacy+'=dynamic\\('))
  assert.ok(page.indexOf('<'+legacy+' ')>page.indexOf('<FlamePrimaryWorkspace '),role+' keeps its original manual surface')
}
console.log('Flame leads all four signed-in departments; manual tools stay available and mount only on request')

const flameConsole=fs.readFileSync('components/personal-flame.tsx','utf8')
assert(flameConsole.includes("dashboard\\/?$/.test(pathname))return null"),'The app shell does not mount a second Flame launcher on a primary dashboard.')

require('./flame-river-board.cjs')
