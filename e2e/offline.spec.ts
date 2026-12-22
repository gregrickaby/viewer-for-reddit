import { expect, signIn, test } from './fixtures'

/*
 * The offline screen (ADR 0005). The first load installs the worker but isn't controlled by it,
 * so the test reloads once the worker is active.
 */
test.describe('offline', () => {
  test('a page load with no connection shows the offline screen, and Try again works once back', async ({
    page,
    context,
    mock,
  }) => {
    void mock
    await signIn(page)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)

    await context.setOffline(true)
    await page.goto('/home').catch(() => {})
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()
    await expect(page.getByText('Check your connection, then try again.')).toBeVisible()
    await expect(page.locator('script')).toHaveCount(0)

    await context.setOffline(false)
    await page.getByRole('link', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  })

  test('serves the worker script to anyone, with no redirect and no caching', async ({
    request,
  }) => {
    const response = await request.get('/sw.js', { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/javascript/)
    expect(response.headers()['cache-control']).toBe('no-cache')
  })
})
