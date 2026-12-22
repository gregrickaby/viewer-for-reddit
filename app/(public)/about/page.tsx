import type { Metadata } from 'next'
import Link from 'next/link'

import { ButtonLink } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { OPEN_GRAPH, SITE, TWITTER } from '@/lib/site'

const description = `How ${SITE.name} works, what it does with your data, and who builds it.`

export const metadata: Metadata = {
  title: 'About',
  description,
  alternates: { canonical: '/about' },
  openGraph: { ...OPEN_GRAPH, title: `About ${SITE.name}`, description, url: '/about' },
  twitter: { ...TWITTER, title: `About ${SITE.name}`, description },
}

const CAPABILITIES = [
  {
    title: 'Read',
    text: 'Open your home feed, Popular, communities, custom feeds, saved posts, and profiles. You can search for communities too.',
  },
  {
    title: 'Join in',
    text: 'Vote, save, comment and reply, join communities, follow people, and build custom feeds.',
  },
  {
    title: 'Copy as Markdown',
    text: 'Copy any post or comment, then paste it into your notes or an AI chat.',
  },
  {
    title: 'Watch',
    text: 'See images, galleries, and GIFs, and play Reddit video with sound.',
  },
  {
    title: 'Follow along',
    text: "See new comments arrive on game, match, and daily threads, and Reddit live thread updates as they're posted.",
  },
  {
    title: 'Find busy threads',
    text: 'The Active page lists the busiest game, match, and daily threads from the last 12 hours.',
  },
] as const

const QUESTIONS = [
  {
    title: 'How is this different from reddit.com?',
    body: (
      <p>
        Think <a href="https://old.reddit.com/">old Reddit</a>, with a modern paint job. There are
        no ads or promoted posts. Your home feed shows only the communities you follow, in the sort
        you pick: Best, Hot, New, Top, or Rising. I won&apos;t ask you to verify your age before
        viewing NSFW posts.
      </p>
    ),
  },
  {
    title: 'Why do I have to sign in?',
    body: (
      <p>
        Reddit ended public access to its API in June 2026. Apps like this one now need your Reddit
        account to show you anything. Reddit&apos;s{' '}
        <a href="https://www.reddit.com/dev/api">API documentation</a> explains how apps get access.
        If you don&apos;t have an account, you can{' '}
        <a href="https://www.reddit.com/register/">register on Reddit</a>.
      </p>
    ),
  },
  {
    title: 'What does the site record?',
    body: (
      <>
        <p>
          You sign in on reddit.com with{' '}
          <a href="https://github.com/reddit-archive/reddit/wiki/oauth2">Reddit&apos;s own login</a>
          , so this site never sees your password. Reddit gives the site access tokens for your
          account. They stay in encrypted cookies in your browser, not in a database. Signing out
          revokes them at Reddit, and you can remove access anytime in your{' '}
          <a href="https://www.reddit.com/prefs/apps">Reddit app settings</a>.
        </p>
        <p>
          I use <a href="https://www.datadoghq.com/">Datadog</a> to find bugs and slow pages. It
          records page views, clicks, errors, and load times, with your browser type and a location
          based on your IP address. I don&apos;t sell your data. Read{' '}
          <a href="https://www.datadoghq.com/legal/privacy/">Datadog&apos;s privacy policy</a> for
          how it handles that data.
        </p>
        <p>I also use Cloudflare Web Analytics to count page views and measure load times.</p>
      </>
    ),
  },
  {
    title: 'Is it free?',
    body: (
      <p>
        Yes, and it has no ads. Donations pay for hosting, the domain, and development tools. See{' '}
        <Link href="/donate">how to donate</Link>.
      </p>
    ),
  },
]

export default function AboutPage() {
  return (
    <SiteShell current="/about">
      <div className={site.content}>
        <section aria-labelledby="about-title" className={site.intro}>
          <h1 id="about-title">About {SITE.name}</h1>
          <p className={site.lead}>
            I built {SITE.name} in 2020 to read Reddit without the clutter. I use it every day, and
            thousands of other people do too.{' '}
            <a href="/api/auth/login">Sign in to start browsing</a>.
          </p>
          <p className={site.note}>It loads fast on phones, tablets, and desktops.</p>
        </section>

        <section aria-labelledby="can-title" className={site.section}>
          <h2 id="can-title">What you can do</h2>
          <FactTiles
            items={CAPABILITIES.map(({ title, text }) => ({ title, body: <p>{text}</p> }))}
          />
        </section>

        <section aria-labelledby="faq-title" className={site.section}>
          <h2 id="faq-title">Frequently asked questions</h2>
          <FactTiles columns={2} items={QUESTIONS} />
        </section>

        <section aria-labelledby="contribute-title" className={site.closing}>
          <h2 id="contribute-title">Contributing</h2>
          <p className={site.lead}>
            The code is <a href={SITE.links.github}>open source</a>. Report bugs and suggest
            features in <a href={SITE.links.issues}>GitHub Issues</a>.
          </p>
          <div className={site.buttons}>
            <ButtonLink href="/donate" size="lg">
              Support the project
            </ButtonLink>
            <ButtonLink
              href={SITE.links.issues}
              rel="noopener noreferrer"
              size="lg"
              target="_blank"
              variant="secondary"
            >
              Report a bug
            </ButtonLink>
          </div>
        </section>
      </div>
    </SiteShell>
  )
}
