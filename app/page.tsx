import type { Metadata } from 'next'
import { ProfessionalHomepage } from '@/components/weave/professional-homepage'

export const metadata: Metadata = {
  title: 'Weave of Presence Ltd | Business, work and digital infrastructure',
  description: 'Build a business with a File Folder, work online as a Bridger, or provide products and services in person as an Agent.',
}

/** A focused public company entrance. Mechanized workspaces use their own routes. */
export default function Home() {
  return <ProfessionalHomepage />
}
