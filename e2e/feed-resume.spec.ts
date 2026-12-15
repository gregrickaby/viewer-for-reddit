import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * A reload of the feed (iOS dropping the tab from memory, or the reader pulling to
 * refresh) comes back to the post the reader was on. Tagged `@webkit`, so these run
 * in WebKit on an iPhone viewport as well as Chromium.
 */

const posts = (page: Page) => page.locator('main li[data-fullname]')

/** The feed post just below the sticky header, found the way a tap would find it. */
function topPost(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector('header')!.getBoundingClientRect().bottom
    return (
      document
        .elementFromPoint(window.innerWidth / 2, header + 8)
        ?.closest<HTMLElement>('li[data-fullname]')?.dataset.fullname ?? null
    )
  })
}

/** Waits until scroll anchoring and late-rendering posts stop moving the page. */
function settle(page: Page) {
  return page.evaluate(async () => {
    let last = -1
    for (let same = 0; same < 3;) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      same = window.scrollY === last ? same + 1 : 0
      last = window.scrollY
    }
  })
}

test.describe('reloading the feed @webkit', () => {
  test('returns to the page holding the post on screen, scrolled to it @webkit', async ({
    signedIn: page,
    mock,
  }) => {
    await mock.control({ feedCopies: 4 })
    await page.goto('/home')
    await expect(posts(page).first()).toBeVisible()

    // Scroll through four more pages, as a reader would.
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      expect(await posts(page).count()).toBeGreaterThanOrEqual(125)
    }).toPass({ timeout: 30_000 })

    await posts(page)
      .nth(110)
      .evaluate((post) => post.scrollIntoView({ block: 'center' }))
    await settle(page)
    const post = await topPost(page)
    expect(post).toMatch(/^t3_/)
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem('feed-spot')))
      .toContain(`"post":"${post}"`)

    await page.reload()
    await page.waitForURL(/\/home\?after=t3_[a-z0-9]+&count=\d+$/)
    await expect(posts(page).first()).toHaveAttribute('data-fullname', post!)
    await expect
      .poll(() =>
        page.evaluate((fullname) => {
          const header = document.querySelector('header')!.getBoundingClientRect().bottom
          const top = document
            .querySelector(`li[data-fullname="${fullname}"]`)!
            .getBoundingClientRect().top
          return Math.round(Math.abs(top - header))
        }, post),
      )
      .toBeLessThanOrEqual(8)
  })

  test('a fresh visit opens the first page at the top, even with a saved spot @webkit', async ({
    signedIn: page,
  }) => {
    await expect(posts(page).first()).toBeVisible()
    await page.evaluate(() =>
      sessionStorage.setItem(
        'feed-spot',
        JSON.stringify({
          path: '/home',
          after: 't3_e2e9',
          count: 10,
          post: 't3_e2ea',
          at: Date.now(),
        }),
      ),
    )
    await page.goto('/home')
    await expect(posts(page).first()).toBeVisible()
    await page.waitForTimeout(1000)
    expect(new URL(page.url()).search).toBe('')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})
