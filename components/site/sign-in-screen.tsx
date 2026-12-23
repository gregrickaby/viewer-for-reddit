import { Suspense, type ReactNode } from 'react'

import { LandingReader } from '@/components/shell/current-reader'
import { LandingScreen } from '@/components/site/landing-screen'
import {
  LandingPreview,
  SignInButton,
  SignInForm,
  SignInPanel,
} from '@/components/site/landing-sign-in'
import site from '@/components/site/site.module.css'
import { safeNext } from '@/lib/auth/next-param'

interface SignInScreenProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** What the page adds for search engines. */
  children?: ReactNode
}

/** The forms' ids, which the buttons shown until they stream in submit by. */
const TOP_FORM = 'sign-in'
const CLOSING_FORM = 'closing-sign-in'

type SearchParams = Awaited<SignInScreenProps['searchParams']>

function nextFrom(params: SearchParams) {
  return typeof params.next === 'string' ? safeNext(params.next) : undefined
}

async function PreviewLink({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  return <LandingPreview next={nextFrom(await searchParams)} />
}

async function SignIn({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  const params = await searchParams
  return <SignInPanel error={params.error} id={TOP_FORM} next={nextFrom(params)} />
}

async function ClosingSignIn({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  return <SignInForm id={CLOSING_FORM} next={nextFrom(await searchParams)} />
}

/*
 * Without JavaScript the streamed form stays in a hidden element, so this button submits it from
 * outside. A form here would send no `next`.
 */
function SignInFallback({ form }: { form: string }) {
  return (
    <div className={site.signIn}>
      <SignInButton form={form} />
    </div>
  )
}

/** The landing screen, signing in to wherever the address says. */
export function SignInScreen({ searchParams, children }: SignInScreenProps) {
  return (
    <LandingScreen
      closingSignIn={
        <Suspense fallback={<SignInFallback form={CLOSING_FORM} />}>
          <ClosingSignIn searchParams={searchParams} />
        </Suspense>
      }
      preview={
        <Suspense fallback={<LandingPreview />}>
          <PreviewLink searchParams={searchParams} />
        </Suspense>
      }
      signIn={
        <Suspense fallback={<SignInFallback form={TOP_FORM} />}>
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
