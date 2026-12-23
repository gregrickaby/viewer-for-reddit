import { devices, type Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * Pull to refresh in the installed app, with real touch input through Chromium's Android
 * emulation. A pull draws what a Server Action renders, so this also catches a component or
 * style the page forgot to import (ADR 0002).
 */

const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
test.use(pixel)

/** One finger dragged down from the top of what is on screen. */
async function pull(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const x = 200
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 250 }] })
  for (let step = 1; step <= 12; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: 250 + step * 16 }],
    })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

const updated = (page: Page) => page.getByRole('status').filter({ hasText: 'Updated' })

test('a pull reads the feed, then a post over it, then the feed again', async ({
  signedIn: page,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await page.reload()
  const titles = page.locator('main article h2 a')
  await expect(titles.first()).toBeVisible()

  // The first pull can beat hydration.
  await expect(async () => {
    await pull(page)
    await expect(updated(page)).toHaveCount(1, { timeout: 2000 })
  }).toPass()

  // A title clicked while the gap still moved it left the feed scrolled in CI, and the last pull
  // here has to start from the top.
  await expect(page.locator('[data-pull-gap]')).toHaveCount(0)
  await titles.first().click()
  await page.waitForURL(/\/comments\//)
  const post = page.locator('[data-post-stack] article').first()
  await expect(post).toBeVisible()
  await pull(page)
  await expect(updated(page)).toHaveCount(1)
  await expect(post).toBeVisible()

  await page.goBack()
  await expect(page.locator('[data-post-stack]')).toHaveCount(0)
  await pull(page)
  await expect(updated(page)).toHaveCount(1)
  await expect(titles.first()).toBeVisible()
})

// Each of these draws its own tree, so each can miss an import of its own.
for (const path of ['/r/pics', '/search?q=cats', '/saved', '/u/e2e_user', '/active']) {
  test(`a pull reads ${path}`, async ({ signedIn: page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await page.goto(path)
    // A post's title: each card's menu also holds a link to Reddit, hidden until it opens.
    await expect(page.locator('main :is(h2, h3) a[href*="/comments/"]').first()).toBeVisible()
    // The first pull can beat hydration.
    await expect(async () => {
      await pull(page)
      await expect(updated(page)).toHaveCount(1, { timeout: 2000 })
    }).toPass()
  })
}

// The reader's lists, which have rows where a feed has posts.
for (const [path, rows] of [
  ['/subreddits', 'main section[aria-label="Communities"] li'],
  ['/multis', 'main li a[href*="/m/"]'],
] as const) {
  test(`a pull reads ${path}`, async ({ signedIn: page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await page.goto(path)
    const row = page.locator(rows).first()
    await expect(row).toBeVisible()
    // The first pull can beat hydration.
    await expect(async () => {
      await pull(page)
      await expect(updated(page)).toHaveCount(1, { timeout: 2000 })
    }).toPass()
    await expect(row).toBeVisible()
  })
}

test('Refresh in the account menu reads the page, where there is something to read', async ({
  signedIn: page,
}) => {
  const refresh = page.getByRole('button', { name: 'Refresh' })
  const menu = page.getByRole('button', { name: 'Open account menu' })
  await expect(page.locator('main article h2 a').first()).toBeVisible()
  await menu.click()
  await refresh.click()
  await expect(updated(page)).toHaveCount(1)
  await expect(refresh).toBeHidden()
  await expect(menu).toBeFocused()

  await page.goto('/settings')
  await menu.click()
  await expect(
    page.getByRole('dialog', { name: 'Account' }).getByRole('link', { name: 'Saved' }),
  ).toBeVisible()
  await expect(refresh).toHaveCount(0)
})
