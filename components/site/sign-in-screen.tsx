import { Suspense, type ReactNode } from 'react'

import { NextInput } from '@/components/islands/next-input'
import { LandingReader } from '@/components/shell/current-reader'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInError, SignInForm } from '@/components/site/landing-sign-in'
import { safeNext } from '@/lib/auth/next-param'

interface SignInScreenProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** What the page adds for search engines. */
  children?: ReactNode
}

const TOP_FORM = 'sign-in'
const CLOSING_FORM = 'closing-sign-in'

type SearchParams = Awaited<SignInScreenProps['searchParams']>

function nextFrom(params: SearchParams) {
  return typeof params.next === 'string' ? safeNext(params.next) : undefined
}

async function PreviewLink({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  return <LandingPreview next={nextFrom(await searchParams)} />
}

async function ErrorNotice({ searchParams }: Pick<SignInScreenProps, 'searchParams'>) {
  return <SignInError error={(await searchParams).error} />
}

async function Next({
  form,
  searchParams,
}: Pick<SignInScreenProps, 'searchParams'> & { form: string }) {
  const next = nextFrom(await searchParams)
  return next ? <NextInput form={form} value={next} /> : null
}

/** A sign-in form that is there at once, with `next` streamed into it. */
function SignIn({ id, searchParams }: Pick<SignInScreenProps, 'searchParams'> & { id: string }) {
  return (
    <SignInForm id={id}>
      <Suspense fallback={null}>
        <Next form={id} searchParams={searchParams} />
      </Suspense>
    </SignInForm>
  )
}

/** The landing screen, signing in to wherever the address says. */
export function SignInScreen({ searchParams, children }: SignInScreenProps) {
  return (
    <LandingScreen
      closingSignIn={<SignIn id={CLOSING_FORM} searchParams={searchParams} />}
      preview={
        <Suspense fallback={<LandingPreview />}>
          <PreviewLink searchParams={searchParams} />
        </Suspense>
      }
      signIn={
        <>
          <Suspense fallback={null}>
            <ErrorNotice searchParams={searchParams} />
          </Suspense>
          <SignIn id={TOP_FORM} searchParams={searchParams} />
        </>
      }
    >
      {children}
      <Suspense fallback={null}>
        <LandingReader />
      </Suspense>
    </LandingScreen>
  )
}
