/*
 * Scrolls the home feed to 200 posts in Chromium and prints its memory, then scrolls
 * back to the top and checks the images there load again.
 *
 *   npx tsx tools/measure-feed-memory.ts
 *
 * Starts the mock Reddit (repeating its samples) and `next dev` on port 3101. Every
 * external image is answered with one local 1200×900 JPEG, so runs repeat without the
 * network. `crossOriginIsolated` is false here, so `measureUserAgentSpecificMemory()`
 * isn't available; the measures are the JS heap (CDP), the renderer's resident memory
 * (`ps`), and the decoded size of the images that still hold a `src`. Dev mode, so
 * compare runs with each other, not with production. Prints the numbers, then `ok` or
 * what went wrong.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { chromium, devices, type CDPSession, type Page } from '@playwright/test'

const APP_PORT = 3101
const MOCK_PORT = 4011
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const TARGET_POSTS = 200

const appEnv = {
  ...process.env,
  BASE_URL: APP_URL,
  REDDIT_REDIRECT_URI: `${APP_URL}/api/auth/callback/reddit`,
  REDDIT_API_BASE: MOCK_URL,
  REDDIT_WWW_BASE: MOCK_URL,
  REDDIT_CLIENT_ID: 'e2e-client',
  REDDIT_CLIENT_SECRET: 'e2e-secret',
  SESSION_SECRET: 'e2e-session-secret-that-is-long-enough-000',
  DD_APPLICATION_ID: '',
  DD_CLIENT_TOKEN: '',
  DD_API_KEY: '',
  USER_AGENT: 'web-app:viewer-for-reddit:e2e (by u/fixture_user)',
}

const children: ChildProcess[] = []

function start(command: string, args: string[], env: NodeJS.ProcessEnv) {
  const child = spawn(command, args, { env, stdio: 'ignore', detached: true })
  children.push(child)
}

function stopAll() {
  for (const child of children) {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM')
    } catch {
      // already gone
    }
  }
}

async function waitFor(url: string, timeoutMs: number) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      const response = await fetch(url)
      if (response.status < 500) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${url} did not answer within ${timeoutMs / 1000}s`)
}

interface Snapshot {
  posts: number
  images: number
  holding: number
  decodedMb: number
}

/** Counts feed images and the decoded size of those that still hold a `src`. */
function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const images = [...document.querySelectorAll<HTMLImageElement>('main img')].filter(
      (image) => !image.closest('dialog'),
    )
    const holding = images.filter((image) => image.getAttribute('src'))
    const bytes = holding
      .filter((image) => image.complete)
      .reduce((sum, image) => sum + image.naturalWidth * image.naturalHeight * 4, 0)
    return {
      posts: document.querySelectorAll('main ol[role="list"] > li').length,
      images: images.length,
      holding: holding.length,
      decodedMb: Math.round(bytes / 1024 / 102.4) / 10,
    }
  })
}

async function heapMb(cdp: CDPSession): Promise<number> {
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const used = metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value ?? 0
  return Math.round(used / 1024 / 102.4) / 10
}

/** Resident memory of every renderer process, in MB. */
async function rendererMb(cdp: CDPSession): Promise<number> {
  const { processInfo } = (await cdp.send('SystemInfo.getProcessInfo')) as {
    processInfo: Array<{ type: string; id: number }>
  }
  const pids = processInfo.filter((info) => info.type === 'renderer').map((info) => info.id)
  if (pids.length === 0) return 0
  const out = execFileSync('ps', ['-o', 'rss=', '-p', pids.join(',')], { encoding: 'utf8' })
  const kb = out
    .split('\n')
    .map(Number)
    .filter(Boolean)
    .reduce((sum, value) => sum + value, 0)
  return Math.round(kb / 102.4) / 10
}

async function postCount(page: Page): Promise<number> {
  return page.locator('main ol[role="list"] > li').count()
}

async function main() {
  start('npx', ['tsx', 'e2e/mock-reddit/server.ts'], {
    ...process.env,
    MOCK_REDDIT_PORT: String(MOCK_PORT),
    MOCK_FEED_REPEAT: '8',
  })
  start('npx', ['next', 'dev', '-p', String(APP_PORT)], appEnv)
  await waitFor(`${MOCK_URL}/__mock/state`, 30_000)
  await waitFor(APP_URL, 120_000)

  const browser = await chromium.launch()
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: false })
  const page = await context.newPage()

  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 900
    const draw = canvas.getContext('2d')!
    const gradient = draw.createLinearGradient(0, 0, 1200, 900)
    gradient.addColorStop(0, '#3a6ea5')
    gradient.addColorStop(1, '#c0504d')
    draw.fillStyle = gradient
    draw.fillRect(0, 0, 1200, 900)
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]!
  })
  const body = Buffer.from(jpeg, 'base64')
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) =>
    route.request().resourceType() === 'image'
      ? route.fulfill({
          body,
          contentType: 'image/jpeg',
          headers: { 'cache-control': 'max-age=3600' },
        })
      : route.abort(),
  )

  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')

  await page.goto(APP_URL)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main ol[role="list"] > li').first().waitFor()

  const start0 = {
    ...(await snapshot(page)),
    heapMb: await heapMb(cdp),
    rendererMb: await rendererMb(cdp),
  }

  // Scroll down a screen at a time, like a reader, until 200 posts are on the page.
  const deadline = Date.now() + 300_000
  while ((await postCount(page)) < TARGET_POSTS) {
    if (Date.now() > deadline) throw new Error(`stuck at ${await postCount(page)} posts`)
    await page.mouse.wheel(0, 800)
    await page.waitForTimeout(120)
  }
  // Settle at the bottom so the last images load.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(3000)
  const bottom = {
    ...(await snapshot(page)),
    heapMb: await heapMb(cdp),
    rendererMb: await rendererMb(cdp),
  }

  // Back to the top: the first images must hold their `src` and finish loading again.
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(3000)
  const top = {
    ...(await snapshot(page)),
    heapMb: await heapMb(cdp),
    rendererMb: await rendererMb(cdp),
  }
  const firstImagesBack = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>('main img')]
      .filter((image) => !image.closest('dialog, details:not([open])'))
      .filter((image) => image.getBoundingClientRect().top < window.innerHeight)
      .every((image) => image.getAttribute('src') && image.complete && image.naturalWidth > 0),
  )
  const height = await page.evaluate(() => document.documentElement.scrollHeight)

  await browser.close()

  console.table({ start: start0, '200 posts, at bottom': bottom, 'back at top': top })
  console.log(`page height: ${height}px`)
  if (bottom.posts === 0 || top.holding === 0) {
    throw new Error('no posts or images found; check the selectors')
  }
  if (!firstImagesBack) throw new Error('images in the first screen did not load again')
  console.log('ok')
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
