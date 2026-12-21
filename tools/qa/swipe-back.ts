/*
 * QA for swiping back from a post with real touch input in Chromium's Android
 * emulation. Opens a post from the middle of the feed, then: a short drag that snaps
 * back, and a long one that goes back. Screenshots each step, light and dark. Then
 * with reduced motion: the page under the post stays still, and a swipe still goes back.
 * Then the strip's styles arriving after it opens: the post comes into view, no going back.
 * Then a script scrolling the strip sideways: the post stays open.
 * Last, a device with no pointer at all: the post takes the page's place, as with a mouse.
 * Needs the app running against the mock Reddit (e2e/mock-reddit).
 *
 * Usage: npx tsx tools/qa/swipe-back.ts <app url> <screenshot dir> [width, default 412]
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, devices, type CDPSession, type Page } from '@playwright/test'

const [app = 'http://localhost:3147', out = 'test-results/qa', width = '412'] =
  process.argv.slice(2)
const WIDTH = Number(width)
const results: string[] = []
const problems: string[] = []

function check(name: string, ok: boolean, detail = '') {
  results.push(`${ok ? 'pass' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) problems.push(name)
}

/** One finger down at `from`, moved to `to` in `steps` frames, optionally lifted. */
async function touchDrag(
  cdp: CDPSession,
  page: Page,
  from: [number, number],
  to: [number, number],
  { steps = 12, lift = true, stepMs = 16 } = {},
) {
  const point = (x: number, y: number) => ({ touchPoints: [{ x, y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(...from) })
  for (let i = 1; i <= steps; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / steps
    const y = from[1] + ((to[1] - from[1]) * i) / steps
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(x, y) })
    await page.waitForTimeout(stepMs)
  }
  if (lift) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Where the strip is scrolled (0 is the page, its width is the post), and the page's slide. */
function state(page: Page) {
  return page.evaluate(() => {
    const strip = document.querySelector<HTMLElement>('[data-post-stack]')
    // The feed's root: the shown child of <main> beside the strip.
    const feed = [...document.querySelector('main')!.children].find(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.hasAttribute('data-post-stack') &&
        el.style.display !== 'none',
    )!
    return {
      strip: strip ? Math.round(strip.scrollLeft) : null,
      mainTranslate: getComputedStyle(feed).translate,
      mainInert: feed.inert,
      scrollY: Math.round(window.scrollY),
      path: location.pathname,
    }
  })
}

async function run(colorScheme: 'light' | 'dark') {
  const browser = await chromium.launch()
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: WIDTH, height: WIDTH < 600 ? 915 : 1024 },
    baseURL: app,
    colorScheme,
  })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  page.on('console', (message) => {
    if (message.text().startsWith('DBG')) results.push(`log ${message.text()}`)
    if (message.type() === 'error' && !message.text().includes('net::ERR_FAILED'))
      problems.push(`console: ${message.text().slice(0, 160)}`)
  })
  const cdp = await context.newCDPSession(page)
  const shot = (name: string) =>
    page.screenshot({ path: path.join(out, `swipe-${WIDTH}-${colorScheme}-${name}.png`) })

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  const titles = page.locator('main article h2 a')
  await titles.first().waitFor({ timeout: 120_000 })

  await page.evaluate(() => window.scrollTo(0, 1500))
  await page.waitForTimeout(500)
  const index = await titles.evaluateAll((links) =>
    links.findIndex((link) => {
      const box = link.getBoundingClientRect()
      return box.width > 0 && box.top > 120 && box.bottom < window.innerHeight - 120
    }),
  )
  const left = await page.evaluate(() => window.scrollY)
  await titles.nth(index).click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.waitForTimeout(600)
  const opened = await state(page)
  await shot('0-post-open')
  check(
    `${colorScheme}: the post opens over the feed`,
    opened.strip !== null && opened.strip > 0,
    JSON.stringify(opened),
  )
  check(
    `${colorScheme}: the feed keeps its spot underneath`,
    opened.scrollY === left,
    `${left} -> ${opened.scrollY}`,
  )
  check(`${colorScheme}: the feed is inert under the post`, opened.mainInert)

  // The post scrolls on its own.
  await touchDrag(cdp, page, [200, 700], [205, 300], { steps: 10 })
  await page.waitForTimeout(600)
  const postScrolled = await page.evaluate(
    () => document.querySelector('[data-post-stack] > :last-child > *')!.scrollTop,
  )
  check(
    `${colorScheme}: a vertical drag scrolls the post`,
    postScrolled > 100,
    String(postScrolled),
  )
  check(`${colorScheme}: ...and not the feed`, (await state(page)).scrollY === left)

  // A slow drag to 40% of the width, held: the post follows, the feed shows behind it.
  const y = 500
  const x0 = 60
  await touchDrag(cdp, page, [x0, y], [x0 + WIDTH * 0.4, y], { lift: false, stepMs: 40 })
  await page.waitForTimeout(100)
  const held = await state(page)
  await shot('1-drag-40')
  check(
    `${colorScheme}: the post follows the thumb`,
    held.strip !== null && Math.abs(opened.strip! - held.strip - WIDTH * 0.4) < 24,
    JSON.stringify(held),
  )
  check(
    `${colorScheme}: the feed slides in behind it`,
    held.mainTranslate !== opened.mainTranslate,
    `${opened.mainTranslate} -> ${held.mainTranslate}`,
  )

  // Let go there: it snaps back and stays on the post.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(900)
  const rested = await state(page)
  await shot('2-snapped-back')
  check(
    `${colorScheme}: letting go short stays on the post`,
    rested.path.includes('/comments/'),
    rested.path,
  )
  check(
    `${colorScheme}: the post settles back in place`,
    rested.strip === opened.strip,
    JSON.stringify(rested),
  )

  // A long drag: mid-swipe frame, then the feed at the spot it was left.
  await touchDrag(cdp, page, [x0, y], [x0 + WIDTH * 0.65, y], { lift: false, stepMs: 30 })
  await shot('3-drag-65')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(100)
  await shot('4-settling')
  const wentBack = await page
    .waitForURL('**/home', { timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  check(`${colorScheme}: a long drag goes back`, wentBack, page.url())
  await page.waitForTimeout(800)
  await shot('5-back-on-feed')
  const back = await state(page)
  check(
    `${colorScheme}: back lands on the same spot`,
    Math.abs(back.scrollY - left) <= 2,
    `left ${left}, landed ${back.scrollY}`,
  )
  check(
    `${colorScheme}: the post is gone and the feed is live`,
    back.strip === null && !back.mainInert,
    JSON.stringify(back),
  )

  // A vertical drag on the feed still scrolls it.
  await touchDrag(cdp, page, [200, 700], [205, 300], { steps: 10 })
  await page.waitForTimeout(500)
  const scrolled = await page.evaluate(() => window.scrollY)
  check(
    `${colorScheme}: a vertical drag scrolls the feed`,
    scrolled > back.scrollY + 100,
    `${back.scrollY} -> ${scrolled}`,
  )

  // A comment sort adds a history entry; a long swipe still goes back to the feed.
  const next = titles.nth(index + 1)
  await next.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  const again = await state(page)
  await next.click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.getByRole('button', { name: 'Sort by Best', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Sort by' })
    .getByRole('link', { name: 'New', exact: true })
    .click()
  await page.waitForURL(/sort=new/)
  await page.waitForTimeout(600)
  await touchDrag(cdp, page, [x0, y], [x0 + WIDTH * 0.65, y], { stepMs: 30 })
  const sortedBack = await page
    .waitForURL('**/home', { timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  check(
    `${colorScheme}: after a comment sort, a long drag goes back to the feed`,
    sortedBack,
    page.url(),
  )
  await page.waitForTimeout(800)
  const afterSort = await state(page)
  check(
    `${colorScheme}: ...at the same spot`,
    Math.abs(afterSort.scrollY - again.scrollY) <= 2 && afterSort.strip === null,
    JSON.stringify(afterSort),
  )

  // A gallery keeps its own sideways swipes: at its first slide a right swipe stays on
  // the post, and a left swipe moves the gallery, not the strip.
  const galleryLink = await page.evaluate(() => {
    const link = document.querySelector<HTMLAnchorElement>('main a[href*="/comments/e2eh/"]')
    link?.click()
    return Boolean(link)
  })
  if (galleryLink) {
    await page.waitForURL(/\/comments\/e2eh\//)
    const track = page.locator(
      '[data-post-stack] [aria-roledescription="carousel"] [role="group"][aria-label="Slides"]',
    )
    await track.waitFor()
    await track.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(500)
    const box = (await track.boundingBox())!
    const gy = box.y + box.height / 2
    const before = await page.locator('[data-post-stack]').evaluate((el) => el.scrollLeft)
    await touchDrag(cdp, page, [box.x + 40, gy], [box.x + 40 + WIDTH * 0.7, gy], { stepMs: 30 })
    await page.waitForTimeout(800)
    const stayed = page.url().includes('/comments/e2eh/')
    const stripAfterRight = await page.locator('[data-post-stack]').evaluate((el) => el.scrollLeft)
    check(
      `${colorScheme}: a right swipe on a gallery's first slide stays on the post`,
      stayed && stripAfterRight === before,
      `${page.url()} strip ${before} -> ${stripAfterRight}`,
    )
    await touchDrag(cdp, page, [box.x + box.width - 40, gy], [box.x + 40, gy], { stepMs: 30 })
    await page.waitForTimeout(800)
    const moved = await track.evaluate((el) => el.scrollLeft)
    const stripAfterLeft = await page.locator('[data-post-stack]').evaluate((el) => el.scrollLeft)
    check(
      `${colorScheme}: a left swipe on a gallery moves the gallery`,
      moved > 0 && stripAfterLeft === before,
      `gallery ${moved}, strip ${stripAfterLeft}`,
    )
  } else {
    check(`${colorScheme}: the gallery post is in the feed`, false, 'no link to e2eh on /home')
  }

  await browser.close()
}

/** Reduced motion: no slide or dim under the post, and a long swipe still goes back. */
async function runReduced() {
  const browser = await chromium.launch()
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: WIDTH, height: 915 },
    baseURL: app,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  const cdp = await context.newCDPSession(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.waitForTimeout(600)
  await touchDrag(cdp, page, [60, 500], [60 + WIDTH * 0.4, 500], { lift: false, stepMs: 30 })
  const mid = await state(page)
  check(
    'reduced motion: the page under the post stays still',
    mid.mainTranslate === 'none' && mid.strip !== null && mid.strip < WIDTH,
    JSON.stringify(mid),
  )
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(800)
  await touchDrag(cdp, page, [60, 500], [60 + WIDTH * 0.7, 500], { stepMs: 30 })
  const back = await page
    .waitForURL('**/home', { timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  check('reduced motion: a long swipe still goes back', back, page.url())
  await browser.close()
}

/** The strip's layout held back until after the post opens, as a slow stylesheet would. */
async function runLateStyles() {
  const browser = await chromium.launch()
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL: app })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main article h2 a').first().waitFor()
  const late = await page.addStyleTag({
    content:
      '[data-post-stack]{position:static!important;display:block!important;overflow:visible!important}',
  })
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.waitForTimeout(500)
  await late.evaluate((el) => (el as Element).remove())
  await page.waitForTimeout(1500)
  const after = await page.evaluate(() => ({
    path: location.pathname,
    strip: document.querySelector<HTMLElement>('[data-post-stack]')?.scrollLeft ?? null,
  }))
  check(
    'late styles: the post comes into view and stays open',
    after.path.includes('/comments/') && after.strip !== null && after.strip > 0,
    JSON.stringify(after),
  )
  await browser.close()
}

/** A script's `scrollIntoView` (as Playwright's click retries do) never goes back. */
async function runScriptScroll() {
  const browser = await chromium.launch()
  const context = await browser.newContext({ ...devices['Pixel 7'], baseURL: app })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.waitForTimeout(500)
  await page
    .locator('[data-post-stack] button[aria-label^="Sort by"]')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'end', inline: 'end' }))
  await page.waitForTimeout(1500)
  const after = await page.evaluate(() => ({
    path: location.pathname,
    strip: document.querySelector<HTMLElement>('[data-post-stack]')?.scrollLeft ?? null,
  }))
  check(
    'script scroll: the post stays open',
    after.path.includes('/comments/') && after.strip !== null && after.strip > 0,
    JSON.stringify(after),
  )
  await browser.close()
}

/**
 * Anything but a touch screen, which covers no pointer at all (a keyboard-only or
 * switch-access desktop): the post shows in place of the page. Chromium can't
 * emulate `pointer: none`, so this checks the `not (pointer: coarse)` branch it uses.
 */
async function runNoPointer() {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, baseURL: app })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  await page.locator('[data-post-stack] #comments article').first().waitFor()
  await page.waitForTimeout(500)
  const shown = await page.evaluate(() => {
    const stack = document.querySelector<HTMLElement>('[data-post-stack]')!
    const title = stack.querySelector('h1, h2')!.getBoundingClientRect()
    const page = [...document.querySelector('main')!.children].find((el) => el !== stack)
    return {
      notTouch: matchMedia('not (pointer: coarse)').matches,
      position: getComputedStyle(stack).position,
      titleOnScreen:
        title.left >= 0 && title.right <= window.innerWidth && title.top < window.innerHeight,
      pageHidden: page ? getComputedStyle(page).display === 'none' : true,
    }
  })
  check(
    'no touch screen: the post shows in place of the page',
    shown.notTouch && shown.position === 'static' && shown.titleOnScreen && shown.pageHidden,
    JSON.stringify(shown),
  )
  await browser.close()
}

mkdirSync(out, { recursive: true })
await run('light')
await run('dark')
await runReduced()
await runLateStyles()
await runScriptScroll()
await runNoPointer()
console.log(results.join('\n'))
if (problems.length) {
  console.log(problems.filter((problem) => problem.startsWith('console')).join('\n'))
  console.log(`${problems.length} failed`)
  process.exit(1)
}
console.log('ok')
