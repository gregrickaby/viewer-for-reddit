/**
 * Scroll checks for long feeds, against a dev server talking to the mock Reddit.
 *
 * WebKit modes run on macOS only: WebKit on Linux drops the app's `Secure` cookies on
 * http://localhost, so the browser sign-in fails (see `signInWithoutSecure` in fixtures.ts).
 *
 * Start both first:
 *   MOCK_FEED_COPIES=6 npx tsx e2e/mock-reddit/server.ts
 *   BASE_URL=http://localhost:3100 REDDIT_API_BASE=http://localhost:4010 \
 *     REDDIT_WWW_BASE=http://localhost:4010 ... npx next dev -p 3100
 *   (the rest of the env is `appEnv` in playwright.config.ts)
 *
 * Usage:
 *   npx tsx e2e/feed-scroll.ts jump   # Chromium: scrolling up from post 150 never jumps
 *   npx tsx e2e/feed-scroll.ts jump --cold   # the same, after skipping past most posts
 *   npx tsx e2e/feed-scroll.ts perf   # Chromium: render cost of a 200-post scroll, A/B
 *   npx tsx e2e/feed-scroll.ts lazy   # WebKit: how far ahead lazy images load, A/B
 *   npx tsx e2e/feed-scroll.ts frames # Chromium at 4x: frame times for a 200-post flick
 *   npx tsx e2e/safari-device.ts      # the same flick in Safari on an iPhone over the cable
 *   Add --webkit or --chromium to pick the other engine for `jump`, `lazy`, or `frames`;
 *   --dark and --cold (pages append mid-flick) for `frames`.
 *
 * `jump` prints `ok` or the first sample where the page moved on its own. It first
 * checks the stylesheet's split: posts are `content-visibility: auto` in Chromium
 * and `visible` in WebKit.
 * `perf` prints layout, style, script, and total task time, frame times, and frames
 * over 50ms, with the feed as shipped and with `content-visibility` forced off, at
 * 4x CPU throttling. `lazy` forces `content-visibility` on and off, since the
 * stylesheet leaves WebKit out, and prints where image requests start. `frames` prints
 * p50, p95, and p99 frame intervals and dropped frames for each run of the scripted flick
 * in `e2e/flick.ts`, then the scripts that ran in long animation frames.
 */
import { readFileSync } from 'node:fs'
import { chromium, webkit, type Browser, type Page } from '@playwright/test'

import { FLICK, POSTS, flick, frameStats, topScripts, type FlickRecord } from './flick'

const APP_URL = process.env.APP_URL ?? 'http://localhost:3100'
const TARGET = FLICK.target
/** Anything not on localhost or the app's own host, such as a LAN address. */
const OFFSITE = new RegExp(
  `^https?://(?!(localhost|${new URL(APP_URL).hostname.replaceAll('.', '\\.')})[:/])`,
)

/** A 1x1 PNG served for every media request in `lazy` mode. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/** A 1200x630 PNG served for every image in `frames` mode, so decoding costs something. */
const PHOTO = readFileSync(new URL('../public/social-share.png', import.meta.url))

async function signIn(page: Page, onMedia?: (url: string) => void, body: Buffer = PIXEL) {
  // Media hosts never reach the network, as in e2e, so runs are hermetic.
  await page.route(OFFSITE, (route) => {
    if (!onMedia || route.request().resourceType() !== 'image') return route.abort()
    onMedia(route.request().url())
    return route.fulfill({ body, contentType: 'image/png' })
  })
  // tsx names functions with a `__name` helper the browser doesn't have.
  await page.addInitScript('globalThis.__name = (fn) => fn')
  await page.goto(`${APP_URL}/`)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home')
  await page.locator(POSTS).first().waitFor()
}

/**
 * Scrolls down until the feed holds `TARGET` posts: a screen at a time, so every post
 * renders once, or with `cold` straight to the bottom, so most never render.
 */
async function loadFeed(page: Page, cold = false): Promise<number> {
  let stalled = 0
  let count = 0
  while (stalled < 40) {
    await page.evaluate((jump) => {
      if (jump) window.scrollTo(0, document.documentElement.scrollHeight)
      else window.scrollBy(0, window.innerHeight)
    }, cold)
    await page.waitForTimeout(100)
    const next = await page.locator(POSTS).count()
    const atBottom = await page.evaluate(
      () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2,
    )
    stalled = next === count && atBottom ? stalled + 1 : 0
    count = next
    if (count >= TARGET && atBottom) break
  }
  return count
}

async function jump(browser: Browser, cold: boolean): Promise<boolean> {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await signIn(page)
  const count = await loadFeed(page, cold)
  const visibility = await page
    .locator(POSTS)
    .first()
    .evaluate((post) => getComputedStyle(post).contentVisibility)
  const expected = browser.browserType() === webkit ? 'visible' : 'auto'
  if (visibility !== expected) {
    console.log(`posts have content-visibility: ${visibility}, expected ${expected}`)
    return false
  }
  if (count < 150) {
    console.log(`only ${count} posts loaded; start the mock with MOCK_FEED_COPIES=6`)
    return false
  }
  await page
    .locator(POSTS)
    .nth(149)
    .evaluate((post) => post.scrollIntoView())
  await page.waitForTimeout(500)

  // Each step scrolls up 300px. The post at the top must move down exactly that far;
  // anything else is the page shifting under the reader.
  const samples = await page.evaluate(async (selector) => {
    const posts = [...document.querySelectorAll<HTMLElement>(selector)]
    const top = () => {
      const index = posts.findIndex((post) => post.getBoundingClientRect().bottom > 0)
      return { index, offset: posts[index]!.getBoundingClientRect().top }
    }
    const out: Array<{ y: number; index: number; shift: number }> = []
    while (window.scrollY > 0) {
      const before = top()
      const y = window.scrollY
      window.scrollBy(0, -300)
      const moved = y - window.scrollY
      await new Promise((resolve) => setTimeout(resolve, 100))
      const after = posts[before.index]!.getBoundingClientRect().top
      out.push({ y: window.scrollY, index: top().index, shift: after - before.offset - moved })
    }
    return out
  }, POSTS)

  let previous = { y: Infinity, index: Infinity }
  for (const [step, sample] of samples.entries()) {
    const bad = sample.index > previous.index || sample.y > previous.y || Math.abs(sample.shift) > 1
    if (bad) {
      console.log(`jump at step ${step}: ${JSON.stringify({ previous, sample })}`)
      return false
    }
    previous = sample
  }
  console.log(
    `ok: ${samples.length} steps up from post 150 of ${count}, no shift over 1px`,
    `(content-visibility: ${visibility}${cold ? ', cold' : ''})`,
  )
  return true
}

const METRICS = ['LayoutDuration', 'RecalcStyleDuration', 'TaskDuration', 'ScriptDuration']

async function scrollCost(browser: Browser, forceVisible: boolean) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await signIn(page)
  const count = await loadFeed(page)
  const visibility = await page
    .locator(POSTS)
    .first()
    .evaluate((post) => getComputedStyle(post).contentVisibility)
  if (visibility !== 'auto') {
    await page.close()
    throw new Error(`Chromium posts have content-visibility: ${visibility}, not auto`)
  }
  if (forceVisible) {
    await page.addStyleTag({
      content: `${POSTS} { content-visibility: visible !important; }`,
    })
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(500)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const read = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map((metric) => [metric.name, metric.value]))
  }

  const before = await read()
  // 120px a frame, top to bottom: about what a fast flick does on a phone.
  const frames = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const times: number[] = []
        let last = performance.now()
        const step = (now: number) => {
          times.push(now - last)
          last = now
          window.scrollBy(0, 120)
          const end = window.scrollY + window.innerHeight >= document.body.scrollHeight - 2
          if (end) resolve(times)
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
  )
  const after = await read()
  await page.close()

  const ms = (name: string) => Math.round((after[name]! - before[name]!) * 1000)
  const sorted = frames.slice(1).sort((a, b) => a - b)
  const result: Record<string, number> = { posts: count, frames: frames.length }
  for (const name of METRICS) result[name] = ms(name)
  result.p95Frame = Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0)
  result.over50ms = sorted.filter((time) => time > 50).length
  return result
}

async function perf(browser: Browser): Promise<boolean> {
  const runs = 3
  for (const [label, forceVisible] of [
    ['before (content-visibility: visible)', true],
    ['after (content-visibility: auto)', false],
  ] as const) {
    for (let run = 1; run <= runs; run++) {
      console.log(label, run, JSON.stringify(await scrollCost(browser, forceVisible)))
    }
  }
  console.log('ok')
  return true
}

/**
 * One scripted flick through the feed in Playwright, on an iPhone-sized page with every
 * image served as a real PNG. `warm` loads all 200 posts first, so each run scrolls the
 * same page; otherwise pages append during the flick.
 */
async function flickOnce(
  browser: Browser,
  { dark, warm, throttle }: { dark: boolean; warm: boolean; throttle: number },
): Promise<FlickRecord> {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: browser.browserType() !== webkit ? true : undefined,
    hasTouch: true,
    colorScheme: dark ? 'dark' : 'light',
  })
  const page = await context.newPage()
  await signIn(page, () => {}, PHOTO)
  if (warm) await loadFeed(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(1000)
  if (throttle > 1 && browser.browserType() === chromium) {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  }
  const record = await page.evaluate(flick, FLICK)
  await context.close()
  return record
}

async function frames(browser: Browser, args: string[]): Promise<boolean> {
  const dark = args.includes('--dark')
  const warm = !args.includes('--cold')
  const throttle = browser.browserType() === chromium ? 4 : 1
  const runs = Number(args.find((arg) => arg.startsWith('--runs='))?.slice(7) ?? 3)
  const label = [
    browser.browserType().name(),
    throttle > 1 ? `${throttle}x CPU` : null,
    dark ? 'dark' : 'light',
    warm ? 'warm' : 'cold',
  ]
    .filter(Boolean)
    .join(', ')
  const records: FlickRecord[] = []
  for (let run = 1; run <= runs; run++) {
    const record = await flickOnce(browser, { dark, warm, throttle })
    records.push(record)
    console.log(label, run, JSON.stringify(frameStats(record)))
    if (record.timedOut || record.posts < TARGET) {
      console.log(
        `only ${record.posts} posts in ${FLICK.timeout / 1000}s; start the mock with MOCK_FEED_COPIES=6`,
      )
      return false
    }
  }
  const scripts = topScripts(records)
  if (scripts.length)
    console.log(`script time in long frames, ${runs} runs:\n  ${scripts.join('\n  ')}`)
  console.log('ok')
  return true
}

/** The median distance below the viewport at which lazy images start loading. */
async function lazyDistance(browser: Browser, visibility: 'auto' | 'visible') {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  let requested: string[] = []
  await signIn(page, (url) => requested.push(url))
  await page.addStyleTag({
    content: `${POSTS} { content-visibility: ${visibility} !important; contain-intrinsic-block-size: auto 40rem; }`,
  })
  await page.waitForTimeout(1500)
  requested = []
  const distances: number[] = []
  for (let step = 0; step < 60; step++) {
    const seen = requested.length
    await page.evaluate(() => window.scrollBy(0, 40))
    await page.waitForTimeout(80)
    for (const url of requested.slice(seen)) {
      const distance = await page.evaluate((src) => {
        const image = [...document.images].find((img) => img.currentSrc === src || img.src === src)
        return image ? image.getBoundingClientRect().top - window.innerHeight : null
      }, url)
      if (distance !== null) distances.push(Math.round(distance))
    }
  }
  await page.close()
  distances.sort((a, b) => a - b)
  return distances[Math.floor(distances.length / 2)] ?? null
}

async function lazy(browser: Browser): Promise<boolean> {
  for (const visibility of ['visible', 'auto'] as const) {
    const distance = await lazyDistance(browser, visibility)
    console.log(
      `${browser.browserType().name()}, content-visibility: ${visibility}:`,
      `lazy images start loading a median ${distance ?? '?'}px below the viewport`,
    )
  }
  console.log('ok')
  return true
}

const mode = process.argv[2]
const modes = ['jump', 'perf', 'lazy', 'frames']
if (!mode || !modes.includes(mode)) {
  console.log(
    'usage: npx tsx e2e/feed-scroll.ts jump|perf|lazy|frames [--cold] [--dark] [--runs=3] [--webkit|--chromium]',
  )
  process.exit(1)
}
const useWebKit =
  mode !== 'perf' &&
  (process.argv.includes('--webkit') || (mode === 'lazy' && !process.argv.includes('--chromium')))
const browser = await (useWebKit ? webkit : chromium).launch()
try {
  const cold = process.argv.includes('--cold')
  const passed =
    mode === 'jump'
      ? await jump(browser, cold)
      : mode === 'perf'
        ? await perf(browser)
        : mode === 'frames'
          ? await frames(browser, process.argv.slice(3))
          : await lazy(browser)
  process.exitCode = passed ? 0 : 1
} finally {
  await browser.close()
}
