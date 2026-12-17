import type { Request } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * A post page links to itself many times (comment sorts, every comment's Link, more
 * replies). Next preloads links in view, and a preload of the same post gets a 307
 * from Next (proxy.ts removes Next-Url there, which changes the `_rsc` hash). Those
 * links must not preload, so scrolling a long thread stays quiet.
 */

const THREAD = '/r/pics/comments/e2elong/long_thread'
const MIN_COMMENTS = 30
/** Same-post preloads allowed while scrolling the thread: none are expected. */
const MAX_SAME_POST_PRELOADS = 0

test.describe('scrolling a long thread opened from a direct link', () => {
  test('preloads no link to the same post and sees no redirects', async ({ signedIn: page }) => {
    const preloads: string[] = []
    const redirects: string[] = []
    const isPreload = async (request: Request) => {
      const headers = await request.allHeaders()
      return 'next-router-prefetch' in headers || 'next-router-segment-prefetch' in headers
    }
    const samePost = (url: string) => new URL(url).pathname.startsWith(THREAD)
    page.on('request', async (request) => {
      if (await isPreload(request)) preloads.push(request.url())
    })
    page.on('response', (response) => {
      if (response.status() === 307 && samePost(response.url())) redirects.push(response.url())
    })

    await page.goto(THREAD)
    const comments = page.locator('#comments article')
    await expect(comments.first()).toBeVisible()
    expect(await comments.count()).toBeGreaterThanOrEqual(MIN_COMMENTS)

    // Step down the page so every link passes through the viewport.
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y <= height; y += 400) {
      await page.evaluate((top) => window.scrollTo(0, top), y)
      await page.waitForTimeout(50)
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1000)

    // Not vacuous: links elsewhere on the page were preloaded during the run.
    const others = preloads.filter((url) => !samePost(url))
    expect(others.length).toBeGreaterThan(0)

    const same = preloads.filter(samePost)
    expect(same.length, same.join('\n')).toBeLessThanOrEqual(MAX_SAME_POST_PRELOADS)
    expect(redirects, redirects.join('\n')).toEqual([])
  })
})
