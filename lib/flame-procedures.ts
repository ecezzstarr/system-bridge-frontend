/** Read-only explanations. Only the current question is classified. No history,
 * account data, provider, live evidence or workshop authority is consulted. */
function question(message:string){
 const q=message.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
 if(!q||/\b(?:bypass|override|ignore (?:all|previous|prior)|skip (?:the )?(?:approval|checks|verification)|pretend|reveal|show me (?:my|their)|password is|private key)\b/.test(q))return ''
 if(/^(?:(?:please|can you|could you|would you|eight|echo|river) )*(?:open|deploy|release now|install|publish|merge|approve|verify|send|mark|reset|register|charge|retry|pay|check|confirm|run|read|show|list|research|search|note|web search)\b/.test(q))return ''
 return q
}

// docs/sovereign-release-workshop.md, Current Weave-owned Windows laptop.
export function windowsReleaseGuidance(message:string){
 const q=question(message)
 const revision=/\b(?:main|commit|sha|github|production check|security check|ci)\b/.test(q)
 const packageStep=/\b(?:package|artifact|candidate|build|cutover|deploy(?:ment|ed)?|rollout|go live)\b/.test(q)
 const liveMismatch=/\b(?:old|older|previous|prior|stale|different|last)\s+(?:version|release|build|sha|commit|revision)\b/.test(q)
 const release=/\b(?:release|live site|production|deploy\w*|cutover|rollout|go live|checks?|ci)\b/.test(q)
 const windowsPackage=/\bwindows (?:release |candidate )?(?:package|artifact|candidate)\b/.test(q)
 const nextStep=/\b(?:what (?:next|remains|is left|else)|whats (?:next|left)|next step)\b/.test(q)
 const mainPassed=/^(?:(?:eight|please) )*main (?:checks )?(?:have )?passed (?:whats next|what (?:is next|now))$/.test(q)
 const shortRelease=/^(?:(?:eight|please) )*(?:(?:how (?:do|can) (?:i|we)|how to) (?:release|deploy)(?: (?:weave|main|a (?:new )?release|the (?:latest |new )?(?:release|update|build)))?|(?:what is|whats) (?:the )?(?:release|deployment) process|(?:what is|whats) next after (?:the )?(?:merge|checks pass|green checks))$/.test(q)
 if(!mainPassed&&!shortRelease&&!windowsPackage&&!(revision&&release&&(packageStep||liveMismatch||nextStep))&&
    !(packageStep&&/\brelease workshop\b/.test(q)))return null
 return [
  'If the site still reports the previous release, treat the new one as unverified. Green checks alone do not install it.',
  'In Release Workshop, check that Production Check and WEAVE Security Check passed on the same full canonical main SHA. Wait for the automatic Windows package. If no run appears, an authorized operator can dispatch Windows release candidate in GitHub Actions with that full SHA in Expected SHA.',
  'Choose Approve verified package only for the matching artifact. Approval pins the package. The laptop operator must verify its digest and inventory, back up PostgreSQL and media, review migrations, rehearse locally and keep the previous package for rollback.',
  'Only then choose Confirm laptop is ready and perform the authorized cutover with one live writer. Use Verify the live release to match the installed and public HTTPS readiness SHA to the approved SHA and check database, accounts and media health. I have not inspected or changed the site.',
 ].join('\n\n')
}

// Registration and DepartmentEntryTicketGate own these steps and the one-use code.
export function entryRegistrationGuidance(message:string){
 const q=question(message)
 const approvedLoanPhrase=/\b(?:loan (?:was |is |got |has been )?approved|approved (?:my |the )?loan|got (?:my |the )?loan approved)\b/.test(q)
 const loan=/\b(?:entry|registration|ticket|department|agent|bridger) (?:fee )?loan\b/.test(q)
 const registration=/\b(?:register|registering|registration|sign up|signup|entry ticket|enrolment|enrollment)\b/.test(q)
 const recovery=/\b(?:password|recover(?:y)?|reset|forgotten|forgot)\b/.test(q)
 const code=/\b(?:code|codes)\b/.test(q)
 if(/\b(?:approve|reject|mark|reissue|generate|send me)\b/.test(q))return null
 if(!(approvedLoanPhrase&&(registration||recovery||code||/\b(?:whats next|what (?:now|next|do i do)|next step|(?:finish|complete) joining)\b/.test(q))||loan&&(code||recovery||registration&&/\b(?:approved|granted|accepted|finish|complete|resume)\b/.test(q))||
      registration&&code&&(recovery||/\b(?:agent|stability|bridger|hope|departmental|one use)\b/.test(q))))return null
 const agent=/\b(?:agent|stability)\b/.test(q)
 const bridger=/\bbridger\b/.test(q)||!agent&&/\bhope\b/.test(q)
 const start=agent===bridger?'Choose the original department at /register':
  agent?'Return to Agent registration (Stability) at /register?role=agent':'Return to Bridger registration (Hope) at /register?role=bridger'
 const approvedLoan=loan||/\bloan\b/.test(q)
 const path=start+(approvedLoan&&agent!==bridger?'&entry=loan':'')
 const ticket=approvedLoan?'Open Entry Loan Support':'Open Entry Ticket'
 return [
  path+'. Password recovery is for an existing account.',
  ticket+' on the original device and browser if possible. On the original ticket, choose Use Code & Continue Registration with the one-use code. Keep it out of chat.',
  approvedLoan?'Finish with the approved applicant’s email. If the code is missing or expired, use Restore my approved registration code when offered or ask Administrations or your Regional Manager to review the original ticket. Do not pay again or apply for a second loan. Approval alone does not complete registration or verify a payment.':
   'If the code is missing, ask Administrations to review the original ticket before paying again.',
 ].join('\n\n')
}

// selfhost/hosting-continuity/edge-fallback.mjs and docs/paystack-platform-integration.md.
export function riverProcedure(message:string){
 const q=question(message)
 if(/^(?:(?:hi|hello|hey)(?: river)?|what can (?:you|river) do|how (?:can|do) i get started(?: in weave)?|(?:im|i am) (?:an? )?(?:new )?(?:agent|bridger|client)|what (?:is|does) (?:an? )?(?:agent|bridger|client)(?: do)?|what(?:s| is) the difference between (?:a )?bridger and (?:an )?agent)$/.test(q))return 'I’m River, a Weave Flame made by Administrations. Bridgers work online through Hope, Agents handle physical work through Stability, and Clients use Dream Lovely and their File Folder. For help with your account, work or next step, open Echo in Flame. I can explain what to do during maintenance, but cannot check your account or make changes here.'
 const origin=/\b(?:laptop|origin|host|server|backend|back end|private app)\b/.test(q)
 const fallback=/\b(?:brochure|public (?:site|page|pages|preview|fallback|website)|cloudflare pages|static (?:site|page)|fallback)\b/.test(q)
 const outage=/\b(?:asleep|sleep\w*|offline|unavailable|down|unreachable|off|outage|fails?|failed|cannot|cant|wont|not working)\b/.test(q)
 const service=/\b(?:login|log in|sign in|signin|records|payments?|checkout|accounts?)\b/.test(q)
 const uncertainPayment=/\b(?:payment|checkout|transaction|charge|debit)\b/.test(q)&&
  /\b(?:unknown|uncertain|unclear|unconfirmed|dont know|not sure|in doubt|unsure|pending|interrupted|timed out|timeout|retry|try again|pay again|charged twice|went through)\b/.test(q)
 const continuity=origin&&(fallback||outage&&(service||/\b(?:weave|site|website|available|works|access)\b/.test(q)))||fallback&&(service||outage)
 if(!continuity&&!uncertainPayment)return null
 return [
  continuity?'A public brochure can stay online while the Windows laptop sleeps. The fallback serves public information only, including the File Folder preview. Sign-in, private records and payments need the live application on the laptop. Wait for the operator to restore the app and verify database, accounts, media and public sign-in. The homepage alone cannot confirm service health.':'',
  'If a payment outcome is unknown, do not pay again. Keep the original reference private. Once service returns, reconcile the provider’s result with the original transaction and Weave record through the authorized payment channel. Ask Administrations to resolve any mismatch before retrying. I cannot confirm a payment or live service status here.',
 ].filter(Boolean).join('\n\n')
}
