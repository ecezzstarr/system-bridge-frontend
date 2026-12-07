import type { NextRequest } from 'next/server'
import type { PoolClient } from 'pg'
import { getAuthUser } from '@/lib/auth-api'
import { createHopeDistributionDraft, ensureWeaveDistributionSchema } from '@/lib/weave-distribution'

export type EchoHopeDraftProposal = { title: string; body: string }
type Review = { text: string; proposal: EchoHopeDraftProposal | null }
type Outcome = { text: string; performed: boolean; sourceId?: string; nextStep?: string }
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

function validDraft(value: unknown): value is EchoHopeDraftProposal {
  if (!value || typeof value !== 'object') return false
  const { title, body } = value as Partial<EchoHopeDraftProposal>
  return typeof title === 'string' && title === title.trim() && title.length > 0 && title.length <= 180 &&
    !CONTROL.test(title) && !/[\r\n\t]/.test(title) &&
    typeof body === 'string' && body === body.trim() && body.length > 0 && body.length <= 2000 && !CONTROL.test(body)
}

export function echoHopeOperationIntent(message: string): EchoHopeDraftProposal | null {
  const match = /^(?:save|create) (?:a |an )?(?:hope )?(?:social draft|social post draft) titled ([^:\r\n]+):\s*([\s\S]+)$/i.exec(message.trim())
  if (!match) return null
  const title = match[1].trim().replace(/^"(.+)"$|^“(.+)”$/u, (_whole, plain, curly) => (plain ?? curly).trim())
  const proposal = { title, body: match[2].trim() }
  return validDraft(proposal) ? proposal : null
}

export async function prepareEchoHopeOperation() {
  await ensureWeaveDistributionSchema()
}

export async function reviewEchoHopeOperation(request: NextRequest, userId: string, intent: unknown): Promise<Review> {
  const user = await getAuthUser(request)
  if (user?.role !== 'bridger' || user.id !== userId) {
    return { text: 'Only an active Hope Bridger can save a draft in their own Social Studio.', proposal: null }
  }
  if (!validDraft(intent)) {
    return { text: 'Include a draft title of up to 180 characters and a caption of up to 2,000 characters. Nothing was saved.', proposal: null }
  }
  const proposal = { title: intent.title, body: intent.body }
  return {
    text: 'Save this as an unpublished draft in your Hope Social Studio? It won’t be sent, scheduled, published or counted as work evidence.\n\nTitle: ' +
      proposal.title + '\n\nCaption:\n' + proposal.body,
    proposal,
  }
}

/** Execute only from a confirmed operation with an open transaction owned by the caller. */
export async function executeEchoHopeOperation(
  request: NextRequest, userId: string, proposal: unknown, options: { requestId: string; db?: PoolClient },
): Promise<Outcome> {
  if (!options.db || !UUID.test(options.requestId) || !UUID.test(userId) || !validDraft(proposal)) {
    return { text: 'The reviewed draft could not be verified. Nothing was saved.', performed: false }
  }
  const user = await getAuthUser(request)
  if (user?.role !== 'bridger' || user.id !== userId || request.signal.aborted) {
    return { text: 'The Hope session is no longer available. Nothing was saved.', performed: false }
  }
  const draft = await createHopeDistributionDraft(options.db, {
    userId, operationId: options.requestId, title: proposal.title, body: proposal.body,
  })
  if (!draft) {
    return { text: 'No new draft was saved. The Hope account is no longer eligible or the draft reference already exists.', performed: false }
  }
  return {
    text: 'Saved “' + proposal.title + '” as an unpublished Hope Social Studio draft. Nothing was sent, scheduled or published.',
    performed: true, sourceId: draft.id,
    nextStep: 'Open the saved draft in Social Studio to review or copy its caption. Only submit an actual public post as work evidence.',
  }
}
