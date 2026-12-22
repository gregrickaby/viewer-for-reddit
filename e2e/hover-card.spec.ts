import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * Hover cards use interest invokers (`interestfor`), which Chromium supports and
 * WebKit doesn't. The card is rendered by a Server Action, so this also catches a
 * card component or CSS module missing from the production build (ADR 0002).
 */

const CARD = '#hover-card'
const SUBREDDIT_LINK = 'main article a[interestfor="hover-card"][href^="/r/"]'
const USER_LINK = 'main article a[interestfor="hover-card"][href^="/user/"]'

/** Hovers the first link matching `selector` and waits for its card to finish loading. */
async function openCard(page: Page, selector: string) {
  await page.locator(selector).first().hover()
  const card = page.locator(`${CARD}:popover-open`)
  await expect(card).toBeVisible()
  await expect(card.locator('[aria-busy="true"]')).toHaveCount(0)
  return card
}

async function moveAway(page: Page) {
  // The header: nothing there has a card.
  await page.locator('header').first().hover()
  await expect(page.locator(`${CARD}:popover-open`)).toHaveCount(0)
}

test.describe('hover cards', () => {
  test("a Home card's community link shows its card", async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()
    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
  })

  test('hovering a subreddit or author shows its card, once per name', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    const actions: string[] = []
    page.on('request', (request) => {
      // Only card requests: the feed may run other Server Actions while the test hovers.
      if (request.headers()['next-action'] && request.postData()?.includes('"kind":')) {
        actions.push(request.postData()!)
      }
    })
    // Popular's cards name the community but show no author.
    await page.goto('/r/popular')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()

    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
    await moveAway(page)
    expect(actions).toHaveLength(1)
    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
    expect(actions).toHaveLength(1)
    await moveAway(page)

    // A community's own page keeps the cards that name the author, but not the community.
    await page.goto('/r/pics')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()

    await expect(await openCard(page, USER_LINK)).toContainText('karma')
    await moveAway(page)
    expect(actions).toHaveLength(2)
    await expect(await openCard(page, USER_LINK)).toContainText('karma')
    expect(actions).toHaveLength(2)
  })

  test('a community card, a user card, then the community card after going back asks once per page and name', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    const actions: string[] = []
    page.on('request', (request) => {
      if (request.headers()['next-action'] && request.postData()?.includes('"kind":')) {
        actions.push(request.postData()!)
      }
    })
    // Popular's cards name the community; opening one goes to that community, whose cards name
    // the author. Each page starts with no cards (ADR 0002), so coming back asks for the community
    // again, once, however often it is hovered on that page.
    await page.goto('/r/popular')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()

    const community = page.locator(SUBREDDIT_LINK).first()
    const target = await community.getAttribute('href')
    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
    await moveAway(page)
    await community.click()
    await expect(page).toHaveURL(new RegExp(`${target}/?$`))
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()
    await expect(await openCard(page, USER_LINK)).toContainText('karma')
    await moveAway(page)
    expect(actions).toHaveLength(2)

    await page.goBack()
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toBeAttached()
    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
    expect(actions).toHaveLength(3)
    expect(actions[2]).toBe(actions[0])

    // A second hover of the same name on this page is answered from its cards.
    await moveAway(page)
    await expect(await openCard(page, SUBREDDIT_LINK)).toContainText('members')
    await page.waitForTimeout(500)
    expect(actions).toHaveLength(3)
  })
})

test.describe('hover cards on a narrow window', () => {
  test('the card stays inside the viewport', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    for (const [path, selector] of [
      ['/r/popular', SUBREDDIT_LINK],
      ['/r/pics', USER_LINK],
    ] as const) {
      await page.goto(path)
      await expect(page.locator('main article').first()).toBeVisible()
      await expect(page.locator(CARD)).toBeAttached()
      const box = await (await openCard(page, selector)).boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(375)
      await moveAway(page)
    }
  })
})

test.describe('without interest invokers @webkit', () => {
  test('links stay plain links @webkit', async ({ signedIn: page, browserName }) => {
    test.skip(browserName !== 'webkit', 'Chromium supports interest invokers')
    await page.goto('/home')
    await expect(page.locator('main article').first()).toBeVisible()
    await expect(page.locator(CARD)).toHaveCount(0)
    const link = page.locator(SUBREDDIT_LINK).first()
    const href = await link.getAttribute('href')
    await link.click()
    await page.waitForURL(`**${href}`)
  })
})
