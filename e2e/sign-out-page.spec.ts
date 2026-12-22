import { expect, test } from './fixtures'

/*
 * `/signout` asks before it signs out, for a reader whom another site sent to the sign-out
 * address.
 */
test.describe('the sign-out page', () => {
  test('Stay signed in keeps the session and goes back to the feed', async ({ signedIn: page }) => {
    await page.goto('/signout')
    await expect(page.getByRole('heading', { level: 1, name: 'Sign out?' })).toBeVisible()

    await page.locator('main').getByRole('link', { name: 'Stay signed in' }).click()
    await page.waitForURL('**/home')
    await expect(page.locator('main article').first()).toBeVisible()
  })

  test('Sign out ends the session', async ({ signedIn: page }) => {
    await page.goto('/signout')

    await page.locator('main').getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL((url) => url.pathname === '/')
    await page.goto('/home')
    await expect(page).toHaveURL(/\/\?next=%2Fhome$/)
  })
})
