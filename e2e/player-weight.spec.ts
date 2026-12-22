import { type Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * The video player is downloaded only where a video is drawn.
 */

/** A string every HLS player's code carries. It survives minification. */
const PLAYER_MARK = 'application/vnd.apple.mpegurl'

/**
 * The addresses of the scripts, among those `page` loads, that carry the player, and of those
 * whose code couldn't be read, which could be hiding it.
 */
async function playerScripts(page: Page, path: string) {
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
  const scripts = await Promise.all(bodies)
  return {
    player: scripts.filter(({ text }) => text?.includes(PLAYER_MARK)).map(({ url }) => url),
    unread: scripts.filter(({ text }) => text === null).map(({ url }) => url),
  }
}

// Without this, a mark that no longer matches would pass the tests below forever.
test('a feed page downloads the video player', async ({ signedIn: page }) => {
  const { player, unread } = await playerScripts(page, '/home')
  expect(unread).toEqual([])
  expect(player.length).toBeGreaterThan(0)
})

for (const path of ['/multis', '/subreddits']) {
  test(`${path} downloads no video player`, async ({ signedIn: page }) => {
    expect(await playerScripts(page, path)).toEqual({ player: [], unread: [] })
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
