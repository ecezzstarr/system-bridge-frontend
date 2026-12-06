export type EchoWalletTool='deposit'|'withdraw'|'history'|'usage'

/** Local routing only. Never extract or transmit an amount, bank detail, card
 * number or secret from chat. The first-party form owns those fields. */
export function echoWalletTool(message:string):EchoWalletTool|null{
  const q=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
  if(/^(?:my )?(?:prepaid|flame|echo) (?:usage|units|credits)$/.test(q))return 'usage'
  if(/^(?:my )?(?:wallet|payment|deposit|withdrawal|payout|transaction)s? (?:status|history|records|activity|balance)$/.test(q))return 'history'
  if(/^(?:(?:please|can you|could you|i want to|i would like to) )?(?:top[ -]?up|refill|buy|check|show|manage|open) (?:my )?(?:prepaid |flame |echo )?(?:flame |echo )?(?:usage|units|credits|plan)\b/.test(q))return 'usage'
  if(/^(?:(?:please|can you|could you|i want to|i would like to) )?(?:show|check|review|open|track) (?:me )?(?:my )?(?:deposit|withdrawal|transaction|payment|payout|wallet)(?:s| history| status| records| activity| balance)?\b/.test(q))return 'history'
  if(/^(?:(?:please|can you|could you|i want to|i would like to) )?(?:(?:make|start|request|open) (?:a |my )?)?(?:withdraw(?:al)?|cash out)\b/.test(q))return 'withdraw'
  if(/^(?:(?:please|can you|could you|i want to|i would like to) )?(?:(?:make|start|open) (?:a |my )?)?(?:deposit|fund my wallet|add money|top[ -]?up my wallet)\b/.test(q))return 'deposit'
  return null
}

export function echoWalletSecretMention(message:string){
  return /\b(?:otp|one[ -]time (?:code|password)|card number|card pin|security code|cvv|cvc|wallet seed|seed phrase|private key|password|transaction pin)\s*(?:is|=|:)/i.test(message)||
    /(?:\d[ -]?){13,19}/.test(message)
}
