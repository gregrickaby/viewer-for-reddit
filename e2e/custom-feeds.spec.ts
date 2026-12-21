import { expect, test } from './fixtures'

/*
 * Custom feeds are managed with plain forms: creating, renaming, adding, removing and deleting
 * all work in a browser that runs no scripts.
 */
test.describe('custom feeds without JavaScript', () => {
  test('create, rename, add, remove and delete all submit as plain forms', async ({
    signedIn: page,
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
    })
    const plain = await context.newPage()
    await plain.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())

    await plain.goto('/multis')
    await plain.getByLabel('Name').fill('Plain feed')
    await plain.getByRole('button', { name: 'Create' }).click()
    await expect(plain.getByRole('heading', { level: 1, name: 'Plain feed' })).toBeVisible()

    await plain.getByLabel('Add a community or person').fill('r/pics')
    await plain.getByRole('button', { name: 'Add', exact: true }).click()
    const member = plain.getByRole('link', { name: 'r/pics', exact: true })
    await expect(member).toBeVisible()

    await plain.getByRole('button', { name: 'Remove r/pics from Plain feed' }).click()
    await expect(member).toHaveCount(0)

    await plain.getByLabel('Name').fill('Renamed feed')
    await plain.getByRole('button', { name: 'Save' }).click()
    await expect(plain.getByRole('heading', { level: 1, name: 'Renamed feed' })).toBeVisible()

    await plain.getByRole('button', { name: 'Delete Renamed feed…' }).click()
    const dialog = plain.getByRole('dialog', { name: 'Delete Renamed feed' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(plain).toHaveURL(/\/multis$/)
    await expect(plain.getByRole('link', { name: 'Renamed feed' })).toHaveCount(0)

    await context.close()
  })
})

test.describe('adding a community to a custom feed from search', () => {
  test('"+ Multi" on a row from a later page opens that row\'s own panel', async ({
    signedIn: page,
  }) => {
    await page.goto('/search?q=paged&tab=communities')
    await expect(page.getByRole('link', { name: 'r/paged0', exact: true })).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const later = page.locator('main li', {
      has: page.getByRole('link', { name: 'r/paged30', exact: true }),
    })
    await expect(later).toBeVisible()

    await later.getByRole('button', { name: /^\+ Multi/ }).click()
    // Each server render numbers its ids from the start, so a later page can reuse the first
    // page's panel ids and open another row's panel.
    const panel = page.getByRole('dialog', { name: 'Add r/paged30 to' })
    await expect(panel).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Add r/paged0 to' })).toBeHidden()
    expect(await page.locator('[popover]:popover-open').count()).toBe(1)
  })
})
