export const WEAVE_OFFICIAL_APPS = [
  { slug: 'weave-field-notes', name: 'Weave Field Notes', shortName: 'Field Notes', summary: 'Capture observations and search your notes. A notebook for field work and everyday ideas.', mode: 'notes', version: '1.0.0', release: 1 },
  { slug: 'weave-workday', name: 'Weave Workday', shortName: 'Workday', summary: 'Build a dated checklist, mark work done and come back to unfinished tasks.', mode: 'checklist', version: '1.0.0', release: 1 },
] as const

export type WeaveOfficialApp = (typeof WEAVE_OFFICIAL_APPS)[number]
export const WEAVE_OFFICIAL_APP_PUBLISHER = 'WEAVE Administrations'
export const WEAVE_OFFICIAL_APP_ICON = '/icon.svg?v=3'

export function getWeaveOfficialApp(slug: string) {
  return WEAVE_OFFICIAL_APPS.find(app => app.slug === slug)
}

export function weaveOfficialAppRoot(app: WeaveOfficialApp) {
  return '/weave-apps/' + app.slug + '/'
}
export function weaveOfficialAppEntry(app: WeaveOfficialApp) {
  return weaveOfficialAppRoot(app) + 'index.html'
}
