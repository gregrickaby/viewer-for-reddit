import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * The browser keeps visited pages, so a tab reloads once another one signs out. The mock Reddit
 * has one account, so a switch of account is covered by the unit tests only.
 */
/** A second tab of the same browser, kept off other hosts as the fixtures keep the first. */
async function secondTab(page: Page) {
  const other = await page.context().newPage()
  await other.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  return other
}

test.describe('signing out in one tab', () => {
  test('takes the other tab to the landing page', async ({ signedIn: page }) => {
    const other = await secondTab(page)
    await other.goto('/home')
    await expect(other.locator('main article').first()).toBeVisible()
    // Each tab has hydrated and said who is reading.
    await expect.poll(() => other.evaluate(() => localStorage.getItem('reader'))).toBeTruthy()

    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL((url) => url.pathname === '/')

    await other.waitForURL((url) => url.pathname === '/')
    await expect(other.locator('main article')).toHaveCount(0)
  })

  test('reloads a tab that went on to the about page', async ({ signedIn: page }) => {
    const other = await secondTab(page)
    await other.goto('/home')
    await expect.poll(() => other.evaluate(() => localStorage.getItem('reader'))).toBeTruthy()
    await other.locator('a[href="/about"]').first().click()
    await other.waitForURL('**/about')

    const reloaded = other.waitForEvent('load')
    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await reloaded

    await other.goto('/home')
    await expect(other).toHaveURL(/\/\?next=%2Fhome$/)
  })
})
