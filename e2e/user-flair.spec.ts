import { expect, test } from './fixtures'

const panel = { name: 'Community information' }

test.describe('your flair in a community', () => {
  test('is picked, shown and cleared from the sidebar', async ({ signedIn: page }) => {
    await page.goto('/r/chipfern')
    const sidebar = page.getByRole('complementary', panel)
    await expect(sidebar.getByRole('heading', { name: 'User flair' })).toBeVisible()
    const edit = sidebar.getByRole('button', { name: 'Edit user flair' })
    const dialog = page.getByRole('dialog', { name: 'User flair' })

    await edit.click()
    await dialog.getByRole('radio', { name: 'Write your own' }).check()
    await dialog.getByRole('textbox', { name: 'Flair text' }).fill('Frond counter')
    await dialog.getByRole('button', { name: 'Apply' }).click()
    await expect(dialog).toBeHidden()
    await expect(sidebar.getByText('Frond counter')).toBeVisible()

    await edit.click()
    await dialog.getByRole('button', { name: 'Clear Flair' }).click()
    await expect(dialog).toBeHidden()
    await expect(sidebar.getByText('Frond counter')).toHaveCount(0)
  })

  test('has no block where the community has no user flair', async ({ signedIn: page }) => {
    await page.goto('/r/pics')
    const sidebar = page.getByRole('complementary', panel)
    await expect(sidebar.getByRole('heading', { name: 'r/pics rules' })).toBeVisible()
    await expect(sidebar.getByRole('heading', { name: 'User flair' })).toHaveCount(0)
  })

  test('colors a post flair Reddit sent without a color', async ({ signedIn: page }) => {
    await page.goto('/r/chipfern')
    await expect(
      page.locator('main article a[data-flair]', { hasText: 'Highlight' }).first(),
    ).toHaveCSS('background-color', 'rgb(0, 121, 211)')
  })
})
