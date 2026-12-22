import { expect, test } from './fixtures'

/*
 * The community sidebar beside a community and a post. The mock refuses widgets, as Reddit does
 * to this app, so the facts and rules are all it has.
 */

const panel = { name: 'Community information' }

test.describe('the community sidebar', () => {
  test('sits beside a community, and not beside Popular', async ({ signedIn: page }) => {
    await page.goto('/r/pics')
    const sidebar = page.getByRole('complementary', panel)
    await expect(sidebar.getByRole('heading', { name: 'r/pics rules' })).toBeVisible()
    await expect(sidebar.getByText('Be kind')).toBeVisible()

    const column = (await page.locator('[data-page-columns] > :first-child').boundingBox())!
    const side = (await sidebar.boundingBox())!
    expect(Math.round(side.width)).toBe(316)
    expect(Math.round(side.x - column.x - column.width)).toBe(24)

    await page.goto('/r/popular')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(sidebar).toHaveCount(0)
  })

  test('sits beside a post opened from the community, and on its own page', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/pics')
    await page.locator('main article h2 a').first().click()
    await page.waitForURL(/\/comments\//)
    const over = page.locator('[data-post-stack]').getByRole('complementary', panel)
    await expect(over).toBeVisible()

    await page.reload()
    await expect(page.getByRole('complementary', panel)).toBeVisible()
  })

  test('its Join button and the header’s agree', async ({ signedIn: page }) => {
    await page.goto('/r/pics')
    const side = page.getByRole('complementary', panel).getByRole('button', { name: /r\/pics/ })
    // Named, because the View menu's rows are pressed buttons too, and can arrive first.
    const head = page
      .locator('[data-page-columns] > :first-child')
      .getByRole('button', { name: /^Join(ed)? r\/pics$/ })
    for (const button of [head, side]) {
      const next = (await button.getAttribute('aria-pressed')) === 'true' ? 'false' : 'true'
      await button.click()
      await expect(head).toHaveAttribute('aria-pressed', next)
      await expect(side).toHaveAttribute('aria-pressed', next)
    }
  })

  test('is hidden on a phone', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/r/pics')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.getByRole('complementary', panel)).toBeHidden()
  })
})
