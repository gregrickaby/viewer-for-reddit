import type { Metadata } from 'next'
import { Suspense } from 'react'

import { JsonLd } from '@/components/site/json-ld'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInForm, SignInPanel } from '@/components/site/landing-sign-in'
import { safeNext } from '@/lib/auth/next-param'
import { env } from '@/lib/env'
import { OPEN_GRAPH, SITE, structuredData } from '@/lib/site'

/** The description is the site default (app/layout.tsx). */
export const metadata: Metadata = {
  title: { absolute: SITE.name },
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH, url: '/' },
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
    </LandingScreen>
  )
}
