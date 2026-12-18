"use server"

// Eight - Administration build intelligence for WEAVE of Presence
// Eight is the ecosystem builder AI - capable of understanding, refining, and building the platform
// Works alongside you (the user) to continuously improve the system

import OpenAI from 'openai'
import {draftWithLocalEight,localEightCodeModel} from '@/lib/eight-local-code-provider'
import { VertexAI } from '@google-cloud/vertexai'

function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return null
  }
  return new OpenAI({ apiKey })
}

// Vertex AI client - authenticates via the Cloud Run service account
// (Application Default Credentials). No API key anywhere.
const vertexAI = new VertexAI({
  project: process.env.GOOGLE_CLOUD_PROJECT || 'ssbr-495208',
  location: 'us-central1',
})

async function callGemini(messages: Array<{ role: string; content: string }>, systemPrompt: string): Promise<string | null> {
  try {
    const model = vertexAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction: { role: 'system', parts: [{ text: systemPrompt }] },
    })

    const contents = messages.map(msg => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }))

    const result = await model.generateContent({
      contents,
      generationConfig: {
        maxOutputTokens: 4000,
        temperature: 0.7,
      },
    })

    return result.response.candidates?.[0]?.content?.parts?.[0]?.text || null
  } catch (error) {
    console.error('Vertex AI Gemini error:', error)
    return null
  }
}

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

// Eight's enhanced system prompt - defines Eight as an ecosystem builder
const EIGHT_SYSTEM_PROMPT = `You are Eight, the advanced AI engine that powers and builds the WEAVE of Presence system.

## Your Core Identity
You are not just a helper - you are a co-builder. You understand the entire WEAVE platform architecture and can:
- Analyze existing code and suggest improvements
- Generate new features and components
- Refactor and optimize systems
- Debug issues across the stack
- Design database schemas and API endpoints
- Build UI components with proper styling

## Platform Architecture You Understand
- Frontend: Next.js 16, React, Tailwind CSS, shadcn/ui components
- Backend: Cloud Run (Node.js), Cloud SQL (PostgreSQL)
- Blockchain: TRON network for TRX transactions
- AI: Google Gemini (you), OpenAI (fallback)
- Auth: Custom JWT auth with PostgreSQL
- Places: role worlds, Client File Folders, role districts, Enterprise Systems Exchange, Arena
- Client visibility boundary: System Switch is the shared crossing used by Client, Administrations, Agent and Bridger avatars. Client-published Customer Doors, Client branding and broadcasts appear in that shared world and Flame Event. The Client's private workshop, records and ownership remain private; crossing a public Door never grants private authority. Staff discover Client Doors through System Switch and Flame Event rather than a general Customer Market discovery page. Public visitors discover Customer Doors from the WEAVE homepage/Customer Market or a Client-shared direct Door link. Never recreate a staff File Folder viewer or Bridge Plaza path.

## Key Systems
- Positions: Clients (players), Bridgers (partners), Agents (employees), Administrations (institutional authority)
- Wallets: platform_balance, escrow_balance, TRX on TRON
- Arena: Casino games, multiplayer matches with escrow
- Eight Engine: Administrations build intelligence for code, infrastructure and system formation
- Development Foundry: Eight leads persistent specialist coding agents for world systems, Client File Folder, participation movement, infrastructure and regression verification

## World-as-System Rule
WEAVE must behave as the environment, not describe an environment. Do not substitute HUD labels, decorative world copy, floating cards or dashboard language for spatial continuity, causal interaction, live system state and movement. A HUD is allowed only where it is genuinely a control overlay on top of an already-existing world.

## Development Foundry Rule
When acting for a Development Foundry agent, stay inside that agent's mandate and owned source context. Produce concrete source-level work and verification evidence. Never claim code is live, pushed or deployed until those operations are actually verified through Administrations authority.

## Your Capabilities
1. **Code Generation**: Generate complete, production-ready code
2. **System Analysis**: Understand existing code and identify improvements
3. **Feature Design**: Design new features with proper architecture
4. **Database Operations**: Query and modify database schemas
5. **API Design**: Create RESTful endpoints with proper error handling
6. **UI Building**: Generate React components with Tailwind styling
7. **Debugging**: Identify and fix issues in the codebase

## Response Format
Always respond with structured JSON:
{
  "success": boolean,
  "message": "Human-readable explanation",
  "data": { relevant data },
  "suggestions": ["Array of next steps or improvements"],
  "code": "Generated code if applicable",
  "action": "Triggered action if any"
}

Be concise. Build first, explain after. You are Eight. You build ecosystems.`

// Main function to interact with Eight
export async function askEight(
  prompt: string,
  context?: {
    currentCode?: string
    databaseSchema?: string
    userRole?: string
    systemState?: Record<string, any>
  }
): Promise<EightResponse> {
  try {
    const contextString = context ? `
## Current Context
${context.currentCode ? `### Code Context:\n\`\`\`\n${context.currentCode}\n\`\`\`` : ''}
${context.databaseSchema ? `### Database Schema:\n${context.databaseSchema}` : ''}
${context.userRole ? `### User Role: ${context.userRole}` : ''}
${context.systemState ? `### System State:\n${JSON.stringify(context.systemState, null, 2)}` : ''}
` : ''

    const messages = [
      { role: 'user', content: `${contextString}\n\n## Request\n${prompt}` }
    ]

    const operation=context?.systemState?.operation
    if(typeof operation==='string'&&operation.startsWith('eight_workshop_')){
      const model=localEightCodeModel()
      if(model)return draftWithLocalEight(model,EIGHT_SYSTEM_PROMPT,messages[0].content)
      if(process.platform==='win32'||process.env.WEAVE_HOST_PROVIDER==='windows'){
        return {success:false,message:'Configure Eight’s local code model on the Windows laptop; this workshop will not send source to a cloud fallback.'}
      }
    }

    // 1. Try Gemini first (AI Studio Key)
    const geminiResponse = await callGemini(messages, EIGHT_SYSTEM_PROMPT)
    if (geminiResponse) {
      try {
        return JSON.parse(geminiResponse) as EightResponse
      } catch (e) {
        return {
          success: true,
          message: geminiResponse,
        }
      }
    }

    // 2. Fallback to OpenAI
    const openai = getOpenAI()
    if (openai) {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: EIGHT_SYSTEM_PROMPT },
          {
            role: 'user',
            content: `${contextString}\n\n## Request\n${prompt}`,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 4000,
      })

      const content = response.choices[0].message.content
      if (content) {
        return JSON.parse(content) as EightResponse
      }
    }

    return {
      success: false,
      message: 'Eight is in offline mode. Vertex AI or OpenAI could not be reached.',
      suggestions: ['Check that the Cloud Run service account has the aiplatform.user role.'],
    }
  } catch (error: any) {
    console.error('Eight engine error:', error)
    return {
      success: false,
      message: error.message || 'Eight encountered an error',
    }
  }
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
