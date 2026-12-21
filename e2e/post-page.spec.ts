import type { Page } from '@playwright/test'
import { chromium } from '@playwright/test'

import { expect, test } from './fixtures'
import { openOptions } from './thread'

/*
 * The post page's comments: the options menu, formatted text, and the signed-in
 * reader's own comment with and without JavaScript.
 */

const RICH = '/r/pics/comments/e2erich/rich_thread'

/** Opens the first post on Home and posts a comment; returns the post's address. */
async function postOwnComment(page: Page, text: string) {
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  await expect(page.locator('#comments article').first()).toBeVisible()
  await page.getByLabel('Comment', { exact: true }).fill(text)
  await page.getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(page.locator('#comments article', { hasText: text })).toBeVisible()
  await expect(page.getByText('sending…')).toHaveCount(0)
  return page.url()
}

test.describe('the comment menu', () => {
  test('Save keeps the comment and the row turns into Remove from saved', async ({
    signedIn: page,
    mock,
  }) => {
    await page.locator('main article h2 a').first().click()
    const comment = page.locator('#comments article').first()
    await expect(comment).toBeVisible()

    await openOptions(comment)
    await comment.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('status').getByText('Saved', { exact: true })).toBeVisible()
    await expect(comment.getByRole('button', { name: 'Remove from saved' })).toBeVisible()
    await expect
      .poll(async () => (await mock.state()).saved.filter((id) => id.startsWith('t1_')))
      .toHaveLength(1)
  })

  test('Edit opens the comment in a form, and saving sends the new text', async ({
    signedIn: page,
    mock,
  }) => {
    const text = `Edit me ${Date.now()}`
    await postOwnComment(page, text)
    const mine = page.locator('#comments article', { hasText: text })

    await openOptions(mine)
    await mine.getByRole('button', { name: 'Edit comment' }).click()
    const box = mine.getByRole('textbox', { name: 'Edit comment' })
    await expect(box).toBeVisible()
    await expect(box).toHaveValue(text)
    const edited = `${text} (edited)`
    await box.fill(edited)
    await mine.getByRole('button', { name: 'Save edit' }).click()
    await expect
      .poll(async () =>
        (await mock.state()).writes.some(
          ({ path, form }) => path === '/api/editusertext' && form.text === edited,
        ),
      )
      .toBe(true)
  })
})

test.describe('formatted comments', () => {
  test('a spoiler stays hidden until it is clicked', async ({ signedIn: page }) => {
    await page.goto(RICH)
    const spoiler = page.locator('#comments article').first().locator('label[data-spoiler]')
    await expect(spoiler).toBeVisible()
    await expect(spoiler.locator('input')).not.toBeChecked()
    await expect(spoiler.getByText('the butler did it')).toBeHidden()

    await spoiler.click()
    await expect(spoiler.locator('input')).toBeChecked()
    await expect(spoiler.getByText('the butler did it')).toBeVisible()
  })

  test('a wide table scrolls inside its own region, not the page', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto(RICH)
    const region = page
      .locator('#comments article')
      .first()
      .getByRole('region', { name: /^Table: Column1/ })
    await expect(region).toBeVisible()

    const sizes = await region.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }))
    expect(sizes.scroll).toBeGreaterThan(sizes.client)
    const moved = await region.evaluate((el) => {
      el.scrollLeft = 200
      return el.scrollLeft
    })
    expect(moved).toBeGreaterThan(0)
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.client)
  })
})

test.describe('your own comment without JavaScript', () => {
  test('shows Edit and Delete inline', async ({ signedIn: page, baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'Needs Chromium to turn scripting off')
    const text = `Inline actions ${Date.now()}`
    const address = await postOwnComment(page, text)
    const storageState = await page.context().storageState()

    // Playwright's `javaScriptEnabled: false` still parses <noscript> as an element, so scripting
    // is turned off in the browser itself, where the page shows what a reader without it sees.
    const browser = await chromium.launch({ args: ['--blink-settings=scriptEnabled=false'] })
    try {
      const context = await browser.newContext({ baseURL, storageState })
      const plain = await context.newPage()
      await plain.goto(address)
      const mine = plain.locator('#comments article', { hasText: text })
      await expect(mine).toBeVisible()

      await mine.locator('summary', { hasText: /^Edit$/ }).click()
      await expect(mine.getByRole('textbox', { name: 'Edit comment' })).toHaveValue(text)
      await expect(mine.getByRole('button', { name: 'Save edit' })).toBeVisible()

      await mine.getByRole('button', { name: 'Delete', exact: true }).click()
      const dialog = plain.getByRole('dialog', { name: 'Delete comment' })
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeVisible()
    } finally {
      await browser.close()
    }
  })
})
