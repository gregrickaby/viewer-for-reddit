import type { Page, Request } from '@playwright/test'

import { expect, MOCK_URL, test } from './fixtures'

/*
 * A post page links to itself many times (comment sorts, every comment's Link, more
 * replies). Next preloads links in view, and a preload of the same post gets a 307
 * from Next (proxy.ts removes Next-Url there, which changes the `_rsc` hash). Those
 * links must not preload, so scrolling a long thread stays quiet.
 */

const THREAD = '/r/pics/comments/e2elong/long_thread'
const GAME = '/r/pics/comments/e2elive/game_thread'
const MIN_COMMENTS = 30
/** Same-post preloads allowed while scrolling the thread: none are expected. */
const MAX_SAME_POST_PRELOADS = 0

const isPreload = (request: Request) => {
  const headers = request.headers()
  return 'next-router-prefetch' in headers || 'next-router-segment-prefetch' in headers
}

/** Every link preload the page makes, and every redirect answering one. */
function recordPreloads(page: Page) {
  const record = { preloads: [] as string[], redirected: [] as string[], redirects: [] as string[] }
  page.on('request', (request) => {
    if (isPreload(request)) record.preloads.push(request.url())
  })
  page.on('response', (response) => {
    const status = response.status()
    if (status >= 300 && status < 400 && isPreload(response.request())) {
      record.redirected.push(`${status} ${response.url()}`)
    }
    if (status === 307) record.redirects.push(response.url())
  })
  return record
}

/** Steps down the page about 400px at a time so every link passes through the viewport. */
async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y <= height; y += 400) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(50)
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
}

/** Lets the preloads started by the last scroll finish. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
}

test.describe('scrolling a long thread opened from a direct link', () => {
  test('preloads no link to the same post and sees no redirects', async ({ signedIn: page }) => {
    const record = recordPreloads(page)
    const samePost = (url: string) => new URL(url).pathname.startsWith(THREAD)

    await page.goto(THREAD)
    const comments = page.locator('#comments article')
    await expect(comments.first()).toBeVisible()
    expect(await comments.count()).toBeGreaterThanOrEqual(MIN_COMMENTS)

    await scrollThrough(page)
    await settle(page)

    // Not vacuous: links elsewhere on the page were preloaded during the run.
    const others = record.preloads.filter((url) => !samePost(url))
    expect(others.length).toBeGreaterThan(0)

    const same = record.preloads.filter(samePost)
    expect(same.length, same.join('\n')).toBeLessThanOrEqual(MAX_SAME_POST_PRELOADS)
    expect(record.redirects.filter(samePost), record.redirects.join('\n')).toEqual([])
  })
})

/** The path a link points at, as the preload request names it. */
const pathOf = (href: string) => new URL(href, 'http://localhost').pathname.replace(/\/$/, '')

/**
 * Nothing a preload asked for was redirected, and a link in the page's own content
 * (not the sidebar or header, which preload everywhere) was preloaded.
 */
function expectCleanPreloads(record: ReturnType<typeof recordPreloads>, contentHref: string) {
  const target = pathOf(contentHref)
  const seen = record.preloads.map((url) => pathOf(url))
  expect(seen, `the content link ${target} was never preloaded`).toContain(target)
  expect(record.redirected, `Redirected preloads:\n${record.redirected.join('\n')}`).toEqual([])
}

interface PageCase {
  name: string
  path: string
  /** Shows once the content is in. */
  ready: string
  /** A link in the content that Next preloads. */
  link: string
  /** Saves a post in the mock first. */
  seed?: boolean
}

/** Signed-in pages the mock serves. */
const PAGES: PageCase[] = [
  { name: 'home', path: '/home', ready: 'main article', link: 'main article h2 a' },
  { name: 'a subreddit', path: '/r/pics', ready: 'main article', link: 'main article h2 a' },
  { name: 'a profile', path: '/user/spez', ready: 'main article', link: 'main article h2 a' },
  { name: 'saved', path: '/saved', ready: 'main article', link: 'main article h2 a', seed: true },
  {
    name: 'search results',
    path: '/search?q=pics&tab=posts',
    ready: 'main article',
    link: 'main article h2 a',
  },
  { name: 'active threads', path: '/active', ready: 'main h2 a', link: 'main h2 a' },
  {
    name: 'the game thread',
    path: GAME,
    ready: '#comments article',
    link: 'main article a[href^="/user/"]',
  },
]

test.describe('preloads on the main pages', () => {
  for (const { name, path, ready, link, seed } of PAGES) {
    test(`no preload on ${name} is redirected`, async ({ signedIn: page, request }) => {
      if (seed) await request.post(`${MOCK_URL}/api/save`, { form: { id: 't3_e2e0' } })
      const record = recordPreloads(page)
      await page.goto(path)
      await expect(page.locator(ready).first()).toBeVisible()
      const href = await page.locator(link).first().getAttribute('href')
      expect(href, `no content link matching ${link}`).not.toBeNull()
      await scrollThrough(page)
      await settle(page)
      expectCleanPreloads(record, href!)
    })
  }

  test('no preload is redirected on a post opened over the home feed', async ({
    signedIn: page,
  }) => {
    const record = recordPreloads(page)
    const cards = page.locator('main article h2 a')
    await expect(cards.first()).toBeVisible()
    const feedHref = await cards.first().getAttribute('href')
    await settle(page)
    // Short enough that any post scrolls.
    await page.setViewportSize({ width: 1280, height: 400 })
    await cards.first().click()
    await page.waitForURL(/\/comments\//)
    await expect(page.locator('[data-post-stack] #comments article').first()).toBeVisible()
    await settle(page)

    // Without a touch screen the feed under the post is hidden (layout.module.css), so
    // none of its links is in view. This checks that scrolling the post redirects
    // nothing while the feed is still mounted.
    await scrollThrough(page)
    await settle(page)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    expect(await cards.count()).toBeGreaterThan(0)
    expectCleanPreloads(record, feedHref!)
  })
})

test.describe('the redirect check', () => {
  test('lists a preload of the same post that Next redirects', async ({ signedIn: page }) => {
    const record = recordPreloads(page)
    await page.goto(THREAD)
    await expect(page.locator('#comments article').first()).toBeVisible()
    // The request a link preload makes on this page, with a hash that can't match.
    // Like Next's own, it follows the redirect.
    const answer = await page.evaluate(async (url) => {
      const response = await fetch(`${url}?_rsc=wrong`, {
        headers: {
          rsc: '1',
          'next-router-prefetch': '1',
          'next-router-state-tree': encodeURIComponent(
            JSON.stringify(['', { children: ['__PAGE__', {}] }, null, null, 1]),
          ),
          'next-url': url,
        },
      })
      return { redirected: response.redirected, status: response.status }
    }, THREAD)
    expect(answer.redirected, `the server did not redirect (status ${answer.status})`).toBe(true)
    await expect
      .poll(() => record.redirected.filter((entry) => entry.startsWith('307 ')), {
        message: 'the server redirected, but the recorder did not list the 307',
      })
      .toHaveLength(1)
  })
})
