import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('Eight institutional tools require appointed workshop authority',()=>{
 const source=readFileSync('app/api/eight/dev/route.ts','utf8')
 assert.ok(source.includes('requireWorkshopAuthorization(request)'))
 assert.ok(source.includes('await nativeEight(nativeCommand,String(userId),nativeHistory)'))
 assert.ok(source.includes('const topic=publicResearchTopic(q)'))
 assert.ok(!source.includes('checkAutoSweep'))
})

test('Institutional module cannot promote or deploy code and uses fixed research index',()=>{
 const source=readFileSync('lib/flame-institutional-intelligence.ts','utf8')
 assert.ok(source.includes("branch:'main'"))
 assert.ok(source.includes('https://api.crossref.org/works'))
 assert.ok(source.includes("redirect:'error'"))
 assert.ok(!source.includes('commitWorkshopFile'))
 assert.ok(!source.includes('requestReleaseJob'))
})

import {safePublicWebRead} from '../lib/eight-web'

test('web reader refuses private and special-use destinations before a network connection',async()=>{
 for(const url of [
  'http://127.0.0.1/','http://10.1.2.3/','http://169.254.169.254/',
  'http://192.168.0.1/','http://[::1]/','http://[::ffff:7f00:1]/',
  'http://[fc00::1]/','http://[2001:db8::1]/','http://[2002::1]/',
  'https://example.com:8443/','https://user:pass@example.com/','file:///etc/passwd',
 ]) await assert.rejects(safePublicWebRead(url))
})

test('legacy privileged service is disabled and release authorization checks security',()=>{
 const old=readFileSync('eight-core/server.ts','utf8')
 assert.ok(old.includes('res.status(410)')&&!old.includes('app.post('))
 assert.ok(!readFileSync('eight-core/deploy.sh','utf8').includes(' --allow-unauthenticated'))
 const release=readFileSync('lib/weave-github-release.ts','utf8')
 assert.ok(release.includes("releaseSecurityCheck(candidate.sha,'main')"))
 assert.ok(release.includes("releaseSecurityCheck(head,'pull_request')"))
 const dev=readFileSync('app/api/eight/dev/route.ts','utf8')
 assert.ok(!dev.includes('run_select_query'))
 assert.ok(!dev.includes("from 'fs/promises'"))
})

test('Eight uses only native runtime and refuses old advanced assistance',()=>{
 const source=readFileSync('app/api/eight/dev/route.ts','utf8')
 assert.ok(source.includes('await nativeEight(nativeCommand,String(userId),nativeHistory)'))
 assert.ok(!source.includes('runToolLoop')&&!source.includes('VertexAI')&&source.includes('if(assisted)return NextResponse.json'))
 assert.ok(source.includes('await discoverResearch(topic)'))
 assert.ok(source.includes('await readContinuityEvidence()'))
})

import {eightWorkshopGuide,EIGHT_WORKSHOPS} from '../lib/eight-workshop-directory'
test('Eight guides administrators to registered workshops without accepting arbitrary URLs or privileged operations',()=>{
 for(const entry of EIGHT_WORKSHOPS)assert.equal(eightWorkshopGuide('open '+entry.label)?.navigate,entry.href)
 for(const command of ['open https://example.invalid','open /admin/code-workshop','advanced: inspect source','deploy latest','check production status','open ../../','please approve a loan'])assert.equal(eightWorkshopGuide(command),null)
 assert.equal(eightWorkshopGuide('build a flame')?.navigate,undefined)
 const route=readFileSync('app/api/eight/dev/route.ts','utf8')
 const post=route.slice(route.indexOf('export async function POST'))
 assert.ok(post.indexOf("authUser.role !== 'admin'")<post.indexOf('eightWorkshopGuide(command)'))
 assert.ok(post.indexOf('requireWorkshopAuthorization(request)')<post.indexOf('await nativeEight'))
})

import {flameHumanContactIntent,flameHumanContacts} from '../lib/flame-human-contact'
test('Flame human contact resolves only to approved role channels without sending content',()=>{
 assert.equal(flameHumanContactIntent('agent','Can I speak with A Time?')?.thread?.endpoint,'/api/company-guidance')
 assert.equal(flameHumanContactIntent('client','Talk to Administrations')?.thread?.endpoint,'/api/client/messages')
 assert.equal(flameHumanContactIntent('agent','Talk to Hope')?.href,'/communications?tab=bridgers')
 assert.equal(flameHumanContactIntent('bridger','Talk to Stability')?.href,'/communications?tab=agents')
 assert.equal(flameHumanContactIntent('bridger','Talk to Dream Lovely')?.href,'/communications?tab=clients')
 assert.equal(flameHumanContactIntent('client','Talk to Hope')?.thread?.position,'bridger')
 assert.equal(flameHumanContactIntent('client','Talk to Stability'),null)
 assert.equal(flameHumanContactIntent('agent','Talk to A Time: send my chat'),undefined)
 assert.equal(flameHumanContacts('visitor').length,0)
 assert.equal(flameHumanContacts('admin').length,0)
 const component=readFileSync('components/flame-human-contact.tsx','utf8')
 assert.ok(component.includes('JSON.stringify({position,content})'))
 assert.ok(!component.includes('/api/personal-flame'))
})
