import type { Metadata } from 'next'

import { AboutScreen } from '@/components/site/about-screen'
import { OPEN_GRAPH, SITE, TWITTER } from '@/lib/site'

const description = `How ${SITE.name} works, what it does with your data, and who builds it.`

export const metadata: Metadata = {
  title: 'About',
  description,
  alternates: { canonical: '/about' },
  openGraph: { ...OPEN_GRAPH, title: `About ${SITE.name}`, description, url: '/about' },
  twitter: { ...TWITTER, title: `About ${SITE.name}`, description },
}

export default function AboutPage() {
  return <AboutScreen />
}
