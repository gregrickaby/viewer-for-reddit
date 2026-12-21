import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * The full-screen picture viewer: a photo, a gallery, post text and a comment open it; the
 * close button, Escape and Back close it. Media hosts are blocked in these runs, so the checks
 * are about the dialog and the history, never the pixels.
 */

const PICTURE_POST = '/r/pics/comments/e2epic/picture_thread'
const PHOTO_POST = '/r/mildlyinteresting/comments/e2e0/post_0'

const card = (page: Page, id: string) => page.locator(`article[aria-labelledby="post-title-${id}"]`)
const viewer = (page: Page) => page.locator('dialog[open]')
const hashOf = (page: Page) => page.evaluate(() => window.location.hash)

/** Opens `link`, checks the viewer is up with its own history entry, and returns its dialog. */
async function open(page: Page, link: ReturnType<Page['locator']>) {
  const before = page.url()
  await link.click()
  await expect(viewer(page)).toBeVisible()
  await expect.poll(() => hashOf(page)).toBe('#lightbox')
  expect(page.url()).toBe(`${before}#lightbox`)
  return viewer(page)
}

async function expectClosed(page: Page, url: string) {
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect.poll(() => page.url()).toBe(url)
}

test.describe('the picture viewer', () => {
  test('a feed photo opens it, and the close button, Escape and Back each close it', async ({
    signedIn: page,
  }) => {
    await page.goto('/home')
    const link = card(page, 'e2e0').locator('a[data-picture]')
    // Without JavaScript the link goes to the post.
    await expect(link).toHaveAttribute('href', PHOTO_POST)
    const url = page.url()

    const dialog = await open(page, link)
    await dialog.getByRole('button', { name: 'Close lightbox' }).click()
    await expectClosed(page, url)
    await expect(link).toBeFocused()

    await open(page, link)
    await page.keyboard.press('Escape')
    await expectClosed(page, url)

    await open(page, link)
    await page.goBack()
    await expectClosed(page, url)
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  })

  test('a feed gallery opens it on the first picture', async ({ signedIn: page }) => {
    await page.goto('/home')
    const gallery = card(page, 'e2eh')
    await gallery.scrollIntoViewIfNeeded()
    const dialog = await open(page, gallery.locator('a[data-picture]').first())
    await expect(dialog.getByRole('group', { name: 'Slides' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
  })

  test('a picture in a post is a link to its file, and a picture in its text and in a comment open it', async ({
    signedIn: page,
  }) => {
    await page.goto(PICTURE_POST)
    const url = page.url()
    const inText = page.locator('main article').first().locator('a[data-picture]')
    await expect(inText).toHaveAttribute('href', 'https://i.redd.it/e2epic.jpg')
    await open(page, inText)
    await page.keyboard.press('Escape')
    await expectClosed(page, url)

    const inComment = page.locator('#comments a[data-picture]').first()
    await expect(inComment).toHaveAttribute('href', 'https://i.redd.it/e2epic.jpg')
    await open(page, inComment)
    await page.goBack()
    await expectClosed(page, url)
    await expect(page.locator('#comments article').first()).toBeVisible()
  })

  test('the photo on a post page opens it, and a post over the feed stays through the first Back', async ({
    signedIn: page,
  }) => {
    await page.goto('/home')
    await card(page, 'e2e0').locator('h2 a').click()
    await page.waitForURL(/\/comments\/e2e0\//)
    const post = page.url()
    const link = page
      .locator('main article[aria-labelledby="post-title-e2e0"] a[data-picture]')
      .first()
    // The full-size file the post offers: its preview source, which is as large as the original.
    await expect(link).toHaveAttribute('href', /^https:\/\/preview\.redd\.it\/p5ljkdrstbsh1\.png/)

    await open(page, link)
    await page.goBack()
    await expectClosed(page, post)
    await expect(page.locator('#comments article').first()).toBeVisible()

    await page.goBack()
    await page.waitForURL(/\/home$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  })

  test('a page that loads on #lightbox opens nothing', async ({ signedIn: page }) => {
    await page.goto('/home#lightbox')
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
  })
})

test.describe('the viewer over a scrolled page', () => {
  // Headless Chromium draws overlay scrollbars, so this cannot see a classic scrollbar's overlap:
  // that was measured by hand with classic scrollbars at 1568px.
  test('fills the width the page has, keeps its close button 12px in, and leaves the page where it was', async ({
    signedIn: page,
    mock,
  }) => {
    await mock.control({ feedCopies: 4 })
    await page.setViewportSize({ width: 1568, height: 900 })
    await page.goto('/home')
    await expect(card(page, 'e2e0')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 600))
    const before = await page.evaluate(() => ({
      scrollY: window.scrollY,
      width: document.documentElement.clientWidth,
    }))

    // A link well inside the viewport, so clicking it doesn't scroll the page.
    const index = await page.locator('article a[data-picture]').evaluateAll((links) =>
      links.findIndex((link) => {
        const { bottom, top } = link.getBoundingClientRect()
        return top > 150 && bottom < window.innerHeight - 50
      }),
    )
    expect(index).toBeGreaterThanOrEqual(0)
    const link = page.locator('article a[data-picture]').nth(index)
    const dialog = await open(page, link)
    // The panel grows in from 94% scale; measure it at full size.
    await dialog.evaluate((element) =>
      Promise.all(element.getAnimations().map((animation) => animation.finished)),
    )
    const gaps = await page.evaluate(() => {
      const panel = document.querySelector('dialog[open]')!.getBoundingClientRect()
      const close = document
        .querySelector('dialog[open] button[aria-label="Close lightbox"]')!
        .getBoundingClientRect()
      return { close: panel.right - close.right, panel: panel.right }
    })
    expect(gaps.panel).toBe(before.width)
    expect(Math.round(gaps.close)).toBe(12)
    await dialog.getByRole('button', { name: 'Close lightbox' }).click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)

    const after = await page.evaluate(() => ({
      scrollY: window.scrollY,
      width: document.documentElement.clientWidth,
    }))
    expect(after.width).toBe(before.width)
    expect(Math.abs(after.scrollY - before.scrollY)).toBeLessThan(2)
  })
})
