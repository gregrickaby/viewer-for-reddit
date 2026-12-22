import { expect, test } from './fixtures'

test.describe('subscriptions', () => {
  test('lists the joined communities, and the filter narrows them', async ({ signedIn: page }) => {
    await page.goto('/subreddits')
    await expect(page.getByRole('heading', { level: 1, name: 'Subscriptions' })).toBeVisible()
    const rows = page.getByRole('region', { name: 'Communities' }).getByRole('listitem')
    await expect(rows).toHaveCount(7)

    const filter = page.getByRole('searchbox', { name: 'Filter communities' })
    await filter.fill('garden')
    await filter.press('Enter')
    await expect(page).toHaveURL(/\/subreddits\?q=garden$/)
    await expect(rows).toHaveCount(1)
    await expect(rows.getByRole('link', { name: /^r\/gardening/ })).toBeVisible()

    await page.getByRole('link', { name: 'Clear filter' }).click()
    await expect(rows).toHaveCount(7)
  })

  test('leaving a community asks first', async ({ signedIn: page, mock }) => {
    await page.goto('/subreddits')
    const row = page
      .getByRole('region', { name: 'Communities' })
      .getByRole('listitem')
      .filter({ hasText: 'r/pics' })
    const joined = row.getByRole('button', { name: 'Joined r/pics' })
    const panel = page.getByRole('dialog', { name: 'Leave r/pics?' })

    await joined.click()
    await panel.getByRole('button', { name: 'Cancel' }).click()
    await expect(panel).toBeHidden()
    expect((await mock.state()).writes).toHaveLength(0)

    await joined.click()
    await panel.getByRole('button', { name: 'Leave', exact: true }).click()
    await expect(page.getByRole('status').getByText('Left r/pics')).toBeVisible()
    await expect(row).toHaveCount(0)
    expect((await mock.state()).subscribed).not.toContain('pics')
  })
})
