/*
 * The site's name, copy, and outside links: one place for metadata, the
 * brand, and the About and Donate pages. Plain data, so any component may
 * import it.
 */

import type { Metadata } from 'next'

export const SITE = {
  name: 'Reddit Viewer',
  tagline: 'Browse Reddit without ads, algorithms, or age verification',
  description:
    'Reddit Viewer is a free, open-source way to browse Reddit without ads, algorithms, or age verification. Sign in with your Reddit account.',
  author: { name: 'Greg Rickaby', url: 'https://gregrickaby.com' },
  links: {
    github: 'https://github.com/gregrickaby/viewer-for-reddit',
    issues: 'https://github.com/gregrickaby/viewer-for-reddit/issues',
  },
  donate: [
    {
      label: 'Buy Me a Coffee',
      handle: 'gregrickaby',
      href: 'https://buymeacoffee.com/gregrickaby',
    },
    { label: 'Venmo', handle: '@GregRickaby', href: 'https://venmo.com/u/GregRickaby' },
    { label: 'PayPal', handle: 'GregRickaby', href: 'https://www.paypal.com/paypalme/GregRickaby' },
  ],
} as const

/** The icons of the signed-out pages' cards (`components/site/landing-icons.tsx`). */
export type FeatureIconName =
  | 'no-ads'
  | 'no-id'
  | 'sort'
  | 'live'
  | 'star'
  | 'chat'
  | 'sparkle'
  | 'user'
  | 'lock'
  | 'read'
  | 'play'
  | 'server'
  | 'code'
  | 'heart'
  | 'bug'
  | 'share'

/** The landing page's reasons to sign in: an icon, a short title and one sentence each. */
export const FEATURES: ReadonlyArray<{ icon: FeatureIconName; title: string; text: string }> = [
  {
    icon: 'no-ads',
    title: 'No ads',
    text: "You won't see promoted posts, and this site doesn't sell ad space.",
  },
  {
    icon: 'no-id',
    title: 'No age verification',
    text: "We won't ask you to verify your age before viewing NSFW posts.",
  },
  {
    icon: 'sort',
    title: 'No algorithm',
    text: 'Your home feed shows only the communities you follow. Sort it by Best, Hot, New, Top, or Rising.',
  },
  {
    icon: 'live',
    title: 'Live comments',
    text: "Sort a game or daily thread by New, and new comments appear about every 15 seconds. You don't need to reload.",
  },
  {
    icon: 'star',
    title: 'Active threads',
    text: 'The Active page lists the busiest game, match, and daily threads from the last 12 hours.',
  },
  {
    icon: 'live',
    title: 'Reddit live threads',
    text: "Open a Reddit live thread here, and new updates appear as they're posted.",
  },
  {
    icon: 'sparkle',
    title: 'Copy as Markdown',
    text: 'Copy any post or comment, then paste it into your notes or an AI chat.',
  },
  {
    icon: 'user',
    title: 'Your account',
    text: 'Your subscriptions, saved posts, and votes are here when you sign in.',
  },
  {
    icon: 'lock',
    title: 'Secure sign-in',
    text: 'You sign in on reddit.com, so this site never sees your password.',
  },
]

/** Invented posts for the home page's picture of a feed, so it needs no one else's content. */
export const SAMPLE_POSTS = [
  {
    community: 'woodworking',
    age: '5h',
    title: "I rebuilt my grandfather's workbench from reclaimed oak",
    score: '2.4K',
    comments: '184',
  },
  {
    community: 'AskReddit',
    age: '3h',
    title: 'What small habit made your mornings better?',
    score: '1.1K',
    comments: '962',
  },
  {
    community: 'selfhosted',
    age: '7h',
    title: 'My home server now runs on a Raspberry Pi and a spare hard drive',
    score: '864',
    comments: '73',
  },
] as const

/** How it works, in order. */
export const STEPS = [
  {
    title: 'Sign in on Reddit',
    text: 'Press the button, then approve access on reddit.com.',
  },
  {
    title: 'Choose what to read',
    text: 'Open your home feed, a community, or a custom feed, then pick how to sort it.',
  },
  {
    title: 'Join in',
    text: "Vote, save, comment, and reply. You'll see each change right away.",
  },
] as const

/** A link inside an FAQ answer: to a page on this site, or out to a service or its documentation. */
export type FaqLink =
  | { text: string; href: string; page?: undefined }
  | { text: string; page: '/about' | '/donate'; href?: undefined }

const REDDIT_OAUTH = 'https://github.com/reddit-archive/reddit/wiki/oauth2'
const REDDIT_APPS = 'https://www.reddit.com/prefs/apps'

/**
 * FAQ answers as text and links, so the landing page can point readers to the
 * services and documentation each answer names, without any raw HTML.
 */
export const FAQ: ReadonlyArray<{
  question: string
  answer: ReadonlyArray<string | FaqLink>
}> = [
  {
    question: 'What is a Reddit viewer?',
    answer: [
      "A Reddit viewer is a website or app for reading Reddit without using Reddit's own site or app. This one shows your home feed, communities, comments, and saved posts without ads. You sign in with your own Reddit account, so you can vote, save, and reply too.",
    ],
  },
  {
    question: 'How is this different from reddit.com?',
    answer: [
      'Think ',
      { text: 'old Reddit', href: 'https://old.reddit.com/' },
      ", with a modern paint job. There are no ads or promoted posts. Your home feed shows only the communities you follow, in the sort you pick. We won't ask you to verify your age before viewing NSFW posts.",
    ],
  },
  {
    question: 'Why do I have to sign in?',
    answer: [
      "Reddit ended public access to its API in June 2026. Apps like this one now need your Reddit account to show you anything. Reddit's ",
      { text: 'API documentation', href: 'https://www.reddit.com/dev/api' },
      " explains how apps get access. If you don't have an account, you can ",
      { text: 'register on Reddit', href: 'https://www.reddit.com/register/' },
      '.',
    ],
  },
  {
    question: 'Is my data safe?',
    answer: [
      "You sign in through Reddit's ",
      { text: 'official OAuth2 flow', href: REDDIT_OAUTH },
      ', so this site never sees your password. Your access tokens stay in encrypted cookies in your browser, and you can remove access anytime in your ',
      { text: 'Reddit app settings', href: REDDIT_APPS },
      '. The ',
      { text: 'About page', page: '/about' },
      ' lists what the site records.',
    ],
  },
  {
    question: 'Is it free?',
    answer: [
      'Yes, and it has no ads. Donations pay for hosting, the domain, and development tools. See ',
      { text: 'how to donate', page: '/donate' },
      '.',
    ],
  },
  {
    question: 'Do comments update on their own?',
    answer: [
      'Yes, if the thread is sorted by New and less than two days old. About every 15 seconds, new comments appear above the thread. Edits to the post, such as a live score, appear too. You can pause updates anytime. Game and match threads open sorted by New, and the Active page in the sidebar lists the busiest ones.',
    ],
  },
  {
    question: 'Does it support Reddit live threads?',
    answer: [
      "Yes. Links to Reddit live threads open here, and new updates appear as they're posted. Most game threads are ordinary posts, so they use live comments instead.",
    ],
  },
  {
    question: 'Does it work on my phone?',
    answer: ['Yes, and on tablets and desktops too. It has light and dark modes.'],
  },
  {
    question: 'Can I run my own copy?',
    answer: [
      'Yes. The code is open source on ',
      { text: 'GitHub', href: SITE.links.github },
      ', and the ',
      { text: 'README', href: `${SITE.links.github}#setup` },
      ' lists the setup steps. Create your own app on ',
      { text: "Reddit's app page", href: REDDIT_APPS },
      ', then add your keys.',
    ],
  },
]

/** Shown in every public page footer. */
export const DISCLAIMER = `${SITE.name} is an independent project, not affiliated with Reddit, Inc. "Reddit" and the Snoo logo are trademarks of Reddit, Inc.`

/** The link-preview image (public/social-share.png). */
export const SHARE_IMAGE = {
  url: '/social-share.png',
  width: 1200,
  height: 630,
  alt: SITE.name,
  type: 'image/png',
} as const

/** The home page's title in search results, link previews, and Twitter cards. */
export const HOME_TITLE = `${SITE.name}: Browse Reddit Without Ads`

/**
 * Open Graph fields every page shares. Next merges metadata shallowly, so a
 * page that sets `openGraph` spreads this in rather than losing it. (The
 * `opengraph-image` file convention doesn't help here: a page's own
 * `openGraph` replaces the image it adds.)
 */
export const OPEN_GRAPH = {
  type: 'website',
  locale: 'en_US',
  siteName: SITE.name,
  title: SITE.name,
  description: SITE.description,
  images: [SHARE_IMAGE],
} satisfies Metadata['openGraph']

/** Twitter card fields, shared like `OPEN_GRAPH`: a page that sets `twitter` replaces the layout's whole object. */
export const TWITTER = {
  card: 'summary_large_image',
  title: SITE.name,
  description: SITE.description,
  images: [SHARE_IMAGE],
} satisfies Metadata['twitter']

/** Pages anyone can open without signing in: the only ones search engines see. */
export const PUBLIC_PAGES = [
  '/',
  '/subreddit-viewer',
  '/reddit-image-viewer',
  '/about',
  '/donate',
] as const

/**
 * Prefixes that need a Reddit session: the signed-in shell and the API routes.
 * `robots.txt` disallows them, and the proxy sends signed-out readers of them to
 * sign in. Anything else is either public or an address the site doesn't have,
 * and gets the 404 page. Add a prefix here when you add a signed-in route.
 */
export const PRIVATE_PREFIXES = [
  '/active',
  '/api/',
  '/home',
  '/live/',
  '/m/',
  '/multis',
  '/r/',
  '/saved',
  '/search',
  '/settings',
  '/submit',
  '/subreddits',
  '/user/',
] as const

/** Whether a path is under a signed-in prefix: `/home` and `/home/x`, but not `/homes`. */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((prefix) => {
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
    return pathname === base || pathname.startsWith(`${base}/`)
  })
}

/** Schema.org data for the landing page: what the site is and who makes it. */
export function structuredData(baseUrl: string) {
  const url = new URL('/', baseUrl).href
  const author = { '@type': 'Person', name: SITE.author.name, url: SITE.author.url }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${url}#website`,
        url,
        name: SITE.name,
        description: SITE.description,
        inLanguage: 'en',
        publisher: author,
      },
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        url,
        name: SITE.name,
        description: SITE.description,
        applicationCategory: 'SocialNetworkingApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        author,
        sameAs: [SITE.links.github],
      },
    ],
  }
}
