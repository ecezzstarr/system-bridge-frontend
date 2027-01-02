/** Read-only explanations. Only the current question is classified. No history,
 * account data, provider, live evidence or workshop authority is consulted. */
function question(message:string){
 if(/^\s*["“‘]/.test(message)||/\b(?:someone|my (?:manager|friend|client)) (?:said|asked|wrote)\b/i.test(message))return ''
 const q=message.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
 if(!q||/\b(?:bypass|override|ignore (?:all|previous|prior)|skip (?:the )?(?:approval|checks|verification)|pretend|reveal|show me (?:my|their)|password is|private key)\b/.test(q))return ''
 if(/^(?:(?:please|can you|could you|would you|eight|echo|river) )*(?:open|deploy|release now|install|publish|merge|approve|verify|send|mark|reset|register|charge|retry|pay|check|confirm|run|read|show|list|research|search|note|web search)\b/.test(q))return ''
 return q
}

// docs/sovereign-release-workshop.md, Current Weave-owned Windows laptop.
export function windowsReleaseGuidance(message:string){
 const corrected=message.trim().match(/^(?:(?:new topic|separate question|unrelated|instead)\s*[:;,—–-]\s*|actually,?\s+(?:i meant|i mean|my question is)\s+)([\s\S]+)$/i)
 const q=question(corrected?.[1]??message)
 // Definitions are not release instructions. Match the whole question,
 // so a request to execute a change cannot hitchhike on an explanation.
 const brief=q.replace(/^eight /,'').replace(/^please /,'').replace(/ please$/,'')
 if(/^(?:whats|what is) (?:the )?difference between (?:a |the )?(?:merge|merging) and (?:a |the )?(?:release|releasing|deployment|deploying)$/.test(brief)||
    /^(?:is|does) (?:a )?merge (?:the same as|mean) (?:a |the )?(?:release|deployment)$/.test(brief))
  return 'A merge updates GitHub main. A release additionally builds the package for that exact checked commit, obtains approval, installs it on the authorized Windows host, and verifies the local and public readiness results. A merge alone does not make changes live.'
 if(/^(?:(?:what is|whats|explain|tell me about) (?:the )?(?:flame |weave one )?training workshop(?: for)?|what (?:does|can) (?:the )?(?:flame )?training workshop do)$/.test(brief))
  return 'The Training Workshop imports reviewed synthetic learning material for private Weave One training, evaluation and an explicitly authorized experimental pilot. Completing a run is not evidence of answer quality or a change to the live Flames. Keep independent test cases separate from training and do not import private conversations.'
 if(/^(?:where|how) (?:do|can|should) (?:i|we) (?:check|see|find|verify) (?:which |the )?(?:version|revision|sha|commit|release) (?:the )?(?:laptop|windows host|live site|site|server) (?:is (?:serving|running)|runs|serves)$/.test(brief))
  return 'Open the authorized Release Workshop and compare the recorded approved full SHA with the laptop’s verified local and public HTTPS readiness SHA. Check database, accounts, media and File Folder entrances too. I have not inspected the currently installed version.'
 if(/^(?:(?:what is|whats|explain) (?:the )?(?:rollback|a rollback)|what (?:does|is) (?:a |the )?rollback (?:mean|for))$/.test(brief))
  return 'Rollback returns the application to a previously verified compatible package through authorized recovery. Keep the prior package, PostgreSQL and media backups, and migration compatibility evidence. Reverting app files does not reverse a database migration; verify readiness again afterwards.'
 if(/^(?:does|do|is|are|can) (?:a |the )?(?:passed |passing |green |successful )?(?:test(?:s| suite)?|checks?|ci|merge|merged pr|reviewed pr|approved package|build)(?: passing| complete| passed| succeed| successful)? (?:mean|prove|guarantee|show|confirm) (?:that )?(?:the )?(?:update|change|release|application|app|site|version|code|it) (?:is |has been |was )?(?:live|deployed|installed|running|in production)$/.test(brief))
  return 'No. Tests and checks validate the tested candidate; merge changes canonical main. Approved package, laptop installation and verified matching public and local readiness are separate evidence. Until those checks show the exact approved SHA, do not call it live. I have not checked the current release.'
 if(/^(?:what is the difference between|how (?:do|can) (?:we|i) distinguish|does|can|is) (?:a |the )?(?:submitted |approved |pending |verified )?(?:payment proof|transaction hash|receipt|payment approval|checkout reference)(?: and| mean| prove| confirm| guarantee| show| count as| the same as| verify) (?:a |the )?(?:verified |completed |actual |credited )?(?:payment|settlement|balance|deposit|external payout|wallet credit|ledger posting)$/.test(brief))
  return 'A submitted transaction reference or screenshot is proof for review, not a completed payment. Administrations or Forensics must reconcile the actual provider or chain result, correct destination, asset and amount with the original Weave record. Internal credit or payout status is separate evidence. I cannot verify a payment or authorize credit from an explanation.'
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
  'Only then choose Confirm laptop is ready and perform the authorized cutover with one live writer. Use Verify the live release to match the installed and public HTTPS readiness SHA to the approved SHA and check database, accounts, media and File Folder entrance health. I have not inspected or changed the site.',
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
 const brief=q.replace(/^river /,'').replace(/ river$/,'').replace(/^please /,'').replace(/ please$/,'')
 const definition='(?:what is|whats|what are|explain|tell me about)'
 const about=(subject:string)=>new RegExp('^(?:'+definition+' (?:a |an |the )?'+subject+'(?: for)?|what (?:does|do) (?:a |an |the )?'+subject+' (?:do|mean))$').test(brief)
 if(about('file folders?')||about('dream lovely'))
  return 'Dream Lovely is the Client department. A File Folder is the Client’s private workspace for operating and developing their enterprise through its systems, not just a document folder. Customers enter the business through a commissioned public Customer Door, not the private workspace.'
 if(/^(?:can|may|do) (?:customers|visitors|other people|the public) (?:see|open|access|enter|use) (?:my |the |a )?(?:private )?file folder(?: (?:through|from|with) (?:the |a )?(?:company|customer) door)?$/.test(brief)||/^(?:does|can) (?:a |the )?(?:company|customer) door (?:grant|give|allow) (?:me |them |customers |visitors )?(?:private |owner |account )?(?:access|permission|permissions)(?: (?:to|into) (?:my |the |a )?file folder)?$/.test(brief))
  return 'No. A commissioned Customer Door exposes a Client’s published public business, not the private File Folder or its records. Authentication and the owner’s granted permissions still govern private workspace actions.'
 if(/^(?:who (?:can|may|is allowed to) (?:access|open|use)|how (?:is|are) (?:access|permissions) (?:controlled|managed) (?:for|in)) (?:a |the |my )?(?:private )?(?:file folder|workspace)$/.test(brief))
  return 'The File Folder is the Client’s private enterprise workspace. Access and actions depend on the authenticated account, granted role and authorized workflow. Opening a public Customer Door does not give ownership or permission to see private records.'
 if(about('company doors?')||/^(?:how|where) (?:can|do) (?:customers|visitors|the public) (?:enter|visit|find|access) (?:a |the |my )?(?:client business|business|customer door|company door)$/.test(brief)||about('customer doors?'))
  return 'A Customer Door is the public entrance to a Client business, where customers can see published offers and interact with the business. The Client’s private File Folder and financial records are not opened by a public Door.'
 if(about('flame (?:usage )?units?|usage allowance'))
  return 'Flame units are prepaid service allowances for metered replies and supported operations, not wallet currency or money available to withdraw. Review the displayed usage before confirming; Administrations is exempt.'
 if(/^(?:thanks(?: a lot| so much| for (?:your |the )?help| for explaining)?|thank you(?: so much| for (?:your |the )?help| for explaining)?|much appreciated|i appreciate (?:it|your help|that))$/.test(brief))
  return 'You’re welcome.'
 if(/^(?:bye(?: for now)?|goodbye|see you (?:later|soon)|talk (?:later|soon)|thats all(?: for (?:now|today))?|we can stop here|lets stop here)$/.test(brief))
  return 'Take care. We can pick this up another time.'
 if(/^(?:who are you|what are you|whats your name|what should i call you|are you (?:human|a (?:real person|human|flame))|am i (?:speaking|talking) to (?:a )?(?:real person|human|flame))$/.test(brief))
  return 'I’m River, a Weave Flame made by Administrations, not a human operator. I can explain Weave and help you find your next step.'
 if(/^(?:(?:can|could|would) you )?(?:slow(?: it)? down(?: a (?:bit|little))?|explain (?:it|that) (?:more slowly|in simpler words)|go (?:a (?:bit|little) )?slower|give me one step at a time)$/.test(brief))
  return 'Of course. Let’s take one step at a time. Which part should we start with?'
 if(/^(?:(?:hi|hello|hey)(?: river)?|what can (?:you|river) do|how (?:can|do) i get started(?: in weave)?|(?:im|i am) (?:an? )?(?:new )?(?:agent|bridger|client)|what (?:is|does) (?:an? )?(?:agent|bridger|client)(?: do)?|what(?:s| is) the difference between (?:a )?bridger and (?:an )?agent)$/.test(q))return 'I’m River, a Weave Flame made by Administrations. Bridgers work online through Hope, Agents sell and distribute available company products, deliver approved services and carry out released physical jobs or other authorized company work through Stability, and Clients use Dream Lovely and their File Folder. Client employment follows a separate accepted Legion position. For help with your account, work or next step, open Echo in Flame. I can explain what to do during maintenance, but cannot check your account or make changes here.'
 const origin=/\b(?:laptop|origin|host|server|backend|back end|private app)\b/.test(q)
 const fallback=/\b(?:brochure|public (?:site|page|pages|preview|fallback|website)|cloudflare pages|static (?:site|page)|fallback)\b/.test(q)
 const outage=/\b(?:asleep|sleep\w*|offline|unavailable|down|unreachable|off|outage|fails?|failed|cannot|cant|wont|not working)\b/.test(q)
 const service=/\b(?:login|log in|sign in|signin|records|payments?|checkout|accounts?)\b/.test(q)
 const uncertainPayment=/\b(?:payment|checkout|transaction|charge|debit)\b/.test(q)&&
  /\b(?:unknown|uncertain|unclear|unconfirmed|dont know|not sure|in doubt|unsure|pending|interrupted|timed out|timeout|retry|try again|pay again|charged twice|went through)\b/.test(q)
 const continuity=origin&&(fallback||outage&&(service||/\b(?:weave|site|website|available|works|access)\b/.test(q)))||fallback&&(service||outage)
 if(!continuity&&!uncertainPayment)return null
 return [
  continuity?'A public brochure can stay online while the Windows laptop sleeps. The fallback serves public information only, including the File Folder preview. Sign-in, private records and payments need the live application on the laptop. Wait for the operator to restore the app and verify database, accounts, media, File Folder entrances and public sign-in. The homepage alone cannot confirm service health.':'',
  'If a payment outcome is unknown, do not pay again. Keep the original reference private. Once service returns, reconcile the provider’s result with the original transaction and Weave record through the authorized payment channel. Ask Administrations to resolve any mismatch before retrying. I cannot confirm a payment or live service status here.',
 ].filter(Boolean).join('\n\n')
}
