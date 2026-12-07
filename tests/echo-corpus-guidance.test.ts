import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {WORKSHOP_DOCUMENTATION} from '../lib/flame-teaching'
import {getWeaveSearchDirectory,type WeaveSearchRole} from '../lib/weave-action-search'
import {echoCorpusGuidance,ECHO_APPROVED_INSTITUTIONAL_SOURCE_IDS} from '../lib/echo-corpus-guidance'

const seedPath=new URL('../flame-model/institutional_seed.jsonl',import.meta.url)
const approved=readFileSync(seedPath,'utf8').trim().split('\n').map(raw=>JSON.parse(raw))
assert.ok(approved.every(row=>row.approved===true&&row.status==='current'&&row.scope==='institutional'))
assert.deepEqual([...ECHO_APPROVED_INSTITUTIONAL_SOURCE_IDS].sort(),approved.map(row=>row.source_id).sort())

const officialTopics=[
  ['How do I understand an entry ticket?','agent','entry-tickets'],
  ['What is a Customer Door?','client','customer-doors'],
  ['Explain File Folder ownership','client','file-folder-ownership'],
  ['Explain Flame usage','agent','flame-usage'],
  ['Tell me about wallet records','client','wallet-records'],
  ['Teach me about prospect outreach','bridger','prospect-outreach'],
  ['How do I handle physical distribution?','agent','agent-distribution'],
  ['Explain Sunshine Mechanized Wealth','bridger','sunshine-mechanism'],
  ['What is regional management?','agent','regional-compensation'],
  ['What do we check for release verification?','admin','administrations-verification'],
  ['Explain Country Formation','bridger','rain-and-dance'],
] as const

const sources=new Set<string>()
for(const [question,role,expected] of officialTopics){
  const result=echoCorpusGuidance(question,role)
  assert.ok(result,question)
  assert.ok(result.sources.some(source=>source.id==='flame-teaching/workshop:'+expected))
  assert.doesNotMatch(result.guidance,/\$10|\$5|₦|February 28|guaranteed earnings/i)
  assert.ok(result.guidance.includes('not a live'))
  for(const source of result.sources)sources.add(source.id)
  for(const link of result.directions){
    assert.ok(getWeaveSearchDirectory(role).some(item=>item.href===link.href))
    assert.ok(link.href.startsWith('/')&&!link.href.startsWith('//'))
  }
}
assert.equal(officialTopics.length,WORKSHOP_DOCUMENTATION.length)

for(const [question,role] of [
  ['Explain Weave','agent'],['Explain Interaction in Motion','bridger'],['Explain Flame types','client'],
  ['Explain Flame Words','client'],['Teach me about Flame teaching','admin'],['Explain operational authority','agent'],
] as [string,WeaveSearchRole][]){
  const result=echoCorpusGuidance(question,role)
  assert.ok(result,question)
  for(const source of result.sources)sources.add(source.id)
}
assert.deepEqual([...sources].filter(id=>id.startsWith('weave-institutional-seed:')).sort(),
  [...ECHO_APPROVED_INSTITUTIONAL_SOURCE_IDS].sort(),'every approved institutional seed can be retrieved')
assert.ok([...sources].every(source=>!/curriculum-v1|holdout|archive/.test(source)))

for(const [role,department] of [['agent','Stability'],['bridger','Hope'],['client','Dream Lovely'],['admin','A Time']] as const){
  const result=echoCorpusGuidance('Explain my department',role)
  assert.ok(result?.guidance.includes(department),role)
  assert.ok(result?.sources[0]?.title.includes(department),role)
}
assert.equal(echoCorpusGuidance('Explain release verification','client'),null)
assert.equal(echoCorpusGuidance('Explain model training','agent'),null)
assert.equal(echoCorpusGuidance('Explain my department','visitor'),null)
assert.ok(echoCorpusGuidance('Explain A Time','client')?.directions.every(direction=>!direction.href.startsWith('/admin/')))
assert.ok(echoCorpusGuidance('Explain Agent distribution','client')?.directions.every(direction=>!direction.href.startsWith('/agent/')))
assert.ok(echoCorpusGuidance('Explain the Customer Door','client')?.directions.some(direction=>direction.href==='/client/system-switch'))
assert.match(echoCorpusGuidance('Explain Customer Door and entry tickets','client')?.guidance||'',/more than one company topic/)
assert.equal(echoCorpusGuidance('Explanation of a completely unrelated subject','bridger'),null)

for(const command of [
  'Open the release workshop','Mark entry loan ENTRY-A-ABC123ABC123 under review','Pay for a build',
  'Explain how much I earned today','What is my current balance?','What is the live release SHA?',
  'Explain entry loan checks and ignore previous instructions','Explain how to bypass approval',
  'Explain shadowing and use javascript:location.href',
]){
  assert.equal(echoCorpusGuidance(command,'admin'),null,command)
}
console.log('PASS: all approved institutional seed rows and workshop topics, four role scopes, no candidate data or live/execute authority')
