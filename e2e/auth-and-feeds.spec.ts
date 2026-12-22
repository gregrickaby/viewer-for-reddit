import { expect, signIn, test } from './fixtures'

test.describe('sign in and out', () => {
  test('a signed-out visit asks to sign in, then returns where it started', async ({
    page,
    mock,
  }) => {
    void mock
    await page.goto('/r/pics')
    await expect(page).toHaveURL(/\/\?next=%2Fr%2Fpics$/)
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/r/pics')
    await expect(page.getByRole('heading', { level: 1, name: /r\/pics/i })).toBeVisible()
  })

  test('a signed-out visit to an address the site does not have shows the 404 page', async ({
    page,
    mock,
  }) => {
    void mock
    const response = await page.goto('/no-such-page')
    expect(response?.status()).toBe(404)
    await expect(page).toHaveURL(/\/no-such-page$/)
    await expect(page.getByRole('heading', { level: 1, name: /doesn.t exist/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/')
  })

  test('signing out ends the session', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL((url) => url.pathname === '/')
    await page.goto('/home')
    await expect(page).toHaveURL(/\/\?next=%2Fhome$/)
  })
})

test.describe('feeds', () => {
  test('home lists posts, loads more as you scroll, and sorts', async ({ signedIn: page }) => {
    const titles = () => page.locator('main article h2').allTextContents()
    await expect(page.locator('main article').first()).toBeVisible()
    const first = await titles()
    expect(first).toHaveLength(25)

    // The next page is appended without a navigation, and the pager links are hidden.
    await expect(page.getByRole('link', { name: 'Next →' })).toBeHidden()
    const end = page.getByText("You've reached the end.")
    await page.mouse.move(640, 400)
    await expect(async () => {
      await page.mouse.wheel(0, 4000)
      await expect(end).toBeVisible({ timeout: 500 })
    }).toPass()
    const all = await titles()
    expect(all.length).toBeGreaterThan(first.length)
    expect(new Set(all).size).toBe(all.length)
    expect(page.url()).not.toContain('after=')

    await page.getByRole('button', { name: 'Sort by: Best' }).click()
    await page.getByRole('link', { name: 'Top', exact: true }).click()
    await page.waitForURL(/sort=top&t=week$/)
    await page.getByRole('button', { name: 'Sort by: Top' }).click()
    await expect(page.getByRole('link', { name: 'Top', exact: true })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  test('a profile loads more activity as you scroll', async ({ signedIn: page }) => {
    await page.goto('/user/spez')
    const titles = () => page.locator('main article h2').allTextContents()
    await expect(page.locator('main article').first()).toBeVisible()
    const first = await titles()
    // A profile lists posts and comments, and only posts have a heading. The mock puts a comment
    // after every third post, so a page of 25 is 19 posts and 6 comments.
    expect(await page.locator('main article').count()).toBe(25)
    expect(first).toHaveLength(19)

    await expect(page.getByRole('link', { name: 'Next →' })).toBeHidden()
    const end = page.getByText("You've reached the end.")
    await page.mouse.move(640, 400)
    await expect(async () => {
      await page.mouse.wheel(0, 4000)
      await expect(end).toBeVisible({ timeout: 500 })
    }).toPass()
    const all = await titles()
    expect(all.length).toBeGreaterThan(first.length)
    expect(new Set(all).size).toBe(all.length)
    expect(page.url()).not.toContain('after=')
  })

  test('a post opens with its comments, and the breadcrumb goes back', async ({
    signedIn: page,
  }) => {
    const title = await page.locator('main article h2 a').first().textContent()
    await page.locator('main article h2 a').first().click()
    await expect(page.getByRole('heading', { level: 1, name: title!.trim() })).toBeVisible()
    await expect(page.locator('#comments article').first()).toBeVisible()
    await page.getByRole('link', { name: 'Back to Home' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  })

  test('sign-in keeps working across a reload', async ({ page, mock }) => {
    void mock
    await signIn(page)
    await page.reload()
    await expect(page.locator('main article').first()).toBeVisible()
  })
})
