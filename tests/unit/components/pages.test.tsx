import { Window } from 'happy-dom'
import { describe, expect, it, vi } from 'vitest'

import { FAQ, SAMPLE_POSTS } from '@/lib/site'
import { renderServer } from '@/tests/helpers/render-server'

vi.mock('next/font/google', () => ({
  Reddit_Sans: () => ({ variable: 'font-sans-var' }),
}))
// The landing page asks who is reading, to tell the reader's other tabs.
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => null) }))

const { default: LandingPage, metadata: landingMetadata } = await import('@/app/(public)/page')
const { JsonLd } = await import('@/components/site/json-ld')
const { default: RootLayout, metadata: rootMetadata } = await import('@/app/layout')

const { default: AboutPage, metadata: aboutMetadata } = await import('@/app/(public)/about/page')
const { default: DonatePage, metadata: donateMetadata } = await import('@/app/(public)/donate/page')
const { default: SubredditPage, metadata: subredditMetadata } =
  await import('@/app/(public)/subreddit-viewer/page')
const { default: ImagePage, metadata: imageMetadata } =
  await import('@/app/(public)/reddit-image-viewer/page')
const { default: robots } = await import('@/app/robots')
const { default: sitemap } = await import('@/app/sitemap')
const { default: manifest } = await import('@/app/manifest')
const { metadata: shellMetadata } = await import('@/app/(app)/layout')

const params = (value: Record<string, string | string[]>) => Promise.resolve(value)

describe('landing page', () => {
  it('calls itself a Reddit viewer in the title, hero, and FAQ', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(landingMetadata.title).toEqual({ absolute: 'Reddit Viewer: Browse Reddit Without Ads' })
    expect(html).toContain('Reddit Viewer')
    expect(html).toContain('What is a Reddit viewer?')
  })

  it('titles the home page the same in search, Open Graph, and Twitter', () => {
    const title = 'Reddit Viewer: Browse Reddit Without Ads'
    expect(landingMetadata.title).toEqual({ absolute: title })
    expect(landingMetadata.openGraph).toMatchObject({ title })
    expect(landingMetadata.twitter).toMatchObject({ title })
  })

  it('offers a no-JS sign-in form', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('action="/api/auth/login" method="get"')
    expect(html).toContain('Sign in with Reddit')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('name="next"')
  })

  it.each([
    ['denied', 'Sign-in was cancelled'],
    ['state', 'expired or was already used'],
    ['exchange', 'didn&#x27;t finish signing you in'],
    ['session_expired', 'Your session ended'],
  ])('explains error=%s', async (error, message) => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({ error })} />,
    )
    expect(html).toContain('role="alert"')
    expect(html).toContain(message)
  })

  it.each(['toString', 'constructor', '__proto__'])(
    'ignores error=%s, which names no error',
    async (error) => {
      const html = await renderServer(
        <LandingPage params={Promise.resolve({})} searchParams={params({ error })} />,
      )
      expect(html).not.toContain('role="alert"')
      expect(html).toContain('action="/api/auth/login"')
    },
  )

  it('says where to remove the app when Reddit did not confirm the revocation', async () => {
    const html = await renderServer(
      <LandingPage
        params={Promise.resolve({})}
        searchParams={params({ error: 'revoke_failed' })}
      />,
    )
    expect(html).toMatch(/role="alert".*href="https:\/\/www\.reddit\.com\/prefs\/apps"/s)
  })

  it('ignores unknown errors and carries a safe `next` through', async () => {
    const html = await renderServer(
      <LandingPage
        params={Promise.resolve({})}
        searchParams={params({ error: 'weird', next: '/r/pics?sort=top' })}
      />,
    )
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('name="next" value="/r/pics?sort=top"')
  })

  it('lists why to sign in, and offers a second sign-in below', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('Why use <!-- -->Reddit Viewer')
    for (const title of ['No ads', 'No algorithm', 'Copy as Markdown', 'No age verification']) {
      expect(html).toContain(`>${title}</h3>`)
    }
    expect(html.match(/action="\/api\/auth\/login"/g)).toHaveLength(2)
    expect(html).toContain('Read Reddit without ads')
  })

  it('explains how it works and answers common questions in plain HTML', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('id="how-it-works"')
    expect(html.match(/<details/g)).toHaveLength(9)
    expect(html).toContain('Do comments update on their own?')
    expect(html).toContain('Does it support Reddit live threads?')
    expect(html).toContain('Why do I have to sign in?')
    expect(html).toContain('Reddit ended public access to its API in June 2026.')
    expect(html).toContain('with a modern paint job.')
    expect(html).not.toContain('nextjs.org')
    // One h1, with the sections below it as h2s.
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html.match(/<h2/g)?.length).toBeGreaterThanOrEqual(4)
  })

  it('links each FAQ answer to the services and documentation it names', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    for (const href of [
      'https://old.reddit.com/',
      'https://www.reddit.com/dev/api',
      'https://www.reddit.com/register/',
      'https://github.com/reddit-archive/reddit/wiki/oauth2',
      'https://www.reddit.com/prefs/apps',
      'https://github.com/gregrickaby/viewer-for-reddit#setup',
    ]) {
      expect(html).toContain(`<a href="${href}" rel="noopener noreferrer" target="_blank"`)
    }
    // Pages on this site use client links, without opening a new tab.
    expect(html).toMatch(/<a href="\/about">About page<\/a>/)
    expect(html).toMatch(/<a href="\/donate">how to donate<\/a>/)
    expect(html).toContain('then add your keys.')
    expect(html).not.toContain('add its keys')
  })

  it('has a header with About, Donate, and GitHub, and a disclaimer footer', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('aria-label="Site"')
    expect(html).toContain('<footer')
    expect(html).toContain('not affiliated with Reddit, Inc.')
  })

  it('describes the site to search engines with structured data', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1]
    const data = JSON.parse(json ?? 'null')
    expect(data['@context']).toBe('https://schema.org')
    const types = data['@graph'].map((node: { '@type': string }) => node['@type'])
    expect(types).toEqual(['WebSite', 'WebApplication'])
    expect(data['@graph'][0]).toMatchObject({
      url: 'https://localhost:3000/',
      name: 'Reddit Viewer',
    })
    expect(data['@graph'][1]).toMatchObject({ isAccessibleForFree: true })
  })

  it('drops an unsafe or repeated `next`', async () => {
    const unsafe = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({ next: '//evil.com' })} />,
    )
    expect(unsafe).toContain('name="next" value="/home"')
    const repeated = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({ next: ['/a', '/b'] })} />,
    )
    expect(repeated).not.toContain('name="next"')
  })

  it('links the app preview to sign-in, carrying a safe `next` and dropping an unsafe one', async () => {
    // The Suspense fallback is streamed first, so the settled link is the last one.
    const link = (html: string) =>
      [...html.matchAll(/<a [^>]*aria-label="Sign in with Reddit"[^>]*>/g)].at(-1)?.[0]
    const plain = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(link(plain)).toContain('href="/api/auth/login"')
    expect(plain).not.toContain('role="img"')
    // The link is empty and named by its label; the posts it covers are hidden.
    expect(plain).toMatch(/<a aria-label="Sign in with Reddit"[^>]*><\/a>/)
    expect(plain.match(/<div aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(3)

    const safe = await renderServer(
      <LandingPage
        params={Promise.resolve({})}
        searchParams={params({ next: '/r/pics?sort=top' })}
      />,
    )
    expect(link(safe)).toContain('href="/api/auth/login?next=%2Fr%2Fpics%3Fsort%3Dtop"')

    const unsafe = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({ next: '//evil.com' })} />,
    )
    expect(link(unsafe)).toContain('href="/api/auth/login?next=%2Fhome"')
    expect(unsafe).not.toContain('evil.com')
  })
})

describe('public page structure', () => {
  const landing = (value: Record<string, string> = {}) =>
    renderServer(<LandingPage params={Promise.resolve({})} searchParams={params(value)} />)

  const parse = (html: string) => new new Window().DOMParser().parseFromString(html, 'text/html')

  const headings = (html: string) =>
    [...html.matchAll(/<h([1-6])[^>]*>(.*?)<\/h\1>/g)].map((match) => ({
      level: Number(match[1]),
      text: match[2]!.replaceAll('<!-- -->', ''),
    }))

  it('heads each page with one h1 and never skips a heading level', async () => {
    for (const html of [
      await landing(),
      await renderServer(<AboutPage />),
      await renderServer(<DonatePage />),
      await renderServer(<SubredditPage />),
      await renderServer(<ImagePage />),
    ]) {
      const levels = headings(html).map((heading) => heading.level)
      expect(levels[0]).toBe(1)
      expect(levels.filter((level) => level === 1)).toHaveLength(1)
      levels.forEach((level, i) => expect(level - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1))
    }
  })

  it('says what the site is in the h1', async () => {
    expect(headings(await landing())[0]?.text).toBe(
      'Reddit Viewer: Browse Reddit without ads, algorithms, or age verification',
    )
  })

  it('shows every FAQ question and answer, with only the first open', async () => {
    const html = await landing()
    const boxes = [...parse(html).querySelectorAll('details')]
    expect(boxes.map((box) => box.querySelector(':scope > summary')?.textContent)).toEqual(
      FAQ.map((item) => item.question),
    )
    expect(boxes.map((box) => box.hasAttribute('open'))).toEqual(FAQ.map((_, i) => i === 0))
    for (const item of FAQ) {
      const first = item.answer[0] as string
      expect(html).toContain(first.replaceAll("'", '&#x27;'))
    }
  })

  it('draws the sample posts as a picture, with nothing to press inside', async () => {
    const html = await landing()
    // From the last (settled) picture's cover link to the section that follows it.
    const start = html.lastIndexOf('aria-label="Sign in with Reddit"')
    const feed = html.slice(html.indexOf('</a>', start) + 4, html.indexOf('<section', start))
    for (const post of SAMPLE_POSTS) expect(feed).toContain(post.community)
    expect(feed.match(/<div aria-hidden="true"/g)).toHaveLength(SAMPLE_POSTS.length)
    expect(feed).not.toMatch(/<(a|button|input|summary|h[1-6])[ >]|tabindex/)
  })

  it.each([
    ['/about', AboutPage],
    ['/donate', DonatePage],
  ] as const)('marks %s as the current page in the header only', async (path, Page) => {
    const html = await renderServer(<Page />)
    const current = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)]
    expect(current).toHaveLength(1)
    expect(current[0]![0]).toContain(`href="${path}"`)
  })

  it('marks no page as current on Home', async () => {
    expect(await landing()).not.toContain('aria-current')
  })

  it('shows the sign-in message above the form', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({ error: 'denied' })} />,
      // The message and the form settle apart, so each has to stay in its place.
      { progressiveChunkSize: Infinity },
    )
    const page = parse(html)
    const alert = page.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain('Sign-in was cancelled')
    // The hero's own form, not the one in the closing section.
    expect(alert?.nextElementSibling?.getAttribute('action')).toBe('/api/auth/login')
  })

  it('puts the ways to give first on Donate', async () => {
    const titles = headings(await renderServer(<DonatePage />))
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.text)
    expect(titles).toEqual([
      'Ways to give',
      'What donations pay for',
      'Not ready to donate?',
      'Thank you',
    ])
  })
})

describe('root layout', () => {
  it('ships the no-flash theme script on a static <html>', async () => {
    const html = await renderServer(
      <RootLayout params={Promise.resolve({})} post={null}>
        <p>x</p>
      </RootLayout>,
    )
    expect(html).toMatch(/^<!DOCTYPE html><html data-theme="system" lang="en">/)
    expect(html).toContain('rv_theme=(system|light|dark)')
    expect(html).toContain('<body><p>x</p></body>')
  })

  it('only sets search-engine verification when configured', () => {
    expect(rootMetadata.verification).toBeUndefined()
  })
})

describe('site pages', () => {
  it('renders About with sign-in, the source, and the Reddit disclaimer', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).toMatch(/<h1[^>]*>About <!-- -->Reddit Viewer<\/h1>/)
    expect(html).toContain('href="/api/auth/login"')
    expect(html).toContain('href="https://github.com/gregrickaby/viewer-for-reddit"')
    expect(html).toContain('not affiliated with Reddit, Inc.')
  })

  it('tells readers what the site records, and claims no analytics-free page', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).toContain('href="https://www.datadoghq.com/"')
    expect(html).toContain('href="https://www.datadoghq.com/legal/privacy/"')
    expect(html).not.toContain('replay')
    expect(html).not.toContain('analytics scripts')
  })

  it('names Cloudflare Web Analytics among what the site records', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).toContain('Cloudflare Web Analytics')
  })

  it('explains the private messages permission and what the server keeps in memory', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).toContain(
      "Reddit puts commenters' pictures under its private messages permission, so it asks you for that too. The app never reads or sends your messages.".replaceAll(
        "'",
        '&#x27;',
      ),
    )
    expect(html).toContain(
      'To load pages faster, the server keeps your lists in memory for up to 30 minutes. Signing out clears them.',
    )
  })

  it('lists the nine things you can do, in order', async () => {
    const html = await renderServer(<AboutPage />)
    const cards = [
      [
        'Read',
        'Open your home feed, Popular, communities, custom feeds, saved posts, and profiles. Posts open over the page you were on, so you keep your place.',
      ],
      [
        'Search',
        "Find posts, communities, and people. You can also search inside a community or a post's comments, or click a flair to see only those posts.",
      ],
      [
        'Post',
        'Share text, links, images, galleries, or video, and pick a flair. You can delete your own posts too.',
      ],
      [
        'Join in',
        'Vote, save, comment and reply, join communities, follow people, build custom feeds, and set your own flair.',
      ],
      [
        'Watch',
        'See images and galleries full screen, watch GIFs, and play Reddit video with sound. Spotify and SoundCloud links play right in the post.',
      ],
      [
        'Follow along',
        "See new comments arrive on game, match, and daily threads, and live thread updates as they're posted. The Active page lists the busiest threads from the last 12 hours.",
      ],
      [
        'Summarize and translate',
        'If your browser has these built in, as Chrome does, you can summarize a long thread, or translate a post or comment.',
      ],
      [
        'Copy as Markdown',
        'Copy any post or comment, then paste it into your notes or an AI chat.',
      ],
      [
        'Make it yours',
        'Install it like an app. Pick a light or dark theme, card or compact posts, and whether to blur NSFW media.',
      ],
    ] as const
    const positions = cards.map(([title, text]) => {
      expect(html).toContain(
        `<h3 class="title">${title}</h3><p>${text.replaceAll("'", '&#x27;')}</p>`,
      )
      return html.indexOf(`<h3 class="title">${title}</h3>`)
    })
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(html.match(/<h3 class="title">/g)?.length).toBeGreaterThanOrEqual(9)
  })

  it('folds each About question into a details, with the first one open', async () => {
    const html = await renderServer(<AboutPage />)
    const questions = [
      'How is this different from reddit.com?',
      'Why do I have to sign in?',
      'What does the site record?',
      'Is it free?',
    ]
    for (const question of questions)
      expect(html).toContain(`<summary class="summary">${question}</summary>`)
    expect(html.match(/<details class="box"/g)).toHaveLength(questions.length)
    expect(html).toContain(
      '<details class="box" open=""><summary class="summary">How is this different from reddit.com?</summary>',
    )
    expect(html.match(/<details class="box" open=""/g)).toHaveLength(1)
  })

  it('keeps both paragraphs of a two-paragraph answer inside its answer box', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).toContain('<div class="answer"><p>You sign in on reddit.com with')
    expect(html).toContain(
      '</p><p>I use <a href="https://www.datadoghq.com/">Datadog</a> to find bugs and slow pages.',
    )
    expect(html).not.toContain('<p><p')
  })

  it('puts each landing answer in its own paragraph inside its answer box', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('<div class="answer"><p>A Reddit viewer is a website or app')
    expect(html).not.toContain('<p class="answer"')
  })

  it('links the FAQ to the documentation it names', async () => {
    const html = await renderServer(<AboutPage />)
    expect(html).not.toContain('nextjs.org')
    expect(html).not.toContain('Version 10')
    expect(html).toContain('href="https://old.reddit.com/"')
    expect(html).toContain('with a modern paint job.')
    expect(html).toContain('Copy as Markdown')
    expect(html).toContain('href="https://www.reddit.com/dev/api"')
    expect(html).toContain('href="/donate"')
  })

  it('frames About and Donate like the landing page, with cards and a header', async () => {
    for (const page of [<AboutPage key="a" />, <DonatePage key="d" />]) {
      const html = await renderServer(page)
      expect(html).toContain('aria-label="Site"')
      expect(html).toContain('<footer')
      expect(html.match(/<h1/g)).toHaveLength(1)
      expect(html.match(/<h2/g)?.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('tells readers about live comments, active threads, and live threads', async () => {
    const landing = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    for (const title of ['Live comments', 'Active threads', 'Reddit live threads'])
      expect(landing).toContain(title)
    const about = await renderServer(<AboutPage />)
    expect(about).toContain('Follow along')
    expect(about).not.toContain('Find busy threads')
  })

  it('tells readers where their tokens live and how to revoke them', async () => {
    const html = (await renderServer(<AboutPage />)).replaceAll('<!-- -->', '')
    expect(html).toContain('They stay in encrypted cookies in your browser, not in a database.')
    expect(html).toContain('Signing out revokes them at Reddit')
    expect(html).toContain('href="https://www.reddit.com/prefs/apps"')
  })

  it('renders Donate with every way to give', async () => {
    const html = await renderServer(<DonatePage />)
    expect(html).toContain('href="https://buymeacoffee.com/gregrickaby"')
    expect(html).toContain('href="https://venmo.com/u/GregRickaby"')
    expect(html).toContain('href="https://www.paypal.com/paypalme/GregRickaby"')
    expect(html).toContain('Give with <!-- -->Venmo')
    expect(html).toContain('What donations pay for')
  })

  it('links About, Donate, and GitHub from the landing page', async () => {
    const html = await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={params({})} />,
    )
    expect(html).toContain('href="/about"')
    expect(html).toContain('href="/donate"')
    expect(html).toContain('href="https://github.com/gregrickaby/viewer-for-reddit"')
  })

  it('gives each public page its own canonical URL and full Open Graph data', () => {
    for (const [meta, path] of [
      [aboutMetadata, '/about'],
      [donateMetadata, '/donate'],
      [subredditMetadata, '/subreddit-viewer'],
      [imageMetadata, '/reddit-image-viewer'],
    ] as const) {
      expect(meta.alternates?.canonical).toBe(path)
      expect(meta.openGraph).toMatchObject({
        siteName: 'Reddit Viewer',
        url: path,
        images: [{ url: '/social-share.png' }],
      })
    }
  })

  it('gives each public page its own Twitter card text, not the site default', () => {
    for (const meta of [aboutMetadata, donateMetadata, subredditMetadata, imageMetadata]) {
      expect(meta.twitter).toMatchObject({
        card: 'summary_large_image',
        title: (meta.openGraph as { title: string }).title,
        description: meta.description,
        images: [{ url: '/social-share.png' }],
      })
    }
    expect(rootMetadata.twitter).toMatchObject({ title: 'Reddit Viewer' })
  })
})

describe('viewer pages', () => {
  it('lists the keyboard shortcuts as a list of keys', async () => {
    const html = await renderServer(<ImagePage />)
    const list = new new Window().DOMParser()
      .parseFromString(html, 'text/html')
      .querySelector('h2 + div ul')
    expect([...list!.querySelectorAll('kbd')].map((key) => key.textContent)).toEqual([
      'Left',
      'Right',
      'Escape',
      'Space',
      'K',
      'M',
      'F',
    ])
  })
})

describe('JsonLd', () => {
  it('cannot be closed early by a value', async () => {
    const html = await renderServer(<JsonLd data={{ name: '</script><b>x</b>' }} />)
    expect(html).not.toContain('</script><b>')
    const json = />(.*?)<\/script>/.exec(html)?.[1] ?? ''
    expect(JSON.parse(json)).toEqual({ name: '</script><b>x</b>' })
  })
})

describe('SEO', () => {
  it('describes the site at the root without a canonical URL that would leak to every page', () => {
    expect(String(rootMetadata.metadataBase)).toBe('https://localhost:3000/')
    expect(rootMetadata.title).toMatchObject({
      template: '%s · Reddit Viewer',
    })
    expect(rootMetadata.alternates).toBeUndefined()
  })

  it('keeps the signed-in shell out of search indexes', () => {
    expect(shellMetadata.robots).toEqual({ index: false, follow: false })
  })

  it('lets crawlers see only the public pages, and lists them in the sitemap', () => {
    const rules = [robots().rules].flat().find((rule) => rule.userAgent === '*')
    expect(rules).toMatchObject({
      allow: ['/', '/subreddit-viewer', '/reddit-image-viewer', '/about', '/donate'],
    })
    expect(rules?.disallow).toContain('/r/')
    expect(robots().sitemap).toBe('https://localhost:3000/sitemap.xml')
    expect(sitemap().map((entry) => entry.url)).toEqual([
      'https://localhost:3000/',
      'https://localhost:3000/subreddit-viewer',
      'https://localhost:3000/reddit-image-viewer',
      'https://localhost:3000/about',
      'https://localhost:3000/donate',
    ])
    for (const entry of sitemap()) expect(String(entry.lastModified)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('installs with the app icon', () => {
    const app = manifest()
    expect(app).toMatchObject({
      name: 'Reddit Viewer',
      id: '/',
      start_url: '/home',
      scope: '/',
    })
    // Chrome's install prompt wants a 192px and a 512px icon.
    expect(app.icons?.map((icon) => icon.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    )
  })
})

describe('sign-out confirmation', () => {
  it('posts the sign-out, offers to stay, and is kept out of search engines', async () => {
    const { default: SignOutPage, metadata } = await import('@/app/(public)/signout/page')
    const html = await renderServer(<SignOutPage />)
    expect(html).toContain('Sign out?')
    expect(html).toMatch(/<form[^>]*>.*<button[^>]*type="submit"[^>]*>Sign out<\/button>/s)
    expect(html).toContain('Stay signed in')
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })
})
