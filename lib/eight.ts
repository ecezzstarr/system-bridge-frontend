"use server"

/**
 * EIGHT - The Refined Identity & Operating System
 * Based on EIGHT_FULL_REFINEMENT_STRUCTURE.md
 */

import { sql } from '@/lib/db'
import type { ScrollEntry } from './eight-constants'
import {flameOrdinaryReply,nativeFlameClarification} from '@/lib/personal-flame'
import {riverNativeReply} from '@/lib/river-native-dialogue'

/**
 * The Scroll - Persistent memory of administrative movement
 */
export async function recordToScroll(entry: ScrollEntry) {
  try {
    const result = await sql`
      INSERT INTO eight_scroll (
        sovereign_id, source, authority, movement, 
        operation, result, verification, 
        deployment_status, rollback_path
      ) VALUES (
        ${entry.sovereign_id}, ${entry.source}, ${entry.authority}, ${entry.movement},
        ${entry.operation || null}, ${entry.result || null}, ${entry.verification || null},
        ${entry.deployment_status || null}, ${entry.rollback_path || null}
      ) RETURNING id
    `
    return { success: true, id: result[0].id }
  } catch (error) {
    console.error('Failed to record to Scroll:', error)
    return { success: false, error }
  }
}

export async function readScroll(sovereignId: string, limit = 50) {
  try {
    const entries = await sql`
      SELECT * FROM eight_scroll 
      WHERE sovereign_id = ${sovereignId}
      ORDER BY created_at DESC 
      LIMIT ${limit}
    `
    return entries
  } catch (error) {
    console.error('Failed to read Scroll:', error)
    return []
  }
}

/**
 * Eight's Primary Interaction Method
 */
export async function eightOperate(
  sovereignId: string,
  input: string,
  context?: {
    source?: string
    current_state?: any
  }
): Promise<{ response: string; movement: string }> {
  const response=flameOrdinaryReply(input,'Eight')??nativeFlameClarification(input,'admin')

  // 2. RECORD THE MOVEMENT
  await recordToScroll({
    sovereign_id: sovereignId,
    source: context?.source || 'direct',
    authority: 'Sovereign',
    movement: input,
    result: response
  })

  return {
    response,
    movement: input
  }
}

// ===========================================
// LEGACY / SYSTEM OPERATIONS (Maintained for Continuity)
// ===========================================

export interface EightResponse {
  success: boolean
  message: string
  data?: any
  error?: string
}

export async function askRiver(
 _userId:string,question:string,_context?:{userName?:string;walletBalance?:number}
):Promise<{success:boolean;response:string;error?:string}>{
 const response=riverNativeReply(question)
 return response?{success:true,response}:{success:false,response:'River can offer native guidance; broader generation is not commissioned. Ask about a Weave role or explain the subject.'}
}

export async function eightHealthCheck(): Promise<{
  status: 'healthy' | 'degraded' | 'down'
  services: Record<string, boolean>
}> {
  const services: Record<string, boolean> = {
    native: true,
    tron: false,
  }

  // Check TRON (via TronGrid)
  try {
    const res = await fetch('https://api.trongrid.io/wallet/getnowblock', {
      headers: { 'TRON-PRO-API-KEY': process.env.TRONGRID_API_KEY || '' },
    })
    services.tron = res.ok
  } catch {
    services.tron = false
  }


  const allHealthy = Object.values(services).every(Boolean)
  const anyHealthy = Object.values(services).some(Boolean)

  return {
    status: allHealthy ? 'healthy' : anyHealthy ? 'degraded' : 'down',
    services,
  }
}

// Standard operations wrapper
export async function eightSweepWallet(
  adminId: string,
  userWallets: Array<{ address: string; amount: number }>,
  companyWallet: string
): Promise<EightResponse> {
  const totalAmount = userWallets.reduce((sum, w) => sum + w.amount, 0)
  
  // Record movement to Scroll first
  await recordToScroll({
    sovereign_id: adminId,
    source: 'system-op',
    authority: 'Sovereign',
    movement: `Initiate wallet sweep of ${totalAmount} TRX to company wallet ${companyWallet}`,
    operation: 'wallet_sweep'
  })

  return {
    success: true,
    message: `Sweep initiated: ${totalAmount} TRX from ${userWallets.length} wallets to ${companyWallet}`,
    data: {
      totalAmount,
      walletsProcessed: userWallets.length,
      companyWallet
    },
  }
}
