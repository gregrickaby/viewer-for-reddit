import Link from 'next/link'
import type { ReactNode } from 'react'

import { FactTiles } from '@/components/design/ui/fact-tiles'
import { QuestionList } from '@/components/design/ui/question-list'
import { FaqAnswer } from '@/components/site/faq-answer'
import { FeatureIcon } from '@/components/site/landing-icons'
import { REDDIT_APPS } from '@/components/site/landing-sign-in'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { FAQ, FEATURES, SITE, STEPS } from '@/lib/site'

/** The signed-out home page. The parts that read the address are slots. */
export function LandingScreen({
  children,
  closingSignIn,
  preview,
  signIn,
}: {
  /** What the page adds for search engines. */
  children?: ReactNode
  closingSignIn: ReactNode
  preview: ReactNode
  signIn: ReactNode
}) {
  return (
    <SiteShell>
      {children}
      <div className={site.content}>
        <section aria-labelledby="landing-title" className={site.hero}>
          <div className={site.heroText}>
            <p className={site.eyebrow}>Free and open source</p>
            <h1 id="landing-title">{`${SITE.name}: ${SITE.tagline}`}</h1>
            <p className={site.lead}>
              {SITE.name} is a free website for reading Reddit. Sign in with your Reddit account to
              see your home feed, communities, and saved posts in the order you choose. You can
              vote, comment, and follow people too.
            </p>

            {signIn}

            <p className={site.note}>
              Reddit ended public API access in June 2026, so you need to sign in before this site
              can show you anything. You approve access on reddit.com, and your password stays
              there. You can remove access anytime in your{' '}
              <a href={REDDIT_APPS} rel="noopener noreferrer" target="_blank">
                Reddit app settings
              </a>
              .
            </p>
          </div>
          <div className={site.preview}>{preview}</div>
        </section>

        <section aria-labelledby="why-title" className={site.section}>
          <h2 id="why-title">Why use {SITE.name}</h2>
          <FactTiles
            items={FEATURES.map(({ icon, title, text }) => ({
              icon: <FeatureIcon name={icon} />,
              title,
              body: <p>{text}</p>,
            }))}
          />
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
              answer: (
                <p>
                  <FaqAnswer parts={answer} />
                </p>
              ),
            }))}
          />
        </section>

        <section aria-labelledby="closing-title" className={site.closing}>
          <h2 id="closing-title">Read Reddit without ads</h2>
          <p className={site.lead}>Sign in with your Reddit account to start.</p>
          {closingSignIn}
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
