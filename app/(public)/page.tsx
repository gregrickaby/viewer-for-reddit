import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { SampleFeed } from '@/components/design/feed/sample-feed'
import { Button } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'
import { QuestionList } from '@/components/design/ui/question-list'
import { FaqAnswer } from '@/components/site/faq-answer'
import { JsonLd } from '@/components/site/json-ld'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { safeNext } from '@/lib/auth/next-param'
import { env } from '@/lib/env'
import { FAQ, FEATURES, OPEN_GRAPH, SAMPLE_POSTS, SITE, STEPS, structuredData } from '@/lib/site'

/** The description is the site default (app/layout.tsx). */
export const metadata: Metadata = {
  title: { absolute: SITE.name },
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH, url: '/' },
}

const REDDIT_APPS = 'https://www.reddit.com/prefs/apps'

const ERROR_MESSAGES = {
  denied: "Sign-in was cancelled on Reddit. Try again when you're ready.",
  state: 'That sign-in attempt expired or was already used. Please try again.',
  exchange: "Reddit didn't finish signing you in. Please try again in a moment.",
  session_expired: 'Your session ended. Sign in again to pick up where you left off.',
  revoke_failed: (
    <span>
      You&apos;re signed out, but Reddit didn&apos;t confirm that it removed this app&apos;s access.
      Remove it in your{' '}
      <a href={REDDIT_APPS} rel="noopener noreferrer" target="_blank">
        Reddit app settings
      </a>
      .
    </span>
  ),
} as const

type ErrorCode = keyof typeof ERROR_MESSAGES

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_MESSAGES, value)
}

/** Plain GET form so sign-in works before hydration or without JavaScript. */
function SignInForm({ next }: { next?: string }) {
  return (
    <form action="/api/auth/login" className={site.signIn} method="get">
      {next ? <input name="next" type="hidden" value={next} /> : null}
      <Button size="lg" type="submit">
        Sign in with Reddit
      </Button>
    </form>
  )
}

type SearchParams = Awaited<PageProps<'/'>['searchParams']>

function nextFrom(params: SearchParams) {
  return typeof params.next === 'string' ? safeNext(params.next) : undefined
}

/** The same GET request as the form, as a link, so the preview works without JavaScript. */
function signInHref(next?: string) {
  return next ? `/api/auth/login?${new URLSearchParams({ next })}` : '/api/auth/login'
}

function Preview({ next }: { next?: string }) {
  return <SampleFeed href={signInHref(next)} label="Sign in with Reddit" posts={SAMPLE_POSTS} />
}

async function PreviewLink({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  return <Preview next={nextFrom(await searchParams)} />
}

async function SignInPanel({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const params = await searchParams
  const error = isErrorCode(params.error) ? params.error : null
  const next = nextFrom(params)

  return (
    <>
      {error ? (
        <div className={site.alert} role="alert">
          <Notice>
            <Icon name="spoiler" size={20} />
            {ERROR_MESSAGES[error]}
          </Notice>
        </div>
      ) : null}
      <SignInForm next={next} />
    </>
  )
}

export default function LandingPage({ searchParams }: PageProps<'/'>) {
  return (
    <SiteShell>
      <JsonLd data={structuredData(env.BASE_URL)} />
      <div className={site.content}>
        <section aria-labelledby="landing-title" className={site.intro}>
          <p className={site.note}>Free and open source</p>
          <h1 id="landing-title">{`${SITE.name}: ${SITE.tagline}`}</h1>
          <p className={site.lead}>
            {SITE.name} is a free website for reading Reddit. Sign in with your Reddit account to
            see your home feed, communities, and saved posts in the order you choose. You can vote,
            comment, and follow people too.
          </p>

          <Suspense fallback={<SignInForm />}>
            <SignInPanel searchParams={searchParams} />
          </Suspense>

          <p className={site.note}>
            Reddit ended public API access in June 2026, so you need to sign in before this site can
            show you anything. You approve access on reddit.com, and your password stays there. You
            can remove access anytime in your{' '}
            <a href={REDDIT_APPS} rel="noopener noreferrer" target="_blank">
              Reddit app settings
            </a>
            .
          </p>
        </section>

        <Suspense fallback={<Preview />}>
          <PreviewLink searchParams={searchParams} />
        </Suspense>

        <section aria-labelledby="why-title" className={site.section}>
          <h2 id="why-title">Why use {SITE.name}</h2>
          <FactTiles items={FEATURES.map(({ title, text }) => ({ title, body: <p>{text}</p> }))} />
        </section>

        <section aria-labelledby="how-title" className={site.section} id="how-it-works">
          <h2 id="how-title">How it works</h2>
          <FactTiles
            items={STEPS.map(({ title, text }) => ({ title, body: <p>{text}</p> }))}
            numbered
          />
        </section>

        <section aria-labelledby="faq-title" className={site.section}>
          <h2 id="faq-title">Frequently asked questions</h2>
          <QuestionList
            items={FAQ.map(({ question, answer }) => ({
              question,
              answer: <FaqAnswer parts={answer} />,
            }))}
          />
        </section>

        <section aria-labelledby="closing-title" className={site.closing}>
          <h2 id="closing-title">Read Reddit without ads</h2>
          <p className={site.lead}>Sign in with your Reddit account to start.</p>
          <SignInForm />
          <p className={site.note}>
            See <Link href="/about">what the site records</Link>, or{' '}
            <a href={SITE.links.github} rel="noopener noreferrer" target="_blank">
              view the code on GitHub
            </a>
            .
          </p>
        </section>
      </div>
    </SiteShell>
  )
}
