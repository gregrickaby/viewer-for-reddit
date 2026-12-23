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

const storedReader = (page: Page) => page.evaluate(() => localStorage.getItem('reader'))

/** Empties the name the first tab stored, so that only the second tab can store it next. */
async function forgetReader(page: Page) {
  // The first tab stores it once it has hydrated, which mustn't happen after this.
  await expect.poll(() => storedReader(page)).toBeTruthy()
  await page.evaluate(() => localStorage.removeItem('reader'))
}

test.describe('signing out in one tab', () => {
  test('takes the other tab to the landing page', async ({ signedIn: page }) => {
    const other = await secondTab(page)
    await forgetReader(page)
    await other.goto('/home')
    await expect(other.locator('main article').first()).toBeVisible()
    // The second tab has hydrated and said who is reading.
    await expect.poll(() => storedReader(other)).toBeTruthy()

    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL((url) => url.pathname === '/')

    await other.waitForURL((url) => url.pathname === '/')
    await expect(other.locator('main article')).toHaveCount(0)
  })

  test('reloads a tab that went on to the about page', async ({ signedIn: page }) => {
    const other = await secondTab(page)
    // The signed-in pages' About link loads the site again, so this tab gets to /about by Back.
    // A press before the page has hydrated loads the site again too, hence the retry.
    await expect(async () => {
      await forgetReader(page)
      await other.goto('/about')
      await other.evaluate(() => Object.assign(window, { sameDocument: true }))
      await other.locator('header a[href="/"]').first().click()
      await other.waitForURL('**/home')
      expect(await other.evaluate(() => 'sameDocument' in window)).toBe(true)
    }).toPass()
    await expect.poll(() => storedReader(other)).toBeTruthy()
    await other.goBack()
    await other.waitForURL('**/about')
    expect(await other.evaluate(() => 'sameDocument' in window)).toBe(true)

    const reloaded = other.waitForEvent('load')
    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await reloaded

    await other.goto('/home')
    await expect(other).toHaveURL(/\/\?next=%2Fhome$/)
  })
})
