export type WeaveRole='client'|'agent'|'bridger'|'admin'
export type WeaveDistrictKey='presence'|'position'|'bridge'|'enterprise'|'participation'|'administration'

export type WeaveRolePlace={
  label:string
  detail:string
  href:string
  daily?:boolean
}

export type WeaveRoleDistrict={
  key:WeaveDistrictKey
  name:string
  subtitle:string
  purpose:string
  accent:string
  places:WeaveRolePlace[]
}

// One canonical catalog. Districts group genuinely different movement; labels do
// not create duplicate rooms for the same continuity.
const byRole:Record<WeaveRole,WeaveRoleDistrict[]>={
  agent:[
    {
      key:'presence',
      name:'Presence',
      subtitle:'UNDERSTAND YOUR POSITION',
      purpose:'Understand the Agent position before entering its working functions.',
      accent:'#7dd3fc',
      places:[
        {label:'Agent Presence',href:'/agent/presence',detail:'Understand company products, approved services, released physical jobs and the Agent’s authorized work.',daily:true},
        {label:'Settings',href:'/settings',detail:'Manage identity, password and the current signed-in Agent session.'},
      ],
    },
    {
      key:'position',
      name:'Agent Work',
      subtitle:'COMPANY PRODUCTS · SERVICES · PHYSICAL JOBS',
      purpose:'Stability: sell and distribute available company products, deliver approved services, complete released physical jobs and other authorized company work. Client work requires a separate accepted Legion appointment.',
      accent:'#34d399',
      places:[
        {label:'Enterprise Legions Notebook',href:'/enterprise/legions-notebook',detail:'Read the voluntary Client enterprise employment flow before applying to be a Legion.',daily:true},
        {label:'Agent Work',href:'/agent/work',detail:'Find your available company product, service and released physical-job workflows.',daily:true},
        {label:'Physical Outreach',href:'/weave/stability-outreach',detail:'Claim eligible company-funded business visits and hand verified willing connections to Mandate.',daily:true},
        {label:'Physical Jobs',href:'/weave/reach-delivery',detail:'Review eligible released in-person tasks and submit original completion evidence.',daily:true},
        {label:'Agility',href:'/agility',detail:'Order, receive, distribute and record Agility movement.',daily:true},
        {label:'Electrolyte',href:'/electrolyte',detail:'Order and receive Electrolyte bowls, then distribute and restock.',daily:true},
        {label:'Ember',href:'/ember',detail:'Order Ember Small and Large food boxes, verify payment, and distribute received cartons.',daily:true},
        {label:'Daisy Pastries',href:'/agent/cakes',detail:'Place cake orders, quote customer requests and verify payments for Administrations production.',daily:true},
        {label:'Commissions',href:'/agent/commissions',detail:'See Prospect purchase shares and verified Client File Folder shares generated through attached Bridgers.',daily:true},
      ],
    },
    {
      key:'bridge',
      name:'Connection & Event',
      subtitle:'BRIDGER + LOOP ONE',
      purpose:'Coordinate with attached Bridgers and participate in Burning River, the shared October 1–December 31, 2026 company business loop rather than a separate department.',
      accent:'#f59e0b',
      places:[
        {label:'Echo · Immediate Guidance',href:'/echo',detail:'Receive free, immediate guidance from verified Agent work and notifications.',daily:true},
        {label:'Direct Communication',href:'/communications',detail:'Message Bridgers attached to your Agent position directly.',daily:true},
        {label:'Company Guidance',href:'/company-chat',detail:'Get company guidance for Agent products, services, released jobs, verified work and the current Loop.'},
        {label:'Flame Event · Loop 1',href:'/event',detail:'Enter the same Burning River event ground used by every WEAVE role.',daily:true},
      ],
    },
  ],
  bridger:[
    {
      key:'presence',
      name:'Presence',
      subtitle:'HOPE · UNDERSTAND YOUR POSITION',
      purpose:'Hope is WEAVE through the Bridger Department: WEAVE builds systems across the world, and Hope works through Prospect possibilities until a real response can become Client ownership and practical use.',
      accent:'#7dd3fc',
      places:[
        {label:'Bridger Presence',href:'/bridger/presence',detail:'Understand Hope: WEAVE builds, the Bridger farms unverified Prospect possibilities, and real responses are carried toward Client ownership and use.',daily:true},
        {label:'Settings',href:'/settings',detail:'Manage identity, password and the current signed-in Bridger session.'},
      ],
    },
    {
      key:'bridge',
      name:'Prospect & Crossing',
      subtitle:'PROSPECT → RESPONSE → CLIENT → OWNERSHIP',
      purpose:'Hope: introduce WEAVE digital File Folders and cloud-based systems to people worldwide through human-first outreach. Prospect candidates remain unverified until real response; guide willing people toward Client ownership and use.',
      accent:'#22d3ee',
      places:[
        {label:'Enterprise Legions Notebook',href:'/enterprise/legions-notebook',detail:'Read how a Bridger with permanent Agentic-Bridger access can join a Client enterprise as an exclusive Legion.'},
        {label:'Bridger Working Manual',href:'/bridger/working-manual',detail:'Follow the hourly prospect-contact requirement and the complete human-first outreach movement.',daily:true},
        {label:'Crossing Notebook',href:'/bridger/crossing-notebook',detail:'Read how Hope moves from Prospect possibility → real response → relationship → File Folder → Client ownership and use.',daily:true},
        {label:'Prospect Market',href:'/weave/market/prospects',detail:'Published ₦300–₦10,000 profile jobs and ₦300 jobs for assigned unverified contact numbers; screenshot, Mandate confirmation and Forensics credit.',daily:true},
        {label:'Email Outreach',href:'/bridger/email-outreach',detail:'Acquire lower-cost unverified email Prospect candidates, attempt contact and inspect the response movement.',daily:true},
        {label:'Number Bay',href:'/bridger/numbers',detail:'Purchase outreach numbers and follow their delivery and verification movement.',daily:true},
        {label:'Bridge AI',href:'/bridger/bridge-ai',detail:'Carry a responding Prospect through the Bridge toward Client crossing and continuity.',daily:true},
        {label:'Echo · Immediate Guidance',href:'/echo',detail:'Review verified Bridger activity and receive free next-movement guidance immediately.',daily:true},
      ],
    },
    {
      key:'participation',
      name:'Continuity',
      subtitle:'HOPE · VALUE + PEOPLE + LOOP ONE',
      purpose:'Continue digital Prospect and Client relationships, communication and verified earnings during Burning River, the October–December 2026 business loop shared across every WEAVE department.',
      accent:'#a78bfa',
      places:[
        {label:'Deposit & Withdrawal',href:'/wallet/deposit-withdraw',detail:'Deposit System Switch value or request withdrawal.',daily:true},
        {label:'Direct Communication',href:'/communications',detail:'Continue with your assigned Agent, responding Prospects and referred Clients from one authorized place.',daily:true},
        {label:'Company Guidance',href:'/company-chat',detail:'Get company guidance for Prospect farming, Client crossing, Continuance, Number Bay, Bridge AI and the current Loop.'},
        {label:'Presences',href:'/profiles',detail:'See people and active Presences inside WEAVE.'},
        {label:'Flame Event · Loop 1',href:'/event',detail:'Enter the Burning River as Hope and continue the same Bridger movement inside Company Loop 1.',daily:true},
      ],
    },
  ],
  client:[
    {
      key:'presence',
      name:'Presence',
      subtitle:'UNDERSTAND YOUR WORLD',
      purpose:'Understand the Client position, the File Folder and how work, value and support continue through the Client world.',
      accent:'#7dd3fc',
      places:[
        {label:'Client Presence',href:'/client/presence',detail:'Understand your Client world, File Folder, value movement and support paths.',daily:true},
      ],
    },
    {
      key:'position',
      name:'File Folder',
      subtitle:'BUILD + OPERATE + RELEASE',
      purpose:'Enter System Switch, build systems, operate the Client business and release completed systems through WEAVE.',
      accent:'#34d399',
      places:[
        {label:'Enterprise Legions Notebook',href:'/enterprise/legions-notebook',detail:'Lead your own enterprise as Lord or Lady, build Legion Quarters and employ Legions.'},
        {label:'File Folder',href:'/client/system-switch',detail:'Build and operate systems, your store and Customer Door.',daily:true},
        {label:'System Publisher',href:'/client/system-store',detail:'Package active File Folder systems, submit versions for Administrations verification and manage public releases.',daily:true},
        {label:'WEAVE System Store',href:'/system-store',detail:'See verified Client-built systems distributed publicly through WEAVE.'},
        {label:'Enterprise Systems',href:'/marketplace',detail:'Explore WEAVE enterprise-scale systems for your work.'},
        {label:'Settings',href:'/client/settings',detail:'Manage your Client identity and account.'},
      ],
    },
    {
      key:'participation',
      name:'Funds & Records',
      subtitle:'VALUE + EVIDENCE',
      purpose:'Fund work, release available value and preserve financial evidence.',
      accent:'#f59e0b',
      places:[
        {label:'Deposit',href:'/client/deposit',detail:'Fund your Client work.'},
        {label:'Withdraw',href:'/client/withdraw',detail:'Request controlled release of available value.'},
        {label:'Wallet',href:'/wallet',detail:'See balances and value movement.'},
        {label:'Records',href:'/ledger',detail:'See preserved payment and earning history.'},
        {label:'Receipts',href:'/receipts',detail:'See payment, purchase and withdrawal receipts.'},
      ],
    },
    {
      key:'bridge',
      name:'Support & Continuity',
      subtitle:'WEAVE POSITIONS + LOOP ONE',
      purpose:'Reach the WEAVE position needed for the next movement and continue into Company Loops or the current Flame Event without a second duplicate district.',
      accent:'#a78bfa',
      places:[
        {label:'Echo · Immediate Guidance',href:'/echo',detail:'Receive free guidance for File Folder work from your private recorded state.',daily:true},
        {label:'Your Bridger',href:'/client/chat/bridger',detail:'Contact Your Bridger for crossing and continuity support.'},
        {label:'Mandate',href:'/client/chat/mandate',detail:'Contact Mandate for operational support.'},
        {label:'Forensics',href:'/client/chat/forensic',detail:'Contact Forensics for value and verification support.'},
        {label:'Attorney',href:'/client/chat/lawyer',detail:'Contact Attorney for legal support.'},
        {label:'Administrations',href:'/client/chat/admin',detail:'Contact Administrations for institutional support.'},
        {label:'Loop Field',href:'/client/loops',detail:'See Company Loops, responsibilities, agreements and participation stages.'},
        {label:'Flame Event · Loop 1',href:'/client/event',detail:'Enter the current Client event ground and live Loop 1 movement.',daily:true},
      ],
    },
  ],
  admin:[
    {
      key:'position',
      name:'Control',
      subtitle:'PEOPLE + AUTHORITY',
      purpose:'Govern people, departmental placement, Bridger standing and institutional authorization from one control district.',
      accent:'#60a5fa',
      places:[
        {label:'Administrations Control Center',href:'/admin/control-center',detail:'Users, departmental authorization, Bridger operations, verification queues and announcements.',daily:true},
        {label:'Company Employment Applications',href:'/admin/employment-applications',detail:'Review new staff applications, read submitted statements, and open the correct Administrations approval or decline desk.',daily:true},
        {label:'Agent Channel Requests',href:'/admin/agent-channels',detail:'Review channel applications and assign and manage Agents through the existing system workflow.',daily:true},
        {label:'Access Recovery Desk',href:'/admin/access-recovery',detail:'Verify a user and issue one-time password recovery access without exposing an old password.',daily:true},
        {label:'Departmental Registration',href:'/admin/departmental-registration',detail:'Issue departmental codes and company placement.'},
        {label:'Subscriptions',href:'/admin/subscriptions',detail:'Review historical Client and retired Bridger payment records.'},
        {label:'Settings',href:'/settings',detail:'Manage Administrations identity, password and the current signed-in session.'},
      ],
    },
    {
      key:'presence',
      name:'Finance',
      subtitle:'VALUE + RECORDS',
      purpose:'Review, release and preserve institutional value movement without duplicating verification stations.',
      accent:'#f59e0b',
      places:[
        {label:'Client Deposits',href:'/admin/client-deposits',detail:'Review Client funding requests.',daily:true},
        {label:'Paystack Integration Workshop',href:'/admin/paystack-integration-workshop',detail:'Configure server-side Paystack readiness and manually verify wallet-deposit integration before release.',daily:true},
        {label:'Client Vaults',href:'/admin/client-vault',detail:'Administer Client vault movement.'},
        {label:'Customer Door Settlements',href:'/admin/customer-door-settlements',detail:'Forensics reviews real Customer Door payments and credits Client Main Wallets from funded reserves.',daily:true},
        {label:'System Switch Sales Forensics',href:'/admin/weave-flame-coin-sales',detail:'Verify approved bank payments and credit purchased System Switch into registered buyer Main Wallets from funded reserves.',daily:true},
        {label:'Payments',href:'/admin/payments',detail:'Institutional payment administration.'},
        {label:'Wallet',href:'/wallet',detail:'Administrations balances and value position.'},
        {label:'Reserve',href:'/fund-wall',detail:'Institutional reserve and fund position.'},
        {label:'Records',href:'/ledger',detail:'Administrations value history.'},
        {label:'Receipts',href:'/receipts',detail:'Receipts issued for Administrations value movement.'},
      ],
    },
    {
      key:'bridge',
      name:'Operations',
      subtitle:'LIVE COMPANY SYSTEMS',
      purpose:'Operate the engines that move Clients, Prospects, Bridgers, Agility, email outreach, system distribution and enterprise formation.',
      accent:'#22d3ee',
      places:[
        {label:'File Number Engine',href:'/admin/file-number-engine',detail:'Issue and administer Client File Numbers.',daily:true},
        {label:'Prospect Engine',href:'/admin/prospect-engine',detail:'Create and organize Prospect movement.',daily:true},
        {label:'Email Outreach',href:'/admin/email-outreach',detail:'Load email Prospects, configure Administrations outreach, run the daily engine and inspect Admin/Bridger reports.',daily:true},
        {label:'Echo · Immediate Guidance',href:'/echo',detail:'Receive immediate, private Administrations signals and next-action guidance.',daily:true},
        {label:'File Folder Sales Manager',href:'/admin/file-folder-sales-manager',detail:'Echo coordinates daily prospect follow-up while EIGHT diagnoses the weekly File Folder sales funnel and escalation state.',daily:true},
        {label:'Enterprise Legion Changes',href:'/admin/legion-releases',detail:'Administrations audit of Worker departures, Client releases and unfinished Client order obligations.',daily:true},
        {label:'System Store Workshop',href:'/admin/system-store',detail:'Verify Client-built system versions, approve public releases and inspect distribution movement.',daily:true},
        {label:'Number Bay Engine',href:'/admin/bridger-numbers',detail:'Number Bay stock, delivery and verification authority.',daily:true},
        {label:'Bridge AI',href:'/admin/bridge-ai',detail:'Review Bridge AI crossing and Client continuity.'},
        {label:'Bridge Templates',href:'/admin/bridge-templates',detail:'Control Bridge AI crossing templates.'},
        {label:'Fulfillment Agent',href:'/admin/outreach',detail:'Authorized phone/WhatsApp Prospect outreach and delivery movement.'},
        {label:'Agility Fulfillment',href:'/admin/agility',detail:'Administer Agility orders and fulfillment.'},
        {label:'Ember Fulfillment',href:'/admin/ember',detail:'Verify Ember Agent stock payments and record hot food preparation, dispatch and receipt.'},
        {label:'Enterprise Dream',href:'/admin/enterprise-dream',detail:'Lord/Lady elevation and enterprise plans.'},
        {label:'Client Build Catalog',href:'/admin/client-build-catalog',detail:'Control Client build systems and pricing.'},
        {label:'Enterprise Systems',href:'/admin/enterprise-systems',detail:'Build and administer enterprise-scale systems.'},
      ],
    },
    {
      key:'administration',
      name:'Workshops',
      subtitle:'BUILD + GOVERN',
      purpose:'Develop, govern and tune WEAVE itself through distinct Administrations workshops.',
      accent:'#c084fc',
      places:[
        {label:'Authority Workshop',href:'/authority/workshops',detail:'Institutional structures and authority.'},
        {label:'Development Foundry',href:'/admin/development-agents',detail:'EIGHT and persistent coding agents developing WEAVE against the real source.'},
        {label:'WEAVE Integrity Engine',href:'/admin/dev-workshop',detail:'Inspect and safely repair live WEAVE system state.'},
        {label:'Origin Systems',href:'/admin/origin-systems',detail:'Inspect origin runtime and system foundations.'},
        {label:'Infrastructure',href:'/admin/infrastructure',detail:'Inspect WEAVE host, health checks and maintenance.'},
        {label:'Weave One Training Workshop',href:'/admin/flame-training',detail:'Train and evaluate the native language model, activate or restore private pilot checkpoints.'},
        {label:'Release Workshop',href:'/admin/release-workshop',detail:'Request verified production deployment or historical rollback and observe host verification.',daily:true},
        {label:'Visual Systems · Interaction in Motion',href:'/admin/visual-systems',detail:'Govern live Flame, River, route current and visual runtime.'},
        {label:'Image House · Commercial Production',href:'/image-workshop',detail:'Personalize WEAVE original illustrations, license customer work and record System Switch production earnings.'},
        {label:'Environment Organizer',href:'/admin/environment-organizer',detail:'Withdraw, restore and reorder active WEAVE environments.'},
        {label:'Loader Workshop',href:'/admin/loader-workshop',detail:'Publish automatic loader speed and department wording live without deployment.'},
        {label:'Loop Workshop',href:'/admin/loop-workshop',detail:'Create and publish Company Loops.'},
        {label:'DJ Workshop',href:'/admin/dj-workshop',detail:'System sound and live atmosphere.'},
        {label:'Music Studio',href:'/admin/music-studio',detail:'Compose original WEAVE songs from words, voices and environmental sound; publish approved WAV masters to the DJ Workshop.'},
        {label:'Ad Workshop',href:'/admin/ad-workshop',detail:'Role-targeted communication without deployment.'},
        {label:'Video Ad Studio',href:'/admin/video-ad-workshop',detail:'Set Studio prices, receive paid customer orders, form and render 30-second to 6-minute videos, and publish Administrations video ads inside WEAVE.'},
        {label:'Distribution Studio',href:'/admin/distribution-studio',detail:'Form, schedule, carry and measure company movement across WEAVE-native channels and connected external outlets.',daily:true},
      ],
    },
    {
      key:'enterprise',
      name:'Company Movement',
      subtitle:'MESSAGE + LOOP + EVENT',
      purpose:'Operate direct communication, Company Loops and the current event lifecycle as one company-movement district.',
      accent:'#fb7185',
      places:[
        {label:'Company Guidance',href:'/admin/company-guidance',detail:'Reply to Agent and Bridger Company Guidance requests by person and company position.',daily:true},
        {label:'Direct Communication',href:'/communications',detail:'Message Agents, Bridgers, Clients and Prospect conversations from one authorized environment.',daily:true},
        {label:'Company Loops',href:'/company/loops',detail:'Shared company movement visible across WEAVE.'},
        {label:'Campaign Flame',href:'/admin/campaign-flame',detail:'Campaign construction and coordinated movement.'},
        {label:'Flame Event · Loop 1',href:'/event',detail:'Enter the same Burning River event ground used by every WEAVE role.',daily:true},
        {label:'Flame Event Control',href:'/admin/flame-event',detail:'Administrations-only event schedule, announcement and lifecycle control.'},
      ],
    },
  ],
}

export function normalizeWeaveRole(role?:string|null):WeaveRole{
  if(role==='admin'||role==='agent'||role==='bridger'||role==='client')return role
  return 'client'
}

export function getRoleDistricts(role?:string|null){
  return byRole[normalizeWeaveRole(role)]
}

export function getRoleDistrict(role:string|undefined|null,key:string){
  return getRoleDistricts(role).find(district=>district.key===key)||null
}

export function getRolePlaces(role?:string|null){
  return getRoleDistricts(role).flatMap(district=>district.places.map(place=>({...place,district:district.name})))
}