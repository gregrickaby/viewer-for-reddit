import type { Locator, Page } from '@playwright/test'

import { expect, signIn, test } from './fixtures'

/*
 * The Home feed's post cards: Hide with Undo, Report, Share, Copy as Markdown, and the
 * sign-in-again panel for a session from before Hide and Report needed the `report` permission.
 */

const firstCard = (page: Page) => page.locator('main li[data-fullname]').first()

async function openMenu(card: Locator) {
  await card.getByRole('button', { name: 'More', exact: true }).click()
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
