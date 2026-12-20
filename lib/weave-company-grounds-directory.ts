export type GroundsLink = {
  id: string
  title: string
  description: string
  href: string
  keywords?: string
}

const roles: Readonly<Record<string, GroundsLink>> = {
  agent: { id:'department', title:'Stability', description:'Sell or distribute food made by Stability in person.', href:'/agent/dashboard', keywords:'my department agents work' },
  bridger: { id:'department', title:'Hope', description:'Find online jobs, open connections and explore opportunities online.', href:'/bridger/dashboard', keywords:'my department bridgers work outreach' },
  client: { id:'department', title:'Dream Lovely', description:'Your Client workspace and File Folder.', href:'/client/dashboard', keywords:'my department client work file folder' },
  admin: { id:'department', title:'A Time', description:'Your Administrations workspace.', href:'/admin/dashboard', keywords:'my department Administrations work' },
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
    { id:'events', title:'Event Ground', description:'See what’s happening in Weave.', href:department ? role==='client' ? '/client/event' : '/event' : '/flame-event', keywords:'flame event burning river country formation' },
    { id:'store', title:'System Store', description:'Find apps and systems distributed through Weave.', href:'/system-store', keywords:'install download apps systems' },
    { id:'help', title:'Support', description:'Find help for the work you’re doing.', href:'/support', keywords:'help contact' },
    { id:'install', title:'Install Weave', description:'Add Weave to your device from its own store.', href:'/download', keywords:'install download company app android iphone pwa' },
    { id:'world', title:'3D Company Grounds', description:'Explore the company environment.', href:'/company-grounds/3d', keywords:'company open world walk 3d' },
    { id:'company', title:'About Weave', description:'Explore online jobs, food distribution and Legion employment.', href:'/company-overview', keywords:'company information a time stability hope dream lovely departments lifestyle legion employment food sunshine mechanized wealth flame how weave works' },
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
