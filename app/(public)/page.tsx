import type { Metadata } from 'next'
import { Suspense } from 'react'

import { LandingReader } from '@/components/shell/current-reader'
import { JsonLd } from '@/components/site/json-ld'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInForm, SignInPanel } from '@/components/site/landing-sign-in'
import { safeNext } from '@/lib/auth/next-param'
import { env } from '@/lib/env'
import { HOME_TITLE, OPEN_GRAPH, TWITTER, structuredData } from '@/lib/site'

/** The description is the site default (app/layout.tsx). */
export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH, title: HOME_TITLE, url: '/' },
  twitter: { ...TWITTER, title: HOME_TITLE },
}

type SearchParams = Awaited<PageProps<'/'>['searchParams']>

function nextFrom(params: SearchParams) {
  return typeof params.next === 'string' ? safeNext(params.next) : undefined
}

async function PreviewLink({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  return <LandingPreview next={nextFrom(await searchParams)} />
}

async function SignIn({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const params = await searchParams
  return <SignInPanel error={params.error} next={nextFrom(params)} />
}

export default function LandingPage({ searchParams }: PageProps<'/'>) {
  return (
    <LandingScreen
      preview={
        <Suspense fallback={<LandingPreview />}>
          <PreviewLink searchParams={searchParams} />
        </Suspense>
      }
      signIn={
        <Suspense fallback={<SignInForm />}>
          <SignIn searchParams={searchParams} />
        </Suspense>
      }
    >
      <JsonLd data={structuredData(env.BASE_URL)} />
      <Suspense fallback={null}>
        <LandingReader />
      </Suspense>
    </LandingScreen>
  )
}
