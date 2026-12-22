import { expect, test } from './fixtures'

/*
 * Custom feeds are managed with plain forms. The new feed form is in the prerendered HTML, so it
 * works with scripts off. The editor streams in, and only an inline script can reveal it
 * (platform.spec.ts), so its forms are tried before hydration: inline scripts run, the app's
 * script files never arrive.
 */
test.describe('custom feeds without hydration', () => {
  test('create, rename, add, remove and delete all submit as plain forms', async ({
    signedIn: page,
    browser,
    baseURL,
  }) => {
    const storageState = await page.context().storageState()
    const open = async (javaScriptEnabled: boolean) => {
      const context = await browser.newContext({ baseURL, javaScriptEnabled, storageState })
      const tab = await context.newPage()
      await tab.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
      return tab
    }

    const scriptless = await open(false)
    await scriptless.goto('/multis')
    await scriptless.getByLabel('Name').fill('Plain feed')
    await scriptless.getByRole('button', { name: 'Create' }).click()
    await expect(scriptless).toHaveURL(/\/multis\/plain_feed$/)
    await scriptless.context().close()

    const plain = await open(true)
    // A deployment id adds a query to each script's address.
    await plain.route(/\/_next\/static\/.*\.js(\?|$)/, (route) => route.abort())
    // Each submit has to load a page: a fetch would mean the app's scripts had taken over.
    const fetchedPosts: string[] = []
    plain.on('request', (request) => {
      if (request.method() === 'POST' && !request.isNavigationRequest())
        fetchedPosts.push(request.url())
    })

    await plain.goto('/multis/plain_feed')
    await expect(plain.getByRole('heading', { level: 1, name: 'Plain feed' })).toBeVisible()

    await plain.getByLabel('Add a community or person').fill('r/pics')
    await plain.getByRole('button', { name: 'Add', exact: true }).click()
    const member = plain.locator('main').getByRole('link', { name: 'r/pics', exact: true })
    const remove = plain.getByRole('button', { name: 'Remove r/pics from Plain feed' })
    await expect(remove).toBeVisible()
    await expect(member).toBeVisible()

    await remove.click()
    // Once removed, r/pics can come back as a subscription to add, so look for its Remove button.
    await expect(plain.getByRole('heading', { name: 'Communities (0)' })).toBeVisible()
    await expect(remove).toHaveCount(0)

    await plain.getByLabel('Name').fill('Renamed feed')
    await plain.getByRole('button', { name: 'Save' }).click()
    await expect(plain.getByRole('heading', { level: 1, name: 'Renamed feed' })).toBeVisible()

    await plain.getByRole('button', { name: 'Delete Renamed feed…' }).click()
    const dialog = plain.getByRole('dialog', { name: 'Delete Renamed feed' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(plain).toHaveURL(/\/multis$/)
    // Wait for the list, so that a missing row means deleted and not still loading.
    await expect(plain.locator('main li a').first()).toBeVisible()
    await expect(plain.getByRole('link', { name: 'Renamed feed' })).toHaveCount(0)
    expect(fetchedPosts).toEqual([])

    await plain.context().close()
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
    // The toaster is a manual popover that stays open; panels are `auto`.
    expect(await page.locator('[popover="auto"]:popover-open').count()).toBe(1)
  })
})

for (const width of [375, 768, 1280]) {
  test(`the Add button is centered on its field, 8px after it, at ${width}px`, async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/multis/one')
    const input = page.getByLabel('Add a community or person')
    await expect(input).toBeVisible()
    const field = (await input.locator('..').boundingBox())!
    const add = (await page
      .getByRole('button', { name: 'Add', exact: true })
      .first()
      .boundingBox())!
    expect(add.y + add.height / 2).toBeCloseTo(field.y + field.height / 2, 0)
    expect(add.x - (field.x + field.width)).toBeCloseTo(8, 0)
  })
}

test.describe('a custom feed under its own address', () => {
  test("another person's feed is named from its address, with posts and no Edit", async ({
    signedIn: page,
  }) => {
    await page.goto('/user/sample_gardener1/m/orchard')
    await expect(page.getByRole('heading', { level: 1, name: 'm/orchard' })).toBeVisible()
    await expect(
      page.locator('main').getByText('by u/sample_gardener1', { exact: true }),
    ).toBeVisible()
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator('main').getByRole('link', { name: 'Edit', exact: true })).toHaveCount(
      0,
    )
  })

  test("the reader's own feed has its header and Edit", async ({ signedIn: page }) => {
    await page.goto('/user/fixture_user/m/four')
    const header = page.locator('main header').first()
    await expect(header.getByRole('heading', { level: 1, name: 'four' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'u/fixture_user' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Edit', exact: true })).toHaveAttribute(
      'href',
      '/multis/four',
    )
    await expect(page.locator('main article').first()).toBeVisible()
  })
})
