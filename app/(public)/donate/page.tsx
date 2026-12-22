import type { Metadata } from 'next'

import { DonateScreen } from '@/components/site/donate-screen'
import { OPEN_GRAPH, SITE, TWITTER } from '@/lib/site'

const description = `Support ${SITE.name}. Donations pay for hosting and keep it free and ad-free.`

export const metadata: Metadata = {
  title: 'Donate',
  description,
  alternates: { canonical: '/donate' },
  openGraph: { ...OPEN_GRAPH, title: `Support ${SITE.name}`, description, url: '/donate' },
  twitter: { ...TWITTER, title: `Support ${SITE.name}`, description },
}

export default function DonatePage() {
  return <DonateScreen />
}
