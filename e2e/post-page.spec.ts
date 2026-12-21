import type { Page } from '@playwright/test'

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
  // Script-less readers get the shell only (platform.spec.ts): the comments stream in hidden
  // segments that a script reveals. The Edit form and the Delete button are in the HTML sent.
  test('is sent with its inline Edit form and Delete button', async ({ signedIn: page }) => {
    const text = `Inline actions ${Date.now()}`
    const address = await postOwnComment(page, text)

    const response = await page.request.get(address)
    expect(response.ok()).toBe(true)
    const html = await response.text()
    // The comment's own markup: after `#comments`, and not inside a script, where the RSC payload repeats it.
    const comments = html.indexOf('id="comments"')
    expect(comments).toBeGreaterThan(-1)
    const start = html.indexOf(text, comments)
    expect(start).toBeGreaterThan(-1)
    expect(html.lastIndexOf('<script', start)).toBeLessThan(html.lastIndexOf('</script>', start))
    const mine = html.slice(start, start + 6000)

    expect(mine).toMatch(/<summary[^>]*>Edit<\/summary>/)
    expect(mine).toContain('Edit comment')
    expect(mine).toContain('Save edit')
    expect(mine).toMatch(/<noscript>\s*<button[^>]*>Delete<\/button>/)
  })
})
