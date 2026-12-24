import Link from 'next/link'

import { FactTiles } from '@/components/design/ui/fact-tiles'
import { FeatureIcon } from '@/components/site/landing-icons'
import site from '@/components/site/site.module.css'
import { TopicScreen } from '@/components/site/topic-screen'

const FEATURES = [
  {
    icon: 'read',
    title: 'Pictures',
    text: 'Press one to fill the screen. To get the file, open the original in a new tab.',
  },
  {
    icon: 'star',
    title: 'Galleries',
    text: 'Swipe, or use the arrows, to step through. Captions show under the pictures that have them.',
  },
  {
    icon: 'play',
    title: 'GIFs',
    text: 'They play on their own as you reach them, and you can pause any of them. If your device is set to reduce motion, they wait until you press play.',
  },
  {
    icon: 'live',
    title: 'Reddit videos',
    text: 'Press play to watch, with sound if the video has it. You can change the speed and go full screen. With a mouse or trackpad, you can often pick the quality too.',
  },
  {
    icon: 'share',
    title: 'Videos from other sites',
    text: 'YouTube, Vimeo, Streamable, Redgifs, TikTok, and Twitch clips play inside the post when you press them.',
  },
  {
    icon: 'chat',
    title: 'Pictures in comments',
    text: 'Pictures and GIFs in comments show in the thread, and pictures open full screen too.',
  },
] as const

const QUESTIONS = [
  {
    question: 'Can I view Reddit images without an account?',
    answer: (
      <p>
        Not here. Reddit ended public access to its API in June 2026, so this site needs your Reddit
        account to load posts. If you don&apos;t have one, you can{' '}
        <a href="https://www.reddit.com/register/">register on Reddit</a>.
      </p>
    ),
  },
  {
    question: 'Can I download pictures and videos?',
    answer: (
      <p>
        There&apos;s no download button. Open original shows a picture&apos;s file in a new tab, and
        you can save it from there. Videos don&apos;t have that option.
      </p>
    ),
  },
  {
    question: 'How are NSFW and spoiler posts shown?',
    answer: (
      <p>
        Spoilers stay covered until you press them. NSFW pictures show by default, and you can blur
        them in Settings. This site won&apos;t ask you to verify your age.
      </p>
    ),
  },
  {
    question: 'Does this site store the pictures?',
    answer: (
      <p>
        The pictures you view load straight from Reddit, or from the site that hosts them. When
        someone shares a link to a post, this server uses its picture to draw the link preview, and
        keeps that in memory for a while.
      </p>
    ),
  },
]

export function ImageViewerScreen() {
  return (
    <TopicScreen
      closingLead="Sign in, then open one such as r/pics or r/itookapicture."
      closingNote={
        <>
          Want to know more about reading communities? See the{' '}
          <Link href="/subreddit-viewer">subreddit viewer</Link>.
        </>
      }
      closingTitle="Start with a picture community"
      eyebrow="Reddit image viewer"
      lead="Reddit Viewer shows a post's pictures and videos right in the feed, without ads. Press a picture to see it full screen."
      note="You need a Reddit account to view anything here. You approve access on reddit.com, and your password stays there."
      questions={QUESTIONS}
      title="View Reddit pictures, galleries, and videos"
    >
      <section aria-labelledby="view-title" className={site.section}>
        <h2 id="view-title">What you can view</h2>
        <FactTiles
          items={FEATURES.map(({ icon, title, text }) => ({
            icon: <FeatureIcon name={icon} />,
            title,
            body: <p>{text}</p>,
          }))}
        />
      </section>

      <section aria-labelledby="keys-title" className={site.section}>
        <h2 id="keys-title">Keyboard shortcuts</h2>
        <div className={site.keys}>
          <p className={site.note}>
            To use the video keys, click the video or its play button first. Without a mouse, press
            Tab until you reach the play button, then press Enter.
          </p>
          <ul>
            <li>
              <kbd>Left</kbd> and <kbd>Right</kbd> arrows: previous or next picture in a full-screen
              gallery
            </li>
            <li>
              <kbd>Escape</kbd>: close the full-screen picture
            </li>
            <li>
              <kbd>Space</kbd> or <kbd>K</kbd>: play or pause a video
            </li>
            <li>
              <kbd>M</kbd>: mute or unmute
            </li>
            <li>
              <kbd>F</kbd>: full screen
            </li>
          </ul>
        </div>
      </section>
    </TopicScreen>
  )
}
