import { Suspense, type ReactNode } from 'react'

import { LandingReader } from '@/components/shell/current-reader'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInForm, SignInPanel } from '@/components/site/landing-sign-in'
import { safeNext } from '@/lib/auth/next-param'

interface SignInScreenProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** What the page adds for search engines. */
  children?: ReactNode
}

type SearchParams = Awaited<SignInScreenProps['searchParams']>

function nextFrom(params: SearchParams) {
  return typeof params.next === 'string' ? safeNext(params.next) : undefined
}

async function PreviewLink({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  return <LandingPreview next={nextFrom(await searchParams)} />
}

async function SignIn({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  const params = await searchParams
  return <SignInPanel error={params.error} next={nextFrom(params)} />
}

/** The landing screen, signing in to wherever the address says. */
export function SignInScreen({ searchParams, children }: SignInScreenProps) {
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
      {children}
      <Suspense fallback={null}>
        <LandingReader />
      </Suspense>
    </LandingScreen>
  )
}
