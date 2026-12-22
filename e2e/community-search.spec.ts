import { expect, test } from './fixtures'

test.describe('search in a community', () => {
  test('searches the community from its pages, until the chip is removed', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/pics')
    const header = page.getByRole('banner')
    const chip = header.getByRole('button', { name: /^Remove r\/pics filter/ })
    await expect(chip).toBeVisible()
    const field = header.getByRole('combobox', { name: 'Search in r/pics' })
    await field.fill('cat')
    await field.press('Enter')
    await expect(page).toHaveURL(/\/r\/pics\/search\?q=cat$/)
    // A result row has a heading; the closed sort menus above the results are lists too.
    await expect(page.locator('main li:has(h3)').first()).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Search types' })).toHaveCount(0)
    await expect(field).toHaveValue('cat')

    await chip.click()
    const everywhere = header.getByRole('combobox', { name: 'Search Reddit' })
    await expect(everywhere).toBeFocused()
    await everywhere.press('Enter')
    await expect(page).toHaveURL(/\/search\?q=cat$/)
    await expect(chip).toHaveCount(0)

    await page.goBack()
    await expect(chip).toBeVisible()
  })

  test('opens a reddit.com search address, and explains a private community', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/pics/search/?q=nothing')
    await expect(page.getByText('No posts match "nothing"')).toBeVisible()

    await page.goto('/r/privatefern/search?q=cat')
    await expect(page.locator('main')).toContainText('private')
  })

  test('the server writes the form for the community', async ({ signedIn: page }) => {
    const response = await page.request.get('/r/pics')
    expect(await response.text()).toContain('action="/r/pics/search"')
  })
})
