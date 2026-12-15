import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { AppPreview } from '@/components/site/app-preview'
import { FaqAnswer } from '@/components/site/faq-answer'
import { JsonLd } from '@/components/site/json-ld'
import { FeatureIcon } from '@/components/site/landing-icons'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { Button } from '@/components/ui/button'
import { safeNext } from '@/lib/auth/next-param'
import { env } from '@/lib/env'
import { FAQ, FEATURES, OPEN_GRAPH, SITE, STEPS, structuredData } from '@/lib/site'

import styles from './page.module.css'

/** The description is the site default (app/layout.tsx). */
export const metadata: Metadata = {
  title: { absolute: SITE.name },
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH, url: '/' },
}

const ERROR_MESSAGES = {
  denied: "Sign-in was cancelled on Reddit. Try again when you're ready.",
  state: 'That sign-in attempt expired or was already used. Please try again.',
  exchange: "Reddit didn't finish signing you in. Please try again in a moment.",
  session_expired: 'Your session ended. Sign in again to pick up where you left off.',
} as const

type ErrorCode = keyof typeof ERROR_MESSAGES

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && value in ERROR_MESSAGES
}

/** Plain GET form so sign-in works before hydration or without JavaScript. */
function SignInForm({ next }: { next?: string }) {
  return (
    <form action="/api/auth/login" className={styles.form} method="get">
      {next ? <input name="next" type="hidden" value={next} /> : null}
      <Button className={styles.cta} size="lg" type="submit">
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

async function PreviewLink({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  return <AppPreview href={signInHref(nextFrom(await searchParams))} />
}

async function SignInPanel({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const params = await searchParams
  const error = isErrorCode(params.error) ? params.error : null
  const next = nextFrom(params)

  return (
    <>
      {error ? (
        <p className={styles.alert} role="alert">
          {ERROR_MESSAGES[error]}
        </p>
      ) : null}
      <SignInForm next={next} />
    </>
  )
}

export default function LandingPage({ searchParams }: PageProps<'/'>) {
  return (
    <SiteShell>
      <JsonLd data={structuredData(env.BASE_URL)} />
      <section aria-labelledby="landing-title" className={`${site.inner} ${styles.hero}`}>
        <div className={styles.heroText}>
          <p className={site.eyebrow}>Free and open source</p>
          <h1 className={site.title} id="landing-title">
            Reddit without ads, algorithms, or age verification.
          </h1>
          <p className={site.lede}>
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
            <a href="https://www.reddit.com/prefs/apps" rel="noopener noreferrer" target="_blank">
              Reddit app settings
            </a>
            .
          </p>
        </div>
        <div className={styles.preview}>
          <Suspense fallback={<AppPreview href={signInHref()} />}>
            <PreviewLink searchParams={searchParams} />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="why-title" className={`${site.inner} ${site.section}`}>
        <h2 className={site.sectionTitle} id="why-title">
          Why use {SITE.name}
        </h2>
        <ul className={site.cards} role="list">
          {FEATURES.map((feature) => (
            <li className={site.card} key={feature.title}>
              <span className={site.icon}>
                <FeatureIcon name={feature.icon} />
              </span>
              <h3 className={site.cardTitle}>{feature.title}</h3>
              <p className={site.cardText}>{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="how-title"
        className={`${site.inner} ${site.section}`}
        id="how-it-works"
      >
        <h2 className={site.sectionTitle} id="how-title">
          How it works
        </h2>
        <ol className={styles.steps} role="list">
          {STEPS.map((step) => (
            <li className={styles.step} key={step.title}>
              <h3 className={site.cardTitle}>{step.title}</h3>
              <p className={site.cardText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className={`${site.inner} ${site.section}`}>
        <h2 className={site.sectionTitle} id="faq-title">
          Frequently asked questions
        </h2>
        <div className={site.faq}>
          {FAQ.map((item) => (
            <details className={site.faqItem} key={item.question}>
              <summary className={site.faqQuestion}>{item.question}</summary>
              <p className={site.faqAnswer}>
                <FaqAnswer parts={item.answer} />
              </p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="closing-title" className={`${site.inner} ${site.section}`}>
        <div className={site.closing}>
          <h2 className={site.sectionTitle} id="closing-title">
            Read Reddit without ads
          </h2>
          <p className={site.lede}>Sign in with your Reddit account to start.</p>
          <SignInForm />
          <p className={site.note}>
            See <Link href="/about">what the site records</Link>, or{' '}
            <a href={SITE.links.github} rel="noopener noreferrer" target="_blank">
              view the code on GitHub
            </a>
            .
          </p>
        </div>
      </section>
    </SiteShell>
  )
}
