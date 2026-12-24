import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Locator, Page, Route } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * A video started in a feed carries on in its post, and the feed's video is at the spot reached
 * there, paused, once the reader goes back. The stream is a 40 second clip (e2e/clip).
 */

const TITLE = 'The dog who supported his best friend'
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

// The service worker would fetch outside addresses itself, past the routes.
test.use({ serviceWorkers: 'block' })

/** A file of the clip, or the part of it a media element asks for. */
function send(route: Route, file: string) {
  const body = readFileSync(path.join(process.cwd(), 'e2e/clip', file))
  const contentType = file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp4'
  const headers: Record<string, string> = { 'access-control-allow-origin': '*' }
  const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '')
  if (!range) return route.fulfill({ body, contentType, headers })
  const start = Number(range[1])
  const end = range[2] ? Number(range[2]) : body.length - 1
  headers['accept-ranges'] = 'bytes'
  headers['content-range'] = `bytes ${start}-${end}/${body.length}`
  return route.fulfill({
    body: body.subarray(start, end + 1),
    contentType,
    headers,
    status: 206,
  })
}

/**
 * Serves the clip for Reddit's media host, and a pixel for every other outside address, so a
 * console error is the app's own. With `broken`, the stream fails and only the MP4 answers.
 */
async function serve(page: Page, broken: boolean) {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
    const url = new URL(route.request().url())
    const file = url.pathname.split('/').pop()!
    if (url.hostname !== 'v.redd.it') {
      return route.fulfill({ body: PIXEL, contentType: 'image/png' })
    }
    if (file.endsWith('.m3u8') && broken) return route.abort()
    if (file === 'HLSPlaylist.m3u8') return send(route, 'master.m3u8')
    if (/^(media\.m3u8|init\.mp4|segment\d\.m4s)$/.test(file)) return send(route, file)
    return send(route, 'clip.mp4')
  })
}

const stateOf = (video: Locator) =>
  video.evaluate((el: HTMLVideoElement) => ({
    muted: el.muted,
    paused: el.paused,
    rate: el.playbackRate,
    time: el.currentTime,
    volume: el.volume,
  }))

const playingCount = (page: Page) =>
  page
    .locator('video')
    .evaluateAll((all) => all.filter((el) => !(el as HTMLVideoElement).paused).length)

interface Journey {
  broken?: boolean
  feed: string
  touch: boolean
}

async function journey(page: Page, { broken = false, feed: address, touch }: Journey) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    // The broken stream is the failure this case makes itself.
    if (broken && message.location().url.includes('.m3u8')) return
    if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`)
  })
  await serve(page, broken)
  await page.goto(address)

  const press = (target: Locator) => (touch ? target.tap() : target.click())
  const card = page.locator('main article', { hasText: TITLE }).first()
  const feed = card.locator('video')
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await press(card.getByRole('button', { name: 'Play' }).first())
  await expect.poll(async () => (await stateOf(feed)).time).toBeGreaterThan(0.2)

  // Spot, speed and volume, through the player's own controls, with the clip paused. Not by
  // tapping the picture: so soon after the tap on Play, that is a double tap, for fullscreen.
  await card.locator('[data-play]').press('Enter')
  await expect.poll(async () => (await stateOf(feed)).paused).toBe(true)
  await card.getByRole('slider', { name: 'Seek' }).fill('10')
  await press(card.getByRole('button', { name: 'Settings' }))
  await press(card.getByRole('menuitem', { name: /Playback speed/ }))
  await press(card.getByRole('menuitemradio', { name: '1.5x' }))
  await card.getByRole('button', { name: 'Mute' }).press('ArrowUp')
  await press(card.locator('[data-play]'))
  await expect.poll(async () => (await stateOf(feed)).paused).toBe(false)
  // Muted while it plays: Linux WebKit unmutes a video that was muted while paused, as it plays.
  await card.getByRole('button', { name: 'Mute' }).press('Enter')
  await expect(card.getByRole('button', { name: 'Unmute' })).toBeVisible()
  const sound = await stateOf(feed)
  expect(sound).toMatchObject({ muted: true, paused: false, rate: 1.5 })
  expect(sound.volume).toBeGreaterThan(0.25)

  const left = (await stateOf(feed)).time
  await press(card.locator('h2 a'))
  const stack = page.locator('[data-post-stack]')
  const post = stack.locator('video')
  await expect.poll(async () => (await stateOf(post)).time).toBeGreaterThanOrEqual(left)
  await expect.poll(async () => (await stateOf(post)).paused).toBe(false)
  const arrived = await stateOf(post)
  expect(arrived.time).toBeLessThan(left + 6)
  expect(arrived).toMatchObject({ muted: true, rate: 1.5, volume: sound.volume })
  expect(await playingCount(page)).toBeLessThanOrEqual(1)
  await expect(stack.getByRole('button', { name: 'Unmute' })).toBeVisible()
  await stack.getByRole('button', { name: 'Settings' }).press('Enter')
  await expect(stack.getByRole('menuitem', { name: /Playback speed/ })).toContainText('1.5x')
  await page.keyboard.press('Escape')

  await stack.getByRole('slider', { name: 'Seek' }).fill('25')
  await expect.poll(async () => (await stateOf(post)).time).toBeGreaterThanOrEqual(25)
  const address2 = page.url()
  const reached = (await stateOf(post)).time
  await page.goBack()

  await expect(stack).toHaveCount(0)
  await expect.poll(async () => (await stateOf(feed)).time).toBeGreaterThanOrEqual(reached - 0.5)
  const back = await stateOf(feed)
  expect(back.time).toBeLessThan(reached + 3)
  expect(back).toMatchObject({ muted: true, paused: true, rate: 1.5, volume: sound.volume })
  expect(await playingCount(page)).toBe(0)
  await expect(card.getByRole('button', { name: 'Unmute' })).toBeVisible()

  await page.goto(address2)
  const alone = page.locator('main article video').first()
  // The stream is attached, and has had time to start by itself.
  await expect.poll(() => alone.getAttribute('src')).not.toBeNull()
  await page.waitForTimeout(500)
  expect(await stateOf(alone)).toMatchObject({ muted: false, paused: true, rate: 1, time: 0 })

  expect(errors).toEqual([])
}

const feeds = { Home: '/home', 'a community page': '/r/interestingasfuck' }
const inputs = {
  'a mouse': { hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } },
  touch: { hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } },
}

for (const [input, options] of Object.entries(inputs)) {
  test.describe(`a video's place with ${input}`, () => {
    test.use(options)

    for (const [name, feed] of Object.entries(feeds)) {
      test(`carries between ${name} and its post @webkit`, async ({ signedIn: page }) => {
        await journey(page, { feed, touch: options.hasTouch })
      })
    }

    test(`carries over when only the MP4 plays, with ${input}`, async ({ signedIn: page }) => {
      await journey(page, { broken: true, feed: '/home', touch: options.hasTouch })
    })
  })
}

test('a spot reached in a post lasts through another page and Back @webkit', async ({
  signedIn: page,
}) => {
  await serve(page, false)
  await page.goto('/home')
  const card = page.locator('main article', { hasText: TITLE }).first()
  const feed = card.locator('video')
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await card.getByRole('button', { name: 'Play' }).first().click()
  await expect.poll(async () => (await stateOf(feed)).time).toBeGreaterThan(0.2)

  await card.locator('h2 a').click()
  const stack = page.locator('[data-post-stack]')
  const post = stack.locator('video')
  await expect.poll(async () => (await stateOf(post)).paused).toBe(false)
  await stack.getByRole('slider', { name: 'Seek' }).fill('25')
  await stack.getByRole('button', { name: 'Mute' }).press('Enter')

  // The community page shows the same video, untouched.
  await stack.getByRole('link', { name: 'r/interestingasfuck' }).first().click()
  await page.waitForURL(/\/r\/interestingasfuck$/)
  await expect(stack).toHaveCount(0)
  await expect(page.locator('main article', { hasText: TITLE }).first()).toBeVisible()
  await page.goBack()
  await page.waitForURL(/\/comments\//)
  await expect.poll(async () => (await stateOf(post)).time).toBeGreaterThanOrEqual(24.5)
  expect((await stateOf(post)).muted).toBe(true)

  await page.goBack()
  await expect(stack).toHaveCount(0)
  await expect.poll(async () => (await stateOf(feed)).time).toBeGreaterThanOrEqual(24.5)
  expect(await stateOf(feed)).toMatchObject({ muted: true, paused: true })
})

test('an untouched copy stays at 0:00 in its post through a profile and Back @webkit', async ({
  signedIn: page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`)
  })
  await serve(page, false)
  await page.goto('/home')
  const card = page.locator('main article', { hasText: TITLE }).first()
  const feed = card.locator('video')
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await card.getByRole('button', { name: 'Play' }).first().click()
  await expect.poll(async () => (await stateOf(feed)).time).toBeGreaterThan(0.2)
  await card.getByRole('slider', { name: 'Seek' }).fill('10')

  await card.locator('h2 a').click()
  const stack = page.locator('[data-post-stack]')
  const post = stack.locator('video')
  await expect.poll(async () => (await stateOf(post)).paused).toBe(false)
  await stack.getByRole('slider', { name: 'Seek' }).fill('25')
  await stack.getByRole('button', { name: 'Settings' }).press('Enter')
  await stack.getByRole('menuitem', { name: /Playback speed/ }).press('Enter')
  await stack.getByRole('menuitemradio', { name: '1.5x' }).press('Enter')
  // Muted last, as it plays on from there: Linux WebKit unmutes a video as its speed changes, or
  // as it plays after it was muted while not playing.
  await expect.poll(async () => (await stateOf(post)).time).toBeGreaterThan(25.2)
  await stack.getByRole('button', { name: 'Mute' }).press('Enter')
  await expect(stack.getByRole('button', { name: 'Unmute' })).toBeVisible()
  await expect.poll(async () => (await stateOf(post)).time).toBeGreaterThanOrEqual(25)
  expect(await stateOf(post)).toMatchObject({ muted: true, rate: 1.5 })

  /** The video once its stream is attached, and has had time to move to a held spot. */
  const settled = async (video: Locator) => {
    await video.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect.poll(() => video.getAttribute('src')).not.toBeNull()
    await page.waitForTimeout(500)
    return stateOf(video)
  }
  const untouched = { muted: false, paused: true, rate: 1, time: 0 }

  // By links only: a load would forget every video's place.
  await stack.getByRole('link', { name: 'r/interestingasfuck' }).first().click()
  await page.waitForURL(/\/r\/interestingasfuck$/)
  await expect(stack).toHaveCount(0)
  expect(await settled(feed.last())).toMatchObject(untouched)
  await card.locator('h2 a').click()
  expect(await settled(post)).toMatchObject(untouched)

  await stack.locator('a[href^="/user/"]').first().click()
  await page.waitForURL(/\/user\//)
  await expect(stack).toHaveCount(0)
  await page.goBack()
  await page.waitForURL(/\/comments\//)
  expect(await settled(post)).toMatchObject(untouched)

  await page.goBack()
  await page.waitForURL(/\/r\/interestingasfuck$/)
  await expect(stack).toHaveCount(0)
  expect(await settled(card.locator('video'))).toMatchObject(untouched)

  expect(errors).toEqual([])
})
