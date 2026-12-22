import { devices, type CDPSession, type Page } from '@playwright/test'

import { expect, test } from './fixtures'
import { chooseCommentSort } from './thread'

/*
 * On a touch screen a post opened from the feed slides over it, and swiping right
 * goes back: the browser's own sideways scroll on a snap strip (PostStack). Real
 * touch input through Chromium's Android emulation.
 */

const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
test.use(pixel)

const strip = (page: Page) => page.locator('[data-post-stack]')

/** One finger from `from` to `to` in small steps, lifted at the end unless `hold`. */
async function drag(cdp: CDPSession, page: Page, from: number, to: number, hold = false) {
  const y = 500
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] })
  for (let step = 1; step <= 12; step++) {
    const x = from + ((to - from) * step) / 12
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
    await page.waitForTimeout(30)
  }
  if (!hold) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Scrolls the feed halfway, opens the post under the middle of the screen, returns the spot. */
async function openPostMidFeed(page: Page) {
  const titles = page.locator('main article h2 a')
  await expect(titles.first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 1500))
  await expect(async () => {
    const tapped = await page.evaluate(() => {
      const link = document
        .elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
        ?.closest('ol[role="list"] > li')
        ?.querySelector('h2 a')
      link?.setAttribute('data-tap', '')
      return Boolean(link)
    })
    expect(tapped).toBe(true)
  }).toPass()
  // The click scrolls a title above the screen into view; the spot is where it leaves the feed.
  const link = page.locator('main article h2 a[data-tap]')
  await link.scrollIntoViewIfNeeded()
  const left = await page.evaluate(() => window.scrollY)
  await link.click()
  await page.waitForURL(/\/comments\//)
  await expect(strip(page).locator('#comments article').first()).toBeVisible()
  return left
}

test.describe('swiping back from a post on a touch screen', () => {
  test('a short swipe snaps back to the post', async ({ signedIn: page }) => {
    const cdp = await page.context().newCDPSession(page)
    await openPostMidFeed(page)
    const width = page.viewportSize()!.width
    const open = await strip(page).evaluate((el) => el.scrollLeft)
    expect(open).toBeGreaterThan(0)

    await drag(cdp, page, 60, 60 + width * 0.4, true)
    await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBeLessThan(open - 100)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

    await expect.poll(() => strip(page).evaluate((el) => el.scrollLeft)).toBe(open)
    expect(page.url()).toContain('/comments/')
  })

  test('a long swipe goes back to the same spot in the feed', async ({ signedIn: page }) => {
    const cdp = await page.context().newCDPSession(page)
    const left = await openPostMidFeed(page)
    const width = page.viewportSize()!.width

    await drag(cdp, page, 60, 60 + width * 0.7)

    await page.waitForURL(/\/home$/)
    await expect(strip(page)).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left)
    const reachable = await page.evaluate(
      () => !document.querySelector('main article')!.closest('[inert]'),
    )
    expect(reachable).toBe(true)
  })

  test('after a comment sort, a long swipe still goes back to the feed', async ({
    signedIn: page,
  }) => {
    const cdp = await page.context().newCDPSession(page)
    const left = await openPostMidFeed(page)
    const width = page.viewportSize()!.width
    await chooseCommentSort(page, 'Best', 'New')
    await page.waitForURL(/sort=new/)

    await drag(cdp, page, 60, 60 + width * 0.7)

    await page.waitForURL(/\/home$/)
    await expect(strip(page)).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left)
  })

  test('a comment search stays in the post, and Back leaves the results, then the post', async ({
    signedIn: page,
  }) => {
    const left = await openPostMidFeed(page)
    const post = page.url()
    const comments = strip(page).locator('#comments article')
    const all = await comments.count()
    const field = strip(page).getByRole('searchbox', { name: 'Search comments' })

    await field.fill('zzqxv')
    await field.press('Enter')
    await page.waitForURL(/q=zzqxv/)
    await expect(strip(page).getByText('Show all comments')).toBeVisible()
    await expect(comments).toHaveCount(0)
    await expect(field).toBeInViewport()

    await page.goBack()
    await expect(page).toHaveURL(post)
    await expect(comments).toHaveCount(all)
    await expect(field).toHaveValue('')

    await page.goBack()
    await page.waitForURL(/\/home$/)
    await expect(strip(page)).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left)
  })

  test('a sort on a post opened from a shared link changes the page in place', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/mildlyinteresting/comments/e2e0/post_0')
    await expect(page.locator('#comments article').first()).toBeVisible()
    await chooseCommentSort(page, 'Best', 'New')
    await page.waitForURL(/sort=new/)
    await expect(page.getByRole('button', { name: 'Sort by New', exact: true })).toBeVisible()
    await expect(strip(page)).toHaveCount(0)
    await expect(page.locator('#comments')).toHaveCount(1)
  })

  test("a comment's Link on a post from a shared link changes the page in place", async ({
    signedIn: page,
  }) => {
    await page.goto('/r/mildlyinteresting/comments/e2e0/post_0')
    const first = page.locator('#comments article').first()
    await expect(first).toBeVisible()
    await first.locator('header a:has(time)').click()
    await page.waitForURL(/\/e2e0c0\/?$/)
    await expect(page.getByRole('link', { name: /View all comments/ })).toBeVisible()
    await expect(strip(page)).toHaveCount(0)
  })
})

test.describe('an opened post beside the header and the bottom tabs, at 390px', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
  })

  test('starts below the header, and stays below it while the post scrolls', async ({
    signedIn: page,
  }) => {
    await openPostMidFeed(page)
    const header = await page.locator('header').first().boundingBox()
    const top = async () => (await strip(page).boundingBox())!.y
    // The header is held at the top while a post is open, so it ends where the post starts.
    expect(header!.y).toBeGreaterThanOrEqual(0)
    expect(await top()).toBeGreaterThanOrEqual(header!.y + header!.height - 1)
    await strip(page)
      .locator('[data-scroll-root]')
      .evaluate((el) => el.scrollTo(0, el.scrollHeight / 2))
    expect(await top()).toBeGreaterThanOrEqual(header!.y + header!.height - 1)
    const held = await page.locator('header').first().boundingBox()
    expect(held!.y).toBeGreaterThanOrEqual(0)
    expect(held!.y + held!.height).toBeLessThanOrEqual((await top()) + 1)
  })

  test('ends clear of the bottom tabs, scrolled to the end of the post', async ({
    signedIn: page,
  }) => {
    // Opened from the feed, the post scrolls in its own strip; a direct load scrolls the window.
    await openPostMidFeed(page)
    const root = strip(page).locator('[data-scroll-root]')
    await root.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect
      .poll(() => root.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1))
      .toBe(true)
    const tabs = await page
      .locator('nav[aria-label="Main"]:not([popover])')
      .filter({ has: page.locator('a[href="/saved"]') })
      .boundingBox()
    const last = await root.evaluate((el) => {
      const parts = [...el.children].filter((child) => !child.hasAttribute('data-scroll-to-top'))
      return parts.at(-1)!.getBoundingClientRect().bottom
    })
    expect(last).toBeLessThanOrEqual(tabs!.y + 1)
  })
})
