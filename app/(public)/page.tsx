import type { Metadata } from 'next'

import { JsonLd } from '@/components/site/json-ld'
import { SignInScreen } from '@/components/site/sign-in-screen'
import { env } from '@/lib/env'
import { HOME_TITLE, OPEN_GRAPH, TWITTER, structuredData } from '@/lib/site'

/** The description is the site default (app/layout.tsx). */
export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH, title: HOME_TITLE, url: '/' },
  twitter: { ...TWITTER, title: HOME_TITLE },
}

export default function LandingPage({ searchParams }: PageProps<'/'>) {
  return (
    <SignInScreen searchParams={searchParams}>
      <JsonLd data={structuredData(env.BASE_URL)} />
    </SignInScreen>
  )
}
