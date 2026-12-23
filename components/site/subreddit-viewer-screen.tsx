import Link from 'next/link'

import { FactTiles } from '@/components/design/ui/fact-tiles'
import { FeatureIcon } from '@/components/site/landing-icons'
import site from '@/components/site/site.module.css'
import { TopicScreen } from '@/components/site/topic-screen'

const STEPS = [
  {
    title: 'Sign in on Reddit',
    text: 'Press the button, then approve access on reddit.com.',
  },
  {
    title: 'Find a community',
    text: "Type its name in the search box, or pick one you've joined from your Communities page.",
  },
  {
    title: 'Pick a sort',
    text: 'Choose Hot, New, Top, or Rising. Top can cover the past hour, day, week, month, year, or all time.',
  },
]

const FEATURES = [
  {
    icon: 'read',
    title: 'Go straight to one',
    text: "Add a community's name to the address, such as reddit-viewer.com/r/woodworking.",
  },
  {
    icon: 'sort',
    title: 'Combine communities',
    text: 'Put a plus sign between names, such as /r/woodworking+DIY, to read them as one feed. You can combine up to 25.',
  },
  {
    icon: 'star',
    title: 'Save a custom feed',
    text: 'Group communities under one name and come back to them anytime.',
  },
  {
    icon: 'share',
    title: 'Filter by flair',
    text: 'Click a flair to see only the posts that have it.',
  },
  {
    icon: 'code',
    title: 'Search inside it',
    text: "Search one community's posts instead of all of Reddit.",
  },
  {
    icon: 'user',
    title: 'Check the rules',
    text: "The sidebar shows the community's description and rules. You can join or leave from there too.",
  },
] as const

const QUESTIONS = [
  {
    question: 'Can I view a subreddit without a Reddit account?',
    answer: (
      <p>
        Not here. Reddit ended public access to its API in June 2026, so this site needs your Reddit
        account to show you anything. If you don&apos;t have one, you can{' '}
        <a href="https://www.reddit.com/register/">register on Reddit</a>.
      </p>
    ),
  },
  {
    question: 'Can I open a private subreddit?',
    answer: (
      <p>
        Only if your Reddit account has access to it. If it doesn&apos;t, you&apos;ll see a message
        that the community is private.
      </p>
    ),
  },
  {
    question: 'What about quarantined subreddits?',
    answer: (
      <p>
        Reddit asks you to opt in to those first. The page links to reddit.com, where you can do
        that.
      </p>
    ),
  },
  {
    question: 'Do r/popular and r/all work?',
    answer: <p>Yes. Both open as feeds you can sort.</p>,
  },
  {
    question: 'Can I fit more posts on the screen?',
    answer: (
      <p>
        Yes. Switch from cards to the compact view, which shows each post in a short row. More posts
        load as you scroll.
      </p>
    ),
  },
]

export function SubredditViewerScreen() {
  return (
    <TopicScreen
      closingLead="Sign in with your Reddit account to start."
      closingNote={
        <>
          Here for the pictures? See the{' '}
          <Link href="/reddit-image-viewer">Reddit image viewer</Link>.
        </>
      }
      closingTitle="Open your first subreddit"
      eyebrow="Subreddit viewer"
      lead="Reddit Viewer is a free website for reading subreddits. Sign in with your Reddit account, open a community, and sort its posts the way you like."
      note="Reddit requires apps like this one to use your account, so you need to sign in before you can read. You approve access on reddit.com, and your password stays there."
      questions={QUESTIONS}
      title="Read subreddits without ads"
    >
      <section aria-labelledby="open-title" className={site.section}>
        <h2 id="open-title">Open a subreddit</h2>
        <FactTiles
          items={STEPS.map(({ title, text }) => ({ title, body: <p>{text}</p> }))}
          numbered
        />
      </section>

      <section aria-labelledby="can-title" className={site.section}>
        <h2 id="can-title">What you can do in a subreddit</h2>
        <FactTiles
          items={FEATURES.map(({ icon, title, text }) => ({
            icon: <FeatureIcon name={icon} />,
            title,
            body: <p>{text}</p>,
          }))}
        />
      </section>
    </TopicScreen>
  )
}
