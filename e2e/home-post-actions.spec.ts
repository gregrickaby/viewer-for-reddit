import type { Locator, Page } from '@playwright/test'

import { expect, signIn, test } from './fixtures'

/*
 * The Home feed's post cards: Hide with Undo, Report, Share, Copy as Markdown, and the
 * sign-in-again panel for a session from before Hide and Report needed the `report` permission.
 */

const firstCard = (page: Page) => page.locator('main li[data-fullname]').first()

async function openMenu(card: Locator) {
  await card.getByRole('button', { name: /^More\b/ }).click()
}

/** Opens the feed's first post over the feed, and returns its fullname and its card there. */
async function openFirstPost(page: Page) {
  const card = firstCard(page)
  const fullname = (await card.getAttribute('data-fullname'))!
  await card.locator('h2 a').click()
  await expect(page).toHaveURL(/\/comments\//)
  return { fullname, post: page.locator('[data-post-stack] article').first() }
}

/** Goes back to the feed, which stayed under the post, and expects it without that post. */
async function backToFeedWithout(page: Page, fullname: string) {
  await page.goBack()
  await expect(page).toHaveURL(/\/home$/)
  await expect(page.locator(`li[data-fullname="${fullname}"] article`)).toHaveCount(0)
}

test.describe('hide', () => {
  test('hiding a post gives way to a row with Undo, and Undo brings the card back', async ({
    signedIn: page,
    mock,
  }) => {
    const card = firstCard(page)
    const fullname = (await card.getAttribute('data-fullname'))!
    await expect(card.locator('article')).toBeVisible()

    await openMenu(card)
    await card.getByRole('button', { name: 'Hide', exact: true }).click()
    await expect(card.getByText('Post hidden')).toBeVisible()
    await expect(card.locator('article')).toHaveCount(0)
    await expect
      .poll(async () => (await mock.state()).writes.filter(({ path }) => path === '/api/hide'))
      .toEqual([{ path: '/api/hide', form: { id: fullname } }])

    await card.getByRole('button', { name: 'Undo' }).click()
    await expect(card.locator('article')).toBeVisible()
    await expect(card.getByText('Post hidden')).toHaveCount(0)
    await expect
      .poll(async () => (await mock.state()).writes.filter(({ path }) => path === '/api/unhide'))
      .toEqual([{ path: '/api/unhide', form: { id: fullname } }])
  })

  test('from the post opened over the feed, goes back to the feed without it', async ({
    signedIn: page,
    mock,
  }) => {
    const { fullname, post } = await openFirstPost(page)

    await openMenu(post)
    await post.getByRole('button', { name: 'Hide', exact: true }).click()
    await expect(page.locator('[data-post-stack]').getByText('Post hidden')).toBeVisible()
    await expect
      .poll(async () => (await mock.state()).writes.map(({ path }) => path))
      .toContain('/api/hide')

    await backToFeedWithout(page, fullname)
  })
})

test.describe('delete your own post', () => {
  const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Delete this post?' })

  async function deleteFrom(page: Page, card: Locator) {
    await openMenu(card)
    await card.getByRole('button', { name: 'Delete post' }).click()
    await dialogOf(page).getByRole('button', { name: 'Delete', exact: true }).click()
  }

  const deletes = async (mock: { state(): Promise<{ writes: Array<{ path: string }> }> }) =>
    (await mock.state()).writes.filter(({ path }) => path === '/api/del')

  test.beforeEach(async ({ signedIn: page, mock }) => {
    await mock.control({ ownPost: true })
    await page.reload()
  })

  test('from the feed, the post leaves the list at once', async ({ signedIn: page, mock }) => {
    const card = firstCard(page)
    const fullname = (await card.getAttribute('data-fullname'))!

    await deleteFrom(page, card)
    await expect(page.locator(`li[data-fullname="${fullname}"] article`)).toHaveCount(0)
    await expect.poll(() => deletes(mock)).toEqual([{ path: '/api/del', form: { id: fullname } }])
  })

  test('from the post opened over the feed, goes back to the feed without it', async ({
    signedIn: page,
    mock,
  }) => {
    const card = firstCard(page)
    const fullname = (await card.getAttribute('data-fullname'))!
    await card.locator('h2 a').click()
    await expect(page).toHaveURL(/\/comments\//)

    await deleteFrom(page, page.locator('[data-post-stack] article').first())
    await expect(page).toHaveURL(/\/home$/)
    await expect(page.locator(`li[data-fullname="${fullname}"] article`)).toHaveCount(0)
    await expect.poll(async () => (await deletes(mock)).length).toBe(1)
  })

  test('from a post page opened directly, goes to the community', async ({ signedIn: page }) => {
    const href = (await firstCard(page).locator('h2 a').getAttribute('href'))!
    await page.goto(href)

    await deleteFrom(page, page.locator('main article').first())
    await expect(page).toHaveURL(new RegExp(`${/^\/r\/[^/]+/.exec(href)![0]}$`))
  })
})

test.describe('report', () => {
  test('choosing a reason and sending it thanks the reader, then shows the hidden row', async ({
    signedIn: page,
    mock,
  }) => {
    const card = firstCard(page)
    const fullname = (await card.getAttribute('data-fullname'))!

    await openMenu(card)
    await card.getByRole('button', { name: 'Report', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Report post' })
    await expect(dialog).toBeVisible()
    await dialog.locator('label', { hasText: /^Spam$/ }).click()
    await dialog.getByRole('button', { name: 'Report', exact: true }).click()

    await expect(
      dialog.getByText('Thanks. We sent your report and hid this post for you.'),
    ).toBeVisible()
    await expect
      .poll(async () => (await mock.state()).writes.filter(({ path }) => path === '/api/report'))
      .toEqual([
        {
          path: '/api/report',
          form: { api_type: 'json', thing_id: fullname, reason: 'Spam' },
        },
      ])

    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()
    await expect(card.getByText('Post hidden')).toBeVisible()
  })

  test('from the post opened over the feed, goes back to the feed without it', async ({
    signedIn: page,
  }) => {
    const { fullname, post } = await openFirstPost(page)

    await openMenu(post)
    await post.getByRole('button', { name: 'Report', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Report post' })
    await dialog.locator('label', { hasText: /^Spam$/ }).click()
    await dialog.getByRole('button', { name: 'Report', exact: true }).click()
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()

    await backToFeedWithout(page, fullname)
  })
})

test.describe('share', () => {
  test('copies the post address when the device has no share sheet', async ({ signedIn: page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    })
    const card = firstCard(page)
    const href = (await card.locator('h2 a').getAttribute('href'))!

    await card.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(page.getByRole('status').getByText('Link copied', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      new URL(href, page.url()).href,
    )
  })
})

test.describe('copy as Markdown', () => {
  test('the options menu copies the post for pasting into an LLM', async ({ signedIn: page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const card = firstCard(page)
    const title = (await card.locator('h2').textContent())!.trim()

    await openMenu(card)
    await card.getByRole('button', { name: 'Copy as Markdown' }).click()
    await expect(
      page.getByRole('status').getByText('Copied as Markdown', { exact: true }),
    ).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.startsWith(`# ${title}\n`)).toBe(true)
    expect(copied).toContain('https://www.reddit.com/r/')
  })
})

test.describe('a sign-in without the report permission', () => {
  test('Hide asks the reader to sign in again, and sends nothing to Reddit', async ({
    page,
    mock,
  }) => {
    await mock.control({ omitScope: 'report' })
    await signIn(page)
    const card = firstCard(page)

    await openMenu(card)
    await card.getByRole('button', { name: 'Hide', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Hide post' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('To hide posts, sign in again.', { exact: false })).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
      'href',
      '/api/auth/login?next=%2Fhome',
    )
    await expect(card.locator('article')).toBeVisible()
    expect((await mock.state()).writes.map(({ path }) => path)).not.toContain('/api/hide')
  })

  test('Report switches to the sign-in request in the same panel', async ({ page, mock }) => {
    await mock.control({ omitScope: 'report' })
    await signIn(page)
    const card = firstCard(page)

    await openMenu(card)
    await card.getByRole('button', { name: 'Report', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Report post' })
    await dialog.locator('label', { hasText: /^Spam$/ }).click()
    await dialog.getByRole('button', { name: 'Report', exact: true }).click()

    await expect(
      dialog.getByText('To report posts, sign in again.', { exact: false }),
    ).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Sign in again' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Report', exact: true })).toHaveCount(0)
    expect((await mock.state()).writes.map(({ path }) => path)).not.toContain('/api/report')
  })
})
