import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/* Home's sidebar of the posts this browser opened last. */

/** Opens the post at `index` of the Home feed and returns its title, then loads Home again. */
async function open(page: Page, index: number): Promise<string> {
  const link = page.locator('main article h2 a').nth(index)
  const title = await link.innerText()
  await link.click()
  await page.waitForURL(/\/comments\//)
  await expect
    .poll(async () => (await page.context().cookies()).map(({ name }) => name))
    .toContain('rv_recent')
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await page.goto('/home')
  return title
}

test.describe('recent posts', () => {
  test('lists the opened posts newest first, until cleared', async ({ signedIn: page }) => {
    const box = page.getByRole('complementary', { name: 'Recent posts' })
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(box).toHaveCount(0)

    const first = await open(page, 0)
    await expect(box.getByRole('heading', { level: 3 })).toHaveText([first])
    const second = await open(page, 1)
    await expect(box.getByRole('heading', { level: 3 })).toHaveText([second, first])

    await box.getByRole('button', { name: 'Clear' }).click()
    await expect(box).toHaveCount(0)
    await page.reload()
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(box).toHaveCount(0)
  })

  test('is hidden on a phone', async ({ signedIn: page }) => {
    await open(page, 0)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('complementary', { name: 'Recent posts' })).toBeHidden()
  })
})

/** Opens the post at `index` of the Home feed as a reader does, and returns its title. */
async function openHere(page: Page, index: number): Promise<string> {
  const link = page.locator('main article h2 a').nth(index)
  const title = await link.innerText()
  await link.click()
  await page.waitForURL(/\/comments\//)
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect
    .poll(async () => (await page.context().cookies()).map(({ name }) => name))
    .toContain('rv_recent')
  return title
}

test.describe('recent posts after Back', () => {
  test('appear without reloading the feed or moving it', async ({ signedIn: page }) => {
    const box = page.getByRole('complementary', { name: 'Recent posts' })
    await expect(page.locator('main article').first()).toBeVisible()
    await page.evaluate(() => Object.assign(window, { sameDocument: true }))

    const post = page.locator('main article').nth(4)
    await post.locator('h2 a').scrollIntoViewIfNeeded()
    const title = await post.locator('h2 a').innerText()
    const place = () => post.evaluate((el) => Math.round(el.getBoundingClientRect().top))
    const before = await place()

    await openHere(page, 4)
    await page.goBack()

    await expect(box.getByRole('heading', { level: 3 })).toHaveText([title])
    // The community's own picture, from its `t5`.
    await expect(box.locator('article a[href^="/r/"] img')).toBeAttached()
    await expect.poll(async () => Math.abs((await place()) - before)).toBeLessThanOrEqual(2)
    expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true)

    await box.getByRole('button', { name: 'Clear' }).click()
    await expect(box).toHaveCount(0)
    await openHere(page, 1)
    await page.getByRole('link', { name: 'Home' }).first().click()
    await page.waitForURL('**/home')
    await expect(box.getByRole('heading', { level: 3 })).toHaveCount(1)
  })

  test('include a post read on its own page', async ({ signedIn: page }) => {
    const box = page.getByRole('complementary', { name: 'Recent posts' })
    const title = await openHere(page, 0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await page.goBack()
    await expect(box.getByRole('heading', { level: 3 })).toHaveText([title])
  })
})
