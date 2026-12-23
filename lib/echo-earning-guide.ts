type EarningPath={title:string; explanation:string; evidence:string; firstStep:string; links:string[]}
const guides:Record<string,EarningPath>={
  bridger:{
    title:'Hope · Bridger',
    explanation:'Ordinary Bridging work is available within Hope without Lifestyle. Choose a company-published Bridging job with a reward from ₦300 to ₦10,000, or claim a free unverified number and start its ₦300 Bridging job from My Prospects. Establish a willing connection; Submit a screenshot, then an appointed Mandate Regional Manager confirms the connection through direct interaction; Forensics credits your fixed reward. Carrier continues separately toward the sale. File Folder sale commissions are separate.',
    evidence:'A sent message is not completion. A screenshot plus Mandate-confirmed interaction earns the fixed NGN job price regardless of a sale. Forensics credits the existing wallet; check your credit and ledger record. Check verified sale commissions separately.',
    firstStep:'Open Prospect Market, pick an available paid profile job, and approach the prospect respectfully. Submit the connection screenshot for Mandate confirmation.',
    links:['/weave/market/prospects','/weave/carrier/bridging','/ledger'],
  },
  agent:{
    title:'Stability · Agent',
    explanation:'Supply products or fulfill a real customer order. Check stock and the actual terms first, then record delivery and what the outlet or customer pays.',
    evidence:'Stock allocated and money still owed are not cash collected. To see what the work leaves you, account for product cost, travel and other direct expenses as well as verified commission where applicable.',
    firstStep:'Open Distribution, choose an outlet, and ask Echo what is unsettled before promising another delivery.',
    links:['/agent/distribution','/agent/outlet-training','/agent/commissions'],
  },
  client:{
    title:'Dream Lovely · Client',
    explanation:'Start with a product or service you can provide. Use your File Folder to build the system that serves it, then publish a real offer through an eligible Customer Door and fulfill real orders.',
    evidence:'A build, listed offer or placed order is not income. Check verified payment and settlement, then allow for refunds, fees and costs. Owning a File Folder or earning from your business is separate from holding a paid Weave appointment.',
    firstStep:'Open your File Folder and ask Echo to review your builds so you can identify what still needs to work before offering a service.',
    links:['/client/system-switch','/ledger','/client/staff-workspace'],
  },
  admin:{
    title:'A Time · Administrations',
    explanation:'Start with the duties and compensation terms of your actual appointment. A Time verifies and reconciles the company’s work; the role itself does not prove an amount is payable.',
    evidence:'Work recorded, compensation approved, and payout completed are separate events. Use authorized compensation records rather than inferring pay from the control panel or a completed review.',
    firstStep:'Check your appointment terms and compare any claimed amount with its authorized payroll or settlement record.',
    links:['/admin/control-center','/admin/bridging','/ledger'],
  },
  legion:{
    title:'Client Legion',
    explanation:'Use the duties and compensation terms of your active Client assignment, not the general rules for a separate Agent or Bridger position.',
    evidence:'An assigned job is not proof of a payout. Compare the authorized terms and the completed work record with any payment evidence.',
    firstStep:'Open your active Legion assignment to check the current duties and terms.',
    links:['/weave/lifestyles/legion'],
  },
}
export function echoEarningGuide(role:string,message:string):EarningPath|null{
  if(!Object.prototype.hasOwnProperty.call(guides,role))return null
  const q=message.trim().toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')
  if(!/^(?:how (?:can|do|would) i (?:earn(?: money)?|make money|get paid)(?: (?:in|at|through|with|on) weave| (?:in|with|from) my (?:role|department)| here)?|(?:explain|teach me about|help me understand) (?:how (?:i|to) earn|earnings in my (?:role|department))|how to earn(?: (?:at|in) weave)?|(?:my department's|my role's) earning path)$/.test(q))return null
  return guides[role]
}


/** Explain entry and personal services without claiming a position or altering permissions. */
export function echoPositionGuide(role:string,message:string):EarningPath|null{
  const q=message.trim().toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')
  if(!/^(?:i (?:do not|don't) have a (?:job|position)(?: at weave)?|i have no (?:job|position)(?: at weave)?|(?:how )?can i use (?:flame|echo|weave) without (?:a (?:job|position)|working (?:for|at) weave)|what can i do without a (?:job|position)(?: at weave)?)$/.test(q))return null
  const client=role==='client'
  return {
    title:'Using Flame without a Weave job',
    explanation:'You do not need a Weave appointment to use Flame for the services your account can access. You can use Just talk for personal life alone. If you want to take a step, choose Plan from this and return to My plans to reflect on what happened.',
    evidence:'Using a Client service, owning a File Folder, or applying for work does not create a job or authorize staff actions. If you receive a separate appointment, Flame can use the tools that appointment permits.',
    firstStep:client?'Ask Flame to open your File Folder, show your wallet, or explain a role.':'Ask Flame to explain Hope, Stability, or Client services before you choose what to do.',
    links:client?['/client/system-switch','/wallet','/search']:['/search'],
  }
}
