import { type Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * The video player is downloaded only where a video is drawn.
 */

/** Strings that survive minification, each in one part of the player and in no page's own scripts. */
const MARKS = {
  /** The half that attaches the stream. */
  engine: '[media:video_error]',
  /** The controls and the error message. */
  chrome: 'This video cannot be played.',
  /** The hls.js library. */
  hlsjs: 'hlsManifestParsed',
}

/**
 * For each mark, the addresses of the scripts `page` loads that carry it, and the addresses of
 * those whose code couldn't be read, which could be hiding one. `after` runs once the page is up.
 */
async function playerScripts(page: Page, path: string, after?: () => Promise<void>) {
  const bodies: Promise<{ url: string; text: string | null }>[] = []
  page.on('response', (response) => {
    if (response.request().resourceType() !== 'script') return
    const url = response.url()
    bodies.push(
      response.text().then(
        (text) => ({ url, text }),
        () => ({ url, text: null }),
      ),
    )
  })
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await after?.()
  const scripts = await Promise.all(bodies)
  const carrying = (mark: string) =>
    scripts.filter(({ text }) => text?.includes(mark)).map(({ url }) => url)
  return {
    engine: carrying(MARKS.engine),
    chrome: carrying(MARKS.chrome),
    hlsjs: carrying(MARKS.hlsjs),
    unread: scripts.filter(({ text }) => text === null).map(({ url }) => url),
  }
}

// Without this, a mark that no longer matches would pass the tests below forever.
test('a feed page downloads the video player', async ({ signedIn: page }) => {
  // hls.js is fetched only as a video nears the screen, so wait for that script itself.
  const hlsjs = page.waitForResponse(
    async (response) =>
      response.request().resourceType() === 'script' &&
      (await response.text().catch(() => '')).includes(MARKS.hlsjs),
  )
  const found = await playerScripts(page, '/home', async () => {
    await page
      .locator('main article [role="group"] > video[preload="metadata"]')
      .first()
      .scrollIntoViewIfNeeded()
    await hlsjs
  })
  expect(found.unread).toEqual([])
  expect(found.engine).not.toEqual([])
  expect(found.chrome).not.toEqual([])
  expect(found.hlsjs).not.toEqual([])
})

for (const path of ['/multis', '/subreddits']) {
  test(`${path} downloads no video player`, async ({ signedIn: page }) => {
    expect(await playerScripts(page, path)).toEqual({
      engine: [],
      chrome: [],
      hlsjs: [],
      unread: [],
    })
  })
}

test('a video that arrives by infinite scroll gets its player', async ({
  signedIn: page,
  mock,
}) => {
  await mock.control({ feedCopies: 3 })
  await page.reload()
  const videos = page.locator('main article video:not(noscript video)')
  const players = videos.and(page.locator('[src]'))
  await expect(videos.first()).toBeAttached()
  const first = await videos.count()

  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    expect(await videos.count()).toBeGreaterThan(first)
  }).toPass()
  const added = videos.nth(first)
  await added.scrollIntoViewIfNeeded()
  // Only the player's code gives the element a source.
  await expect(players.and(added)).toBeAttached()
  // Offsite media is blocked here, and only the player's code says a video can't be played.
  await expect(
    added.locator('xpath=ancestor::article').getByText('This video cannot be played.'),
  ).toBeAttached()
})
