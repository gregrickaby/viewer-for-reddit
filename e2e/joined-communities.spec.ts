import { expect, test } from './fixtures'

test.describe('several communities at once', () => {
  test('/r/pics+aww shows the posts under a heading naming each community', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/pics+aww')
    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading.getByRole('link', { name: 'r/pics' })).toHaveAttribute('href', '/r/pics')
    await expect(heading.getByRole('link', { name: 'r/aww' })).toHaveAttribute('href', '/r/aww')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Join/ })).toHaveCount(0)
    // Scoped to the page: the sidebar links to the site's own About.
    await expect(page.locator('main').getByText('About')).toHaveCount(0)
  })

  test('an encoded plus reads the same, and a bad part shows an error screen', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/pics%2Baww')
    await expect(page.getByRole('heading', { level: 1, name: /r\/pics.*r\/aww/ })).toBeVisible()

    await page.goto('/r/pics++aww')
    await expect(page.getByRole('heading', { level: 1, name: 'Nothing here' })).toBeVisible()
    await expect(page.getByText("Reddit couldn't find that.")).toBeVisible()
    await expect(page.locator('main article')).toHaveCount(0)
  })
})
