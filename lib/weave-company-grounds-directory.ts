export type GroundsLink = {
  id: string
  title: string
  description: string
  href: string
  keywords?: string
}

export const WEAVE_DEPARTMENT_LABELS = {
  bridger: 'Hope · Bridger Department',
  agent: 'Stability · Agentic Department',
  client: 'Dream Lovely · Client Department',
  admin: 'A Time · Administrations Department',
} as const

/** Public orientation: real entry routes, not offers or access grants. */
export const WEAVE_PARTICIPATION_ROLES = [
  {role:'bridger',departmentLabel:WEAVE_DEPARTMENT_LABELS.bridger,name:'Hope',people:'Bridgers',purpose:'Work online: find jobs, open connections with prospects and introduce people to Weave services.',step:'For a paid Bridging assignment, Mandate checks the connection and Forensics reviews the reward. A File Folder sale is separate.',href:'/register?role=bridger',action:'Join as a Bridger'},
  {role:'agent',departmentLabel:WEAVE_DEPARTMENT_LABELS.agent,name:'Stability',people:'Agents',purpose:'Work in person: sell and distribute company products, provide services and complete approved lawful physical jobs.',step:'Review a released job’s fee and transport before accepting it. Return the required evidence for Forensics to review. Product sales have their own terms.',href:'/register?role=agent',action:'Join as an Agent'},
  {role:'client',departmentLabel:WEAVE_DEPARTMENT_LABELS.client,name:'Dream Lovely',people:'Clients',purpose:'Build your own business in a File Folder, open a Customer Door and manage your orders and systems.',step:'Inspect the tiers before choosing. A Customer Door opens only when commissioned.',href:'/file-folder-preview',action:'Explore File Folders'},
  {role:'admin',departmentLabel:WEAVE_DEPARTMENT_LABELS.admin,name:'A Time',people:'Administrations',purpose:'Coordinate company work, review assignments and evidence, manage verified operations and maintain systems through authorized positions.',step:'Administrations access is for authorized members, not a self-appointment.',href:'/login?portal=admin',action:'Administrations sign in'},
] as const

const roles: Readonly<Record<string, GroundsLink>> = {
  agent: { id:'department', title:WEAVE_DEPARTMENT_LABELS.agent, description:'Sell and distribute company products, provide services and complete approved physical jobs in person.', href:'/agent/dashboard', keywords:'my department agents work' },
  bridger: { id:'department', title:WEAVE_DEPARTMENT_LABELS.bridger, description:'Find online jobs, open connections and explore opportunities online.', href:'/bridger/dashboard', keywords:'my department bridgers work outreach' },
  client: { id:'department', title:WEAVE_DEPARTMENT_LABELS.client, description:'Your Client workspace and File Folder.', href:'/client/dashboard', keywords:'my department client work file folder' },
  admin: { id:'department', title:WEAVE_DEPARTMENT_LABELS.admin, description:'Coordinate authorized work, evidence and company systems.', href:'/admin/dashboard', keywords:'my department Administrations work' },
}

export function companyGroundsDirectory(role?: string | null) {
  const department = role && Object.hasOwn(roles, role) ? roles[role] : undefined
  const sessionHome: GroundsLink[] = department ? [
    department,
    { id:'flame', title:'Flame', description:'Talk to Flame about your work in Weave.', href:'/flame', keywords:'ask message chat' },
  ] : [
    { id:'staff', title:'Staff access', description:'Sign in as an Agent, Bridger, or Administrations member.', href:'/login', keywords:'sign in log in hope stability a time department' },
    { id:'client', title:'Client access', description:'Sign in with your File Number.', href:'/client/login', keywords:'sign in log in dream lovely department' },
  ]
  const links: GroundsLink[] = [
    ...sessionHome,
    { id:'file', title:'File Folders', description:'Preview a private workspace for your business and a Customer Door where people can shop.', href:'/file-folder-preview', keywords:'business enterprise customer door preview' },
    { id:'market', title:'Customer Market', description:'Visit Customer Doors that are open for business.', href:'/market', keywords:'customer door baker shop order buyer business' },
    { id:'buy-file', title:'Buy a File Folder', description:'Choose a File Folder, submit your payment hash, and register after Administrations verifies it.', href:'/file-folder', keywords:'purchase buy file folder client payment trx hash' },
    { id:'movies', title:'Carrier', description:'Explore the free public web, Movie Center and wider Weave ecosystem.', href:'/carrier', keywords:'carrier entertainment watch video movie tiktok youtube funny' },
    { id:'switch', title:'System Switch', description:'Open the shared participation world from any Weave app; normal account permissions apply.', href:'/system-switch/app', keywords:'system switch bridge radiance app ecosystem' },
    { id:'lifestyle', title:'Lifestyle', description:'Explore everyday activities, Sunshine, work and public Carrier without another app installation.', href:'/lifestyle', keywords:'lifestyle ace sunshine employment carrier app ecosystem' },
    { id:'events', title:'Event Ground', description:'See what’s happening in Weave.', href:department ? role==='client' ? '/client/event' : '/event' : '/flame-event', keywords:'flame event burning river country formation' },
    { id:'store', title:'System Store', description:'Find apps and systems distributed through Weave.', href:'/system-store', keywords:'install download apps systems' },
    { id:'help', title:'Support', description:'Find help for the work you’re doing.', href:'/support', keywords:'help contact' },
    { id:'install', title:'Install Weave', description:'Add Weave to your device from its own store.', href:'/download', keywords:'install download company app android iphone pwa' },
    { id:'world', title:'3D Company Grounds', description:'Explore the company environment.', href:'/company-grounds/3d', keywords:'company open world walk 3d' },
    { id:'company', title:'About Weave', description:'Explore departments, online work, company products, physical jobs and Client businesses.', href:'/company-overview', keywords:'company information a time stability hope dream lovely departments lifestyle legion employment products physical jobs services food sunshine mechanized wealth flame how weave works' },
  ]
  return { department, links }
}

export function findCompanyGroundsLinks(links: GroundsLink[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if(!words.length) return links
  return links.filter(link=>{
    const text = [link.title,link.description,link.keywords??''].join(' ').toLowerCase()
    return words.every(word=>text.includes(word))
  })
}
