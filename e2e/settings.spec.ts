import { expect, test } from './fixtures'

/*
 * The Settings page's controls stream in: an inline script moves them into place, and with
 * scripts off `app/styles/base.css` shows them. Before hydration its Display mode rows are plain
 * form submits: inline scripts run, while the app's script files never arrive.
 */
test.describe('display mode without hydration', () => {
  test('choosing Dark sets the rv_theme cookie and data-theme', async ({
    signedIn: page,
    browser,
    baseURL,
  }) => {
    const storageState = await page.context().storageState()
    const context = await browser.newContext({ baseURL, storageState })
    const plain = await context.newPage()
    await plain.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    await plain.route(/\/_next\/static\/.*\.js(\?|$)/, (route) => route.abort())

    await plain.goto('/settings')
    const display = plain.locator('main').getByRole('group', { name: 'Display mode' })
    await expect(display).toBeVisible()
    await display.locator('button[name="pick"][value="dark"]').click()

    await expect
      .poll(
        async () => (await context.cookies()).find((cookie) => cookie.name === 'rv_theme')?.value,
      )
      .toBe('dark')
    await expect(plain.locator('html')).toHaveAttribute('data-theme', 'dark')

    await context.close()
  })
})
