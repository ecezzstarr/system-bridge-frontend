"use server"

export interface EchoActivityRow {
  id: number
  source: string
  activity_type: string
  content: string | null
  metadata: Record<string, unknown>
  occurred_at: string
}

export type EvidenceType = 'fact' | 'inference' | 'hypothesis' | 'opinion' | 'unknown'
export type ConfidenceLabel = 'high' | 'medium' | 'low'

export interface EchoInsightResult {
  summary: string
  category?: string
  reasoning?: string
  recommendedAction?: string
  evidenceType?: EvidenceType
  confidence?: number
  confidenceLabel?: ConfidenceLabel
  evidenceIds?: number[]
}

/** Aggregate only the verified account-owned activity rows. No private
 * content/metadata is sent to another service or interpreted as a prediction. */
export async function runEchoAnalysis(activity:EchoActivityRow[],role?:string):Promise<EchoInsightResult[]>{
 const records=activity.slice(0,300).filter(row=>Number.isSafeInteger(Number(row.id))&&Number(row.id)>0)
 const ids=[...new Set(records.map(r=>Number(r.id)))]
 if(!ids.length)return []
 const next:Record<string,string>={
  admin:'Review the actual company operating brief before authorizing work.',
  agent:'Review your recorded stock, assignments and settlement evidence.',
  bridger:'Review recorded connections and actual consent before any further outreach.',
  client:'Review the active File Folder and actual Customer Door records.',
  legion:'Review the work assigned by your Client.',
 }
 return [{summary:ids.length+' recorded activities were available for this local review.',category:'recorded_activity',
  reasoning:'The count is based on distinct stored activity references, not inferred performance, intentions or earnings.',
  recommendedAction:next[role||'']??'Review the relevant authorized workspace.',evidenceType:'fact',evidenceIds:ids}]
}

export type EchoSalesCandidate = {
  key: string
  channel: 'email' | 'whatsapp' | 'admin' | 'bridger'
  stage: string
  ownerRole: 'admin' | 'bridger'
  ownerId?: string | null
  targetRef?: string | null
  ageHours?: number | null
  evidence: string
}

export type EchoSalesAction = {
  key: string
  priority: 'urgent' | 'high' | 'normal'
  channel: 'email' | 'whatsapp' | 'admin' | 'bridger'
  actionType: 'follow_up' | 'respond' | 'verify_purchase' | 'reengage' | 'review'
  ownerRole: 'admin' | 'bridger'
  ownerId?: string | null
  targetRef?: string | null
  reason: string
  instruction: string
}

export type EchoSalesCoordination = {
  summary: string
  actions: EchoSalesAction[]
}

// Retired name kept for compatibility; the company sales manager uses the
// verified native coordination implementation directly.
export async function runEchoSalesCoordination(input:{weeklyTarget:number;confirmedSales:number;remainingSales:number;daysRemaining:number;metrics:Record<string,unknown>;candidates:EchoSalesCandidate[]}):Promise<EchoSalesCoordination>{
 const {runEchoSalesCoordination:native}=await import('@/lib/native-file-folder-sales')
 return native(input)
}
