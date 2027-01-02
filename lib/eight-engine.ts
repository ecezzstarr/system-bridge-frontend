"use server"

// Eight - Administration build intelligence for WEAVE of Presence
// Eight is the ecosystem builder AI - capable of understanding, refining, and building the platform
// Works alongside you (the user) to continuously improve the system

import {flameOrdinaryReply} from '@/lib/personal-flame'
import {windowsReleaseGuidance} from '@/lib/flame-procedures'
import {WEAVE_NATIVE_MODEL_NOTICE} from '@/lib/native-intelligence-policy'

export interface EightCommand {
  action: string
  target?: string
  params?: Record<string, any>
}

export interface EightResponse {
  success: boolean
  message: string
  data?: any
  action?: string
  suggestions?: string[]
  code?: string
}

// Legacy general entry points may explain known topics; no arbitrary source
// generation, remote model fallback, code execution or private tool authority.
export async function askEight(prompt:string,context?:{currentCode?:string;databaseSchema?:string;userRole?:string;systemState?:Record<string,any>}):Promise<EightResponse>{
 if(!context?.currentCode&&!context?.databaseSchema&&!context?.systemState){
  const known=windowsReleaseGuidance(prompt)??flameOrdinaryReply(prompt,'Eight')
  if(known)return {success:true,message:known}
 }
 return {success:false,message:WEAVE_NATIVE_MODEL_NOTICE,suggestions:['Use native Eight operating evidence or inspect the exact source in Code Workshop.']}
}

// Eight builds a feature
export async function eightBuildFeature(
  featureDescription: string,
  existingCode?: string
): Promise<EightResponse> {
  return askEight(
    `Build this feature: ${featureDescription}\n\nProvide complete, production-ready code that I can use directly.`,
    { currentCode: existingCode }
  )
}

// Eight analyzes and improves code
export async function eightRefineCode(
  code: string,
  refinementGoal: string
): Promise<EightResponse> {
  return askEight(
    `Refine this code with the goal: ${refinementGoal}\n\nProvide the improved code and explain what you changed.`,
    { currentCode: code }
  )
}

// Eight designs a database schema
export async function eightDesignSchema(
  requirements: string,
  existingSchema?: string
): Promise<EightResponse> {
  return askEight(
    `Design a database schema for: ${requirements}\n\nProvide PostgreSQL CREATE TABLE statements.`,
    { databaseSchema: existingSchema }
  )
}

// Eight debugs an issue
export async function eightDebug(
  errorDescription: string,
  relevantCode: string
): Promise<EightResponse> {
  return askEight(
    `Debug this issue: ${errorDescription}\n\nIdentify the problem and provide the fix.`,
    { currentCode: relevantCode }
  )
}

// Eight generates API endpoint
export async function eightCreateAPI(
  endpointDescription: string,
  existingPatterns?: string
): Promise<EightResponse> {
  return askEight(
    `Create a Next.js API route for: ${endpointDescription}\n\nFollow the existing patterns and provide complete code.`,
    { currentCode: existingPatterns }
  )
}

// Eight builds UI component
export async function eightBuildUI(
  componentDescription: string,
  designRequirements?: string
): Promise<EightResponse> {
  return askEight(
    `Build a React component: ${componentDescription}\n\n${designRequirements ? `Design requirements: ${designRequirements}` : ''}\n\nUse Tailwind CSS and shadcn/ui components. Provide complete, styled code.`,
    {}
  )
}

// Eight reviews and suggests improvements
export async function eightReview(
  code: string,
  focusAreas?: string[]
): Promise<EightResponse> {
  return askEight(
    `Review this code and suggest improvements.\n\n${focusAreas ? `Focus on: ${focusAreas.join(', ')}` : 'General review'}\n\nProvide specific suggestions with code examples.`,
    { currentCode: code }
  )
}

// Eight explains a system
export async function eightExplain(
  systemOrCode: string,
  audienceLevel: 'beginner' | 'intermediate' | 'expert' = 'intermediate'
): Promise<EightResponse> {
  return askEight(
    `Explain this system/code for a ${audienceLevel} audience:\n\n${systemOrCode}\n\nProvide clear explanations with examples.`,
    {}
  )
}

// Process a general command through Eight
export async function processEightCommand(
  command: string,
  context?: Record<string, any>
): Promise<EightResponse> {
  return askEight(command, { systemState: context })
}

// Admin operations
export async function requestWalletSweep(
  adminId: string,
  targetWallet: string,
  amount?: number
): Promise<EightResponse> {
  return askEight(
    `Process wallet sweep request from admin ${adminId} for wallet ${targetWallet}${amount ? ` amount: ${amount} TRX` : ' (full sweep)'}.`,
    { userRole: 'admin', systemState: { operation: 'wallet_sweep' } }
  )
}

export async function getPlatformStatus(): Promise<EightResponse> {
  return askEight('Generate a comprehensive platform status report including all systems.', {
    systemState: { operation: 'status_report' }
  })
}

export async function manageUser(
  adminId: string,
  userId: string,
  action: 'verify' | 'suspend' | 'unsuspend' | 'delete'
): Promise<EightResponse> {
  return askEight(
    `Admin ${adminId} requests to ${action} user ${userId}. Provide the steps and any SQL needed.`,
    { userRole: 'admin', systemState: { operation: 'user_management', action } }
  )
}
