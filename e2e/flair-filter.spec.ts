import { expect, test } from './fixtures'

test.describe('filtering a community by flair', () => {
  test('shows one flair from the sidebar, keeps it while loading more, and clears it', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/chipfern')
    const sidebar = page.getByRole('complementary', { name: 'Community information' })
    const posts = page.locator('main article')
    await sidebar.getByRole('link', { name: 'Highlight' }).click()

    await expect(page).toHaveURL(/\/r\/chipfern\?f=flair_name%3A%22Highlight%22$/)
    await expect(page.getByText('Posts with flair')).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Highlight' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(posts.first()).toContainText('Highlight post')
    await expect(posts.filter({ hasText: 'Free "Talk" post' })).toHaveCount(0)

    // 30 posts have the flair and a page holds 25: the rest arrive on scroll, filtered too.
    await expect(async () => {
      await page.mouse.wheel(0, 20_000)
      await expect(posts).toHaveCount(30, { timeout: 500 })
    }).toPass()
    await expect(posts.filter({ hasText: 'Free "Talk" post' })).toHaveCount(0)

    await page.getByRole('link', { name: 'Show all posts' }).click()
    await expect(page).toHaveURL(/\/r\/chipfern$/)
    await expect(page.getByText('Posts with flair')).toHaveCount(0)
    await expect(posts.filter({ hasText: 'Free "Talk" post' }).first()).toBeVisible()
  })

  test('works from a card’s flair', async ({ signedIn: page }) => {
    await page.goto('/r/chipfern')
    await page.locator('main article a[data-flair]', { hasText: 'Free "Talk"' }).first().click()
    await expect(page).toHaveURL(/f=flair_name/)
    await expect(page.locator('main article').first()).toContainText('Free "Talk" post')
  })

  test('the server writes the filtered page, for a reader without JavaScript', async ({
    signedIn: page,
  }) => {
    const response = await page.request.get('/r/chipfern?f=flair_name%3A%22Highlight%22')
    const html = await response.text()
    expect(html).toContain('Posts with flair')
    expect(html).not.toContain('Free &quot;Talk&quot; post')
  })
})
