import {eightReadOriginEvidence,eightReadSourceRehearsal,eightPassedSourceReceipt} from '@/lib/weave-laptop-worker'
import {readEightCommitEvidence} from '@/lib/eight-source-commit-evidence'
import {readEightReleasePreparation,readEightReleaseHandoff} from '@/lib/eight-release-preparation'
import {windowsReleaseGuidance} from '@/lib/flame-procedures'
import {eightStudyIntent} from '@/lib/eight-study-policy'
import {readEightStudyReply} from '@/lib/eight-study'
import {eightWorkshopGuide} from '@/lib/eight-workshop-directory'
import {eightCanonicalRead,eightReadFollowup,eightReadIntent,exactReleaseHandoffIntent} from '@/lib/eight-dialogue'
import {flameWebQuery,flameWebSearchReply} from '@/lib/flame-web-search'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { sql } from '@/lib/db'
import { recordToScroll } from '@/lib/eight'
import { safePublicWebRead } from '@/lib/eight-web'
import {flameOrdinaryReply,personalFlameNativeReply,nativeFlameClarification,type PersonalFlameMessage} from '@/lib/personal-flame'
import { requireWorkshopAuthorization } from '@/lib/workshop-auth'
import { readContinuityEvidence, readContinuitySource, publicResearchTopic, discoverResearch } from '@/lib/flame-institutional-intelligence'

async function toolGetSchema() {
  try {
    // A bounded metadata query instead of one database round trip per table.
    const rows=await sql`
      SELECT table_name,column_name,data_type,is_nullable
      FROM information_schema.columns WHERE table_schema='public'
      ORDER BY table_name,ordinal_position LIMIT 1501
    `
    const schema:Record<string,any[]>=Object.create(null)
    for(const row of rows.slice(0,1500)){
      const table=String(row.table_name)
      if(!schema[table])schema[table]=[]
      schema[table].push({column:row.column_name,type:row.data_type,nullable:row.is_nullable==='YES'})
    }
    return {schema,tableCount:Object.keys(schema).length,truncated:rows.length>1500}
  }catch{return {error:'Database metadata unavailable'}}
}

async function saveMessage(userId: string, role: 'user' | 'eight', content: string, codeBlocks?: any) {
  try {
    await sql`
      INSERT INTO eight_conversations (user_id, role, content, code_blocks)
      VALUES (${userId}::uuid, ${role}, ${content}, ${codeBlocks ? JSON.stringify(codeBlocks) : null})
    `
  } catch (err) {
    console.error('Failed to save Eight conversation message:', err)
  }
}

const privateResponse={'Cache-Control':'private, no-store'}
let eightHistorySchema:Promise<void>|undefined
function ensureEightHistory(){
  if(!eightHistorySchema)eightHistorySchema=(async()=>{
  // The installed owner-managed schema must not require runtime DDL authority.
  const [installed]=await sql`SELECT NOT EXISTS(SELECT 1 FROM (VALUES ('eight_conversations','user_id'),('eight_conversations','role'),('eight_conversations','content'),('eight_conversations','code_blocks'),('eight_conversations','created_at')) AS required(table_name,column_name)
    WHERE NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=pg_catalog.to_regclass('public.'||required.table_name)
        AND a.attname=required.column_name AND a.attnum>0 AND NOT a.attisdropped)) AS ready`
  if(installed?.ready===true)return

    await sql`CREATE TABLE IF NOT EXISTS eight_conversations (
      user_id uuid NOT NULL, role text NOT NULL, content text NOT NULL,
      code_blocks jsonb, created_at timestamptz NOT NULL DEFAULT NOW()
    )`
    await sql`CREATE INDEX IF NOT EXISTS eight_conversations_owner_time
      ON eight_conversations(user_id,created_at DESC)`
  })().catch(error=>{eightHistorySchema=undefined;throw error})
  return eightHistorySchema
}

// GET - load persisted conversation history for a user (memory across sessions)
export async function GET(request: NextRequest) {
  const authUser = await getAuthUser(request)
  if (!authUser || authUser.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403,headers:privateResponse })
  }
  const userId = authUser.id
  const workshop=await requireWorkshopAuthorization(request)
  if(!workshop.authorized||String(workshop.session.user.id)!==String(userId)){
    return NextResponse.json({history:[],operator:false},{headers:privateResponse})
  }
  if(request.nextUrl.searchParams.get('view')==='availability')
    return NextResponse.json({operator:true},{headers:privateResponse})
  try {
    await ensureEightHistory()
    const rows = await sql`
      SELECT role, content, code_blocks, created_at
      FROM eight_conversations
      WHERE user_id = ${userId}::uuid
      ORDER BY created_at DESC
      LIMIT 40
    `
    const history = (rows as any[]).reverse().map(r => ({
      role: r.role,
      content: r.content,
      codeBlocks: r.code_blocks || undefined,
      timestamp: r.created_at,
    }))
    return NextResponse.json({ history,operator:true },{headers:privateResponse})
  } catch (err) {
    console.error('Failed to load Eight conversation history:', err)
    return NextResponse.json({ error:'Eight history is unavailable.' },{status:503,headers:privateResponse})
  }
}

/** Native institutional commands require no language model or model API key.
 * External code synthesis remains a separately requested capability. */
async function nativeEight(command:string,actorId:string,history:PersonalFlameMessage[]):Promise<string>{
 const q=command.trim()
 try{
  if(/^(?:please )?(?:check|show|inspect) (?:the |our |company )?(?:computer|windows laptop|weave origin)(?: status| evidence| health)?[.!?]*$/i.test(q))return await eightReadOriginEvidence(actorId)
  if(/^(?:please )?(?:check|show|inspect) (?:the )?source rehearsal(?: status| receipt)?[.!?]*$/i.test(q))return await eightReadSourceRehearsal(actorId)
  const candidate=q.match(/^(?:please )?(?:check|verify) (?:the )?source commit ([a-f0-9]{40})[.!?]*$/i)
  if(candidate){
   const receipt=await eightPassedSourceReceipt(actorId)
   if(!receipt)return 'No passed source rehearsal receipt belongs to this appointed administrator. Complete the reviewed local rehearsal first.'
   return await readEightCommitEvidence(receipt,candidate[1].toLowerCase())
  }
  const releasePackage=q.match(/^(?:please )?(?:check|show|inspect) (?:the )?release (?:package|candidate|readiness)(?: ([a-f0-9]{40}))?[.!?]*$/i)
  if(releasePackage)return await readEightReleasePreparation(releasePackage[1]?.toLowerCase())
  if(eightStudyIntent(q))return await readEightStudyReply()
  if(/^(?:check|show|inspect) (?:the )?database schema[.!?]*$/i.test(q))return 'Database catalog evidence (not private records):\n'+JSON.stringify(await toolGetSchema(),null,2).slice(0,18000)
  const webRead=q.match(/^read public web:\s*(https?:\/\/\S{1,2000})$/i)
  if(webRead){const result=await safePublicWebRead(webRead[1]);return 'Public source evidence (verify independently):\n'+JSON.stringify(result,null,2).slice(0,18000)}
  const webQuery=flameWebQuery(q)
  if(webQuery!==null){try{return await flameWebSearchReply(actorId,webQuery)}catch(error){return error instanceof Error?error.message:'Web search unavailable.'}}
  const topic=publicResearchTopic(q)
  if(topic){
   const r=await discoverResearch(topic)
   return 'Research discovery: '+r.topic+'\n'+r.sources.map((x:{title:string;published?:number[]|null;url:string})=>x.title+' — '+(x.published?.join('-')||'date unavailable')+' — '+x.url).join('\n')+'\n'+r.limitations
  }
  if(/^(?:please )?(?:check|show|inspect|review) (?:the |our |company )?(?:release|deployment|production|system continuity)(?: status| evidence| health)?[.!?]*$/i.test(q)){
   const e=await readContinuityEvidence()
   return 'Active release: '+(e.activeRelease||'not reported')+'\nRelease worker: '+(e.workerOnline?'recent heartbeat':'no recent heartbeat')+'\n'+e.recentJobs.map((x:{action:unknown;status:unknown})=>x.action+': '+x.status).join('\n')+'\n'+e.limitations+'\nOpen /admin/release-workshop to inspect or authorize the next movement.'
  }
  const file=q.match(/^(?:please )?(?:read|show|inspect) (?:source|file) (\S{1,220})$/i)
  const dir=q.match(/^(?:please )?(?:list|show) (?:directory|files in) (\S{1,160})$/i)
  if(file||dir){
   const r=await readContinuitySource(actorId,(file||dir)![1],Boolean(dir))
   return 'Canonical GitHub evidence (not necessarily the deployed release):\n'+JSON.stringify(r,null,2).slice(0,18000)
  }
  if(/^(?:help|what can you do|who are you)[.!?]*$/i.test(q))
   return 'I am Eight, A Time’s native Weave Flame. I can inspect release evidence, read permitted canonical source, list directories and discover public research. Try check company operations, check production status, read source lib/company-flame.ts, list directory lib, web search: a public topic, or research: a public topic. Broader source generation is not commissioned; use the authorized Code Workshop to review manual source edits.'
  return windowsReleaseGuidance(q)??flameOrdinaryReply(q,'Eight')??personalFlameNativeReply(q,history,'admin')??nativeFlameClarification(q,'admin')
 }catch{return 'The native operation could not verify the requested evidence. Inspect the original workshop before acting; no change was confirmed.'}
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await getAuthUser(request)
    if (!authUser || authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403,headers:privateResponse })
    }

    const { command, conversationHistory, mode, approvedExternal, priorReadIntent } = await request.json()
    const userId = authUser.id

    if (typeof command !== 'string' || !command.trim() || command.length > 16000) {
      return NextResponse.json({ error: 'Command required' }, { status: 400 })
    }

    const assisted=mode==='assisted-draft'||/^advanced\s*:/i.test(command)||approvedExternal===true
    const guide=assisted?null:eightWorkshopGuide(command)
    if(guide)return NextResponse.json({...guide,mode:'native'},{headers:privateResponse})

    // Development and research conversations must not initiate financial movements.
    const workshop = await requireWorkshopAuthorization(request)
    if (!workshop.authorized || String(workshop.session.user.id) !== String(userId)) return NextResponse.json({error:'Appointed Code Workshop operator required'},{status:403})
    if(assisted)return NextResponse.json({error:'Weave’s own broader source generation is not commissioned yet. Use native Eight commands or the manual Code Workshop. No outside model was called.'},{status:503,headers:privateResponse})
    const handoff=exactReleaseHandoffIntent(command)
    if(handoff){
      if(!handoff.sha)return NextResponse.json({error:'Prepare one exact release handoff using: prepare release handoff <full 40-character main SHA>. Do not combine with approval or deployment.'},{status:400,headers:privateResponse})
      return NextResponse.json({mode:'native',...await readEightReleaseHandoff(handoff.sha)},{headers:privateResponse})
    }
    // A follow-up can only select an existing authorized read-only query.
    // Do not infer approvals or replay an action from conversational context.
    const nativeCommand=assisted?command:(eightReadFollowup(command,priorReadIntent)??eightCanonicalRead(command)??command)
    const readIntent=assisted?null:eightReadIntent(nativeCommand)
    if(!assisted&&/^(?:(?:please\s+)?(?:check|show|review|report|inspect) (?:the |our )?(?:(?:company|weave|a time) (?:operations|operating brief|revenue|income|sales pipeline)|operating brief|revenue pipeline)|how (?:is the company doing|can weave earn (?:more )?(?:income|revenue))|what should we (?:work on(?: today| next| now)?|do to increase revenue)|where should we work today)[.!?]*$/i.test(nativeCommand.trim())){
      const {readEightOperationsReply}=await import('@/lib/eight-operations-report')
      return NextResponse.json({mode:'native',readIntent:'operations',...await readEightOperationsReply()},{headers:privateResponse})
    }
    if(!assisted&&/^(?:please\s+)?(?:check|show|report) flame (?:provider income|usage|revenue)[.!?]*$/i.test(nativeCommand.trim())){
      const {getPool}=await import('@/lib/db'),{readFlameProviderRevenue,readFlameProviderActivities}=await import('@/lib/flame-provider-report')
      const [income,usage]=await Promise.all([readFlameProviderRevenue(getPool()).catch(()=>null),readFlameProviderActivities(getPool()).catch(()=>null)])
      const cents=(value:string)=>{const n=BigInt(value);return '$'+(n/BigInt(100)).toString()+'.'+String(n%BigInt(100)).padStart(2,'0')}
      const lines=[income?'Verified gross internal Flame settlement: '+cents(income.usd_cents)+' USD / '+income.amount_trx+' TRX across '+income.reconciled_purchases+' packs in the last 14 days. '+income.unmatched_purchases+' unmatched purchase records require reconciliation. '+income.month+' (UTC+01:00): '+cents(income.month_usd_cents)+' USD / '+income.month_trx+' TRX.':'Settlement evidence unavailable; it is not zero income.',
        usage?'Metered activities: '+(usage.length?usage.map(a=>a.activity.replaceAll('_',' ')+': '+a.units_used+' units used, '+a.units_released+' returned, '+a.units_reserved+' reserved').join('; '):'none recorded')+'.':'Usage evidence unavailable.','This is recorded internal settlement, not profit or external cash. No records changed. Open Flame Provider for the full report.']
      return NextResponse.json({mode:'native',readIntent:'provider',message:lines.join('\n')},{headers:privateResponse})
    }
    if(!assisted&&/^(?:please\s+)?(?:check|show|report|inspect) (?:the )?(?:weave )?security guard[.!?]*$/i.test(command.trim())){
      const {readSecurityGuard}=await import('@/lib/security-guard-server')
      const checks=await readSecurityGuard()
      const lines=checks.map(c=>c.label+': '+(c.status==='clear'?'no signal in this check':c.status==='attention'?'review needed':'not verified')+'. '+c.detail)
      return NextResponse.json({mode:'native',message:[...lines,'This is a limited security observation, not clearance. No accounts or records changed. Open Security Guard in A Time to review the results.'].join('\n')},{headers:privateResponse})
    }
    if(!assisted&&/^(?:please\s+)?(?:(?:post|publish|prepare)(?:\s+(?:a|an|the))?(?:\s+(?:physical|online|agent|bridger|hope|stability))?\s+jobs?|jobs? publishing)(?:\s+for\s+(?:agents?|bridgers?)(?:\s+and\s+(?:agents?|bridgers?))?)?[.!?]*$/i.test(command.trim())){
      const kind=/\b(agents?|physical|stability)\b/i.test(command)?'agent':'bridger'
      return NextResponse.json({mode:'native',message:'Choose the work lane and enter the job details. I will show the exact terms before you confirm posting.',jobPublishing:kind},{headers:privateResponse})
    }
    await ensureEightHistory()

    const messages: Array<{ role: string; content: string }> = []
    if (!assisted && conversationHistory && Array.isArray(conversationHistory)) {
      for (const msg of conversationHistory.slice(-10)) {
        if(!msg||typeof msg.content!=='string'||!['user','eight'].includes(msg.role))continue
        messages.push({
          role: msg.role === 'eight' ? 'assistant' : 'user',
          content: msg.content.slice(0,8000),
        })
      }
    }
    messages.push({ role: 'user', content: command })

    if (userId) {
      await saveMessage(userId, 'user', command)
    }

    // Cross-session memory: if the client didn't supply much history (e.g. a
    // fresh page load), pull recent turns from the DB so EIGHT still has context.
    if (!assisted && userId && messages.length <= 1) {
      try {
        const priorRows = await sql`
          SELECT role, content FROM eight_conversations
          WHERE user_id = ${userId}::uuid
          ORDER BY created_at DESC
          LIMIT 20
        `
        const prior = (priorRows as any[]).reverse().map(r => ({
          role: r.role === 'eight' ? 'assistant' : 'user',
          content: String(r.content||'').slice(0,8000),
        }))
        messages.unshift(...prior.filter(p => p.content !== command))
      } catch (err) {
        console.error('Failed to load prior EIGHT context:', err)
      }
    }

    const nativeHistory:PersonalFlameMessage[]=messages.slice(0,-1).map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.content,mode:'native'}))
    const text = await nativeEight(nativeCommand,String(userId),nativeHistory)

    const codeBlocks: Array<{
      id: string
      type: string
      filename: string
      language: string
      code: string
      description: string
    }> = []

    let cleanedText = text
    const metaCodeRegex = /```(\w+)::([^:]+)::(\w+)\n([\s\S]*?)```/g
    let match

    while ((match = metaCodeRegex.exec(text)) !== null) {
      const [fullMatch, language, filename, type, code] = match
      codeBlocks.push({
        id: `block-${codeBlocks.length}`,
        type: type || 'file',
        filename: filename || 'untitled',
        language: language || 'typescript',
        code: code.trim(),
        description: `Generated ${type}`,
      })
      cleanedText = cleanedText.replace(fullMatch, `[Code: ${filename}]`)
    }

    const standardCodeRegex = /```(\w+)?\n([\s\S]*?)```/g
    while ((match = standardCodeRegex.exec(text)) !== null) {
      const [fullMatch, language, code] = match
      if (!codeBlocks.some(b => b.code === code.trim())) {
        codeBlocks.push({
          id: `block-${codeBlocks.length}`,
          type: 'snippet',
          filename: `snippet-${codeBlocks.length}.${language || 'txt'}`,
          language: language || 'text',
          code: code.trim(),
          description: 'Code snippet',
        })
      }
    }

    if (userId) {
      await saveMessage(userId, 'eight', cleanedText, codeBlocks)
      await recordToScroll({
        sovereign_id: userId,
        source: 'api-eight-dev',
        authority: 'Sovereign',
        movement: command,
        result: cleanedText
      })
    }

    return NextResponse.json({
      message: cleanedText,
      mode:'native',
      readIntent,
      codeBlocks,
      cost: 0,
      paid: true,
      free: true,
    },{headers:privateResponse})
  } catch (error) {
    console.error('Eight dev error:', error)
    return NextResponse.json({
      error: 'Eight could not confirm this request.'
    }, { status: 503,headers:privateResponse })
  }
}
