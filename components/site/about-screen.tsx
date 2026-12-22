import Link from 'next/link'

import { ButtonLink } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { QuestionList } from '@/components/design/ui/question-list'
import { FeatureIcon } from '@/components/site/landing-icons'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { SITE } from '@/lib/site'

const CAPABILITIES = [
  {
    icon: 'read',
    title: 'Read',
    text: 'Open your home feed, Popular, communities, custom feeds, saved posts, and profiles. Posts open over the page you were on, so you keep your place.',
  },
  {
    icon: 'sort',
    title: 'Search',
    text: "Find posts, communities, and people. You can also search inside a community or a post's comments, or click a flair to see only those posts.",
  },
  {
    icon: 'share',
    title: 'Post',
    text: 'Share text, links, images, galleries, or video, and pick a flair. You can delete your own posts too.',
  },
  {
    icon: 'chat',
    title: 'Join in',
    text: 'Vote, save, comment and reply, join communities, follow people, build custom feeds, and set your own flair.',
  },
  {
    icon: 'play',
    title: 'Watch',
    text: 'See images and galleries full screen, watch GIFs, and play Reddit video with sound. Spotify and SoundCloud links play right in the post.',
  },
  {
    icon: 'live',
    title: 'Follow along',
    text: "See new comments arrive on game, match, and daily threads, and live thread updates as they're posted. The Active page lists the busiest threads from the last 12 hours.",
  },
  {
    icon: 'sparkle',
    title: 'Summarize and translate',
    text: 'If your browser has these built in, as Chrome does, you can summarize a long thread, or translate a post or comment.',
  },
  {
    icon: 'code',
    title: 'Copy as Markdown',
    text: 'Copy any post or comment, then paste it into your notes or an AI chat.',
  },
  {
    icon: 'user',
    title: 'Make it yours',
    text: 'Install it like an app. Pick a light or dark theme, card or compact posts, and whether to blur NSFW media.',
  },
] as const

const QUESTIONS = [
  {
    question: 'How is this different from reddit.com?',
    answer: (
      <p>
        Think <a href="https://old.reddit.com/">old Reddit</a>, with a modern paint job. There are
        no ads or promoted posts. Your home feed shows only the communities you follow, in the sort
        you pick: Best, Hot, New, Top, or Rising. I won&apos;t ask you to verify your age before
        viewing NSFW posts.
      </p>
    ),
  },
  {
    question: 'Why do I have to sign in?',
    answer: (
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
    question: 'What does the site record?',
    answer: (
      <>
        <p>
          You sign in on reddit.com with{' '}
          <a href="https://github.com/reddit-archive/reddit/wiki/oauth2">Reddit&apos;s own login</a>
          , so this site never sees your password. Reddit gives the site access tokens for your
          account. They stay in encrypted cookies in your browser, not in a database. Signing out
          revokes them at Reddit, and you can remove access anytime in your{' '}
          <a href="https://www.reddit.com/prefs/apps">Reddit app settings</a>. Reddit puts
          commenters&apos; pictures under its private messages permission, so it asks you for that
          too. The app never reads or sends your messages. To load pages faster, the server keeps
          your lists in memory for up to 30 minutes. Signing out clears them.
        </p>
        <p>
          I use <a href="https://www.datadoghq.com/">Datadog</a> to find bugs and slow pages. It
          records page views, clicks, errors, and load times, with your browser type and a location
          based on your IP address. I also use Cloudflare Web Analytics to count page views and
          measure load times. I don&apos;t sell your data. Read{' '}
          <a href="https://www.datadoghq.com/legal/privacy/">Datadog&apos;s privacy policy</a> for
          how it handles that data.
        </p>
      </>
    ),
  },
  {
    question: 'Is it free?',
    answer: (
      <p>
        Yes, and it has no ads. Donations pay for hosting, the domain, and development tools. See{' '}
        <Link href="/donate">how to donate</Link>.
      </p>
    ),
  },
]

export function AboutScreen() {
  return (
    <SiteShell current="/about">
      <div className={site.content}>
        <section aria-labelledby="about-title" className={site.intro}>
          <p className={site.eyebrow}>About</p>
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
            columns={2}
            items={CAPABILITIES.map(({ icon, title, text }) => ({
              icon: <FeatureIcon name={icon} />,
              title,
              body: <p>{text}</p>,
            }))}
          />
        </section>

        <section aria-labelledby="faq-title" className={site.section}>
          <h2 id="faq-title">Frequently asked questions</h2>
          <QuestionList items={QUESTIONS} />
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
