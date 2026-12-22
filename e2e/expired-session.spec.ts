import { type Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * An ended session: nothing a page asks for by itself signs the reader out. Buttons still do.
 */

const ENDED = 'Reddit needs you to sign in again.'

/** The access token is gone and Reddit turns the refresh token down, so the proxy asks and hears no. */
async function revoke(page: Page, mock: { control(options: { revoked: boolean }): Promise<void> }) {
  await mock.control({ revoked: true })
  await page.context().clearCookies({ name: '__Host-rv_at' })
}

const scrollToEnd = (page: Page) =>
  page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))

for (const [how, end] of [
  ['cookies gone', (page: Page) => page.context().clearCookies()],
  ['the token revoked', revoke],
] as const) {
  test(`scrolling a feed with ${how} keeps the page`, async ({ signedIn: page, mock }) => {
    await mock.control({ feedCopies: 12 })
    await page.reload()
    const titles = page.locator('main article h2 a')
    await expect(titles.first()).toBeVisible()
    await end(page, mock)

    await expect(async () => {
      await scrollToEnd(page)
      await expect(page.getByText(ENDED)).toBeVisible({ timeout: 1000 })
    }).toPass()
    await expect(page).toHaveURL(/\/home$/)
    await expect(titles.first()).toBeAttached()

    // A button the reader presses still signs out.
    await page
      .getByRole('button', { name: /^Upvote/ })
      .first()
      .click()
    await expect(page).toHaveURL(/reason=expired|error=session_expired/)
  })
}

test('the live event poll says so and keeps the page', async ({ signedIn: page, mock }) => {
  await page.clock.install()
  await page.goto('/live/e2elivethread1')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await revoke(page, mock)
  // The first run can beat hydration, which starts the timer.
  await expect(async () => {
    await page.clock.runFor(20_000)
    await expect(page.getByText(ENDED)).toBeVisible({ timeout: 1000 })
  }).toPass()
  await expect(page).toHaveURL(/\/live\/e2elivethread1$/)
})

test('typing in search keeps the page', async ({ signedIn: page, mock }) => {
  const field = page.getByRole('combobox').first()
  await expect(field).toBeVisible()
  await revoke(page, mock)
  let asked = false
  page.on('response', (response) => {
    if (response.request().method() === 'POST') asked = true
  })
  // Typed again until the box, once hydrated, asks.
  await expect(async () => {
    await field.fill('')
    await field.fill('pics')
    await expect.poll(() => asked, { timeout: 2000 }).toBe(true)
  }).toPass()
  await expect(page).toHaveURL(/\/home$/)
  await expect(field).toHaveValue('pics')
})

test('a hover card shows nothing and keeps the page', async ({ signedIn: page, mock }) => {
  const name = page.locator('main article a[interestfor="hover-card"][href^="/r/"]').first()
  await expect(name).toBeVisible()
  // The card's popover is there once its island has hydrated.
  const card = page.locator('#hover-card')
  await expect(card).toBeAttached()
  await revoke(page, mock)
  await name.hover()
  await expect(card).not.toBeAttached()
  await expect(page).toHaveURL(/\/home$/)
})

test('reloading after a background request ended the session says it ended, once', async ({
  signedIn: page,
  mock,
}) => {
  const field = page.getByRole('combobox').first()
  await expect(field).toBeVisible()
  await revoke(page, mock)
  await expect(async () => {
    await field.fill('')
    await field.fill('pics')
    const names = (await page.context().cookies()).map((cookie) => cookie.name)
    expect(names).not.toContain('__Host-rv_rt')
  }).toPass()
  await page.reload()
  await expect(page).toHaveURL(/error=session_expired/)
  await expect(page.getByText('Your session ended.')).toBeVisible()
  await page.goto('/saved')
  await expect(page).toHaveURL(/\?next=%2Fsaved$/)
})

test('a comment sent after the session was rejected keeps its draft', async ({
  signedIn: page,
  mock,
}) => {
  await page.goto('/r/pics/comments/e2elive')
  const box = page.locator('textarea').first()
  const send = page.getByRole('button', { name: 'Comment', exact: true }).first()
  await expect(async () => {
    await box.fill('')
    await box.fill('half a thought')
    await expect(send).toBeEnabled({ timeout: 1000 })
  }).toPass()
  await revoke(page, mock)
  await send.click()
  await expect(page.getByText(ENDED).first()).toBeVisible()
  await expect(box).toHaveValue('half a thought')
  await expect(page).toHaveURL(/\/comments\/e2elive$/)

  // Refresh keeps it too.
  await box.blur()
  await page.getByRole('button', { name: 'Open account menu' }).click()
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText('Send or clear your comment first.')).toBeVisible()
  await expect(box).toHaveValue('half a thought')
})

test('Refresh with a rejected token says so and keeps the page', async ({
  signedIn: page,
  mock,
}) => {
  const titles = page.locator('main article h2 a')
  await expect(titles.first()).toBeVisible()
  await revoke(page, mock)
  await page.getByRole('button', { name: 'Open account menu' }).click()
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText(ENDED)).toBeVisible()
  await expect(page).toHaveURL(/\/home$/)
  await expect(titles.first()).toBeVisible()
})

test('the new-comments poll with a rejected token says so and keeps the page', async ({
  signedIn: page,
  mock,
}) => {
  await page.clock.install()
  await page.goto('/r/pics/comments/e2elive')
  await expect(
    page.getByRole('status').filter({ hasText: 'Watching for new comments' }),
  ).toBeVisible()
  await revoke(page, mock)
  // The first run can beat hydration, which starts the timer.
  await expect(async () => {
    await page.clock.runFor(60_000)
    await expect(page.getByText(ENDED).first()).toBeVisible({ timeout: 1000 })
  }).toPass()
  await expect(page).toHaveURL(/\/comments\/e2elive$/)
})
