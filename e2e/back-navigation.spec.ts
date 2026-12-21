import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * Going back from a post brings the feed back where the reader left it. Tagged
 * `@webkit`, so these run in WebKit (Safari's engine, on an iPhone viewport) as
 * well as Chromium.
 */

const titles = (page: Page) => page.locator('main article h2 a')

/** Loads the whole mock home feed, stops halfway down, and opens a post in view. */
async function openPostMidFeed(page: Page) {
  await expect(titles(page).first()).toBeVisible()
  const end = page.getByText("You've reached the end.")
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(end).toBeVisible({ timeout: 500 })
  }).toPass()

  // Open the post under the middle of the screen, as a tap would. Chromium can report
  // stale positions for posts it skipped (`content-visibility`), so a search by position
  // can pick one far off screen. Hit testing finds nothing while a view transition
  // runs, so this retries.
  await page.evaluate(() =>
    window.scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)),
  )
  await expect(async () => {
    const tapped = await page.evaluate(() => {
      const post = document
        .elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
        ?.closest('ol[role="list"] > li')
      const link = post?.querySelector('h2 a')
      if (!link) return false
      link.setAttribute('data-tap', '')
      window.scrollBy(0, link.getBoundingClientRect().top - 200)
      return true
    })
    expect(tapped).toBe(true)
  }).toPass()
  const link = page.locator('main article h2 a[data-tap]')
  await expect(link).toBeInViewport()
  // Skipped posts near the screen render at their real height, and scroll anchoring
  // moves scrollY to keep the view still. Read the spot once that settles.
  const left = await page.evaluate(async () => {
    let last = -1
    for (let same = 0; same < 3;) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      same = window.scrollY === last ? same + 1 : 0
      last = window.scrollY
    }
    return last
  })
  await link.click()
  await page.waitForURL(/\/comments\//)
  await expect(page.locator('#comments article').first()).toBeVisible()
  // Readers scroll into the comments before going back. On a touch screen the post
  // opens over the feed and scrolls on its own (PostStack); otherwise the window scrolls.
  await page.evaluate(() => {
    const post = document.querySelector<HTMLElement>('[data-scroll-root]')
    const own = post !== null && getComputedStyle(post).overflowY === 'auto'
    ;(own ? post : window).scrollBy(0, 400)
  })
  return left
}

/** Waits until the home feed is back within 50px of `left`. */
async function expectFeedAt(page: Page, left: number) {
  await page.waitForURL(/\/home$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  await expect
    .poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), left))
    .toBeLessThanOrEqual(50)
}

test.describe('going back from a post @webkit', () => {
  test('history back returns to the same spot in the feed @webkit', async ({ signedIn: page }) => {
    const left = await openPostMidFeed(page)
    await page.goBack()
    await expectFeedAt(page, left)
  })

  test('the back link names the feed and returns to the same spot @webkit', async ({
    signedIn: page,
  }) => {
    const left = await openPostMidFeed(page)
    // The comments jump adds a history entry for the same post; the link skips it.
    await page
      .getByRole('link', { name: /comments$/ })
      .first()
      .click()
    await page.waitForURL(/#comments$/)
    await page.getByRole('link', { name: 'Back to Home' }).click()
    await expectFeedAt(page, left)
  })

  test('a post opened directly links back to its subreddit @webkit', async ({ signedIn: page }) => {
    const href = await titles(page).first().getAttribute('href')
    const subreddit = /^\/r\/([^/]+)\//.exec(href!)![1]!
    await page.goto(href!)
    const link = page.getByRole('link', { name: `Back to r/${subreddit}` })
    await expect(link).toHaveAttribute('href', `/r/${subreddit}`)
    await link.click()
    await page.waitForURL(new RegExp(`/r/${subreddit}$`))
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`r/${subreddit}`)
  })
})
