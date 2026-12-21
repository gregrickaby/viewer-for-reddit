/*
 * QA for post media: screenshots an image post, a video post, and a gallery post in
 * light and dark, and saves each post's element boxes and key styles, so a run before
 * a CSS change can be compared with a run after it.
 * Needs the app running against the mock Reddit (e2e/mock-reddit). Media hosts are
 * answered with public/social-share.png, so images keep their real layout offline.
 *
 * Usage: npx tsx tools/qa/media-posts.ts <app url> <out dir> <label> [width, default 375]
 *        npx tsx tools/qa/media-posts.ts --compare <out dir> <label a> <label b> [width, default 375]
 * A capture prints each problem found, then `ok` or the number of failures. --compare prints
 * one line per post and color scheme, then `ok` or the number that differ.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Browser } from '@playwright/test'

/** Mock ids follow the sorted samples, so `media` confirms each id still holds that kind of post. */
const POSTS = [
  {
    name: 'image',
    url: '/r/mildlyinteresting/comments/e2e0/post_0',
    media: '[style*="aspect-ratio"] > img',
  },
  { name: 'video', url: '/r/interestingasfuck/comments/e2e6/post_6', media: 'video[controls]' },
  {
    name: 'gallery',
    url: '/r/Damnthatsinteresting/comments/e2eh/post_17',
    media: '[aria-roledescription="carousel"]',
  },
]
const STYLES = [
  'display',
  'position',
  'block-size',
  'inline-size',
  'aspect-ratio',
  'object-fit',
  'overflow',
  'background-color',
  'border-radius',
]
const PLACEHOLDER = readFileSync(path.join(process.cwd(), 'public/social-share.png'))

async function capture(browser: Browser, app: string, out: string, label: string, width: number) {
  const problems: string[] = []
  const snapshot: Record<string, unknown> = {}
  const origin = new URL(app).origin
  for (const colorScheme of ['light', 'dark'] as const) {
    const context = await browser.newContext({
      baseURL: app,
      colorScheme,
      viewport: { width, height: 812 },
    })
    const page = await context.newPage()
    await page.route(
      (url) => url.origin !== origin,
      (route) =>
        route.request().resourceType() === 'image'
          ? route.fulfill({ body: PLACEHOLDER, contentType: 'image/png' })
          : route.abort(),
    )
    // Aborted media requests log "Failed to load resource"; failed app requests are caught below.
    page.on('console', (message) => {
      const text = message.text()
      if (message.type() === 'error' && !text.startsWith('Failed to load resource'))
        problems.push(`console: ${text.slice(0, 160)}`)
    })
    page.on('response', (response) => {
      if (new URL(response.url()).origin === origin && response.status() >= 400)
        problems.push(`${response.status()} ${response.url()}`)
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home')
    for (const post of POSTS) {
      await page.goto(post.url)
      const article = page.locator('main article').first()
      await article.waitFor()
      // Islands such as the video player add their media after hydration.
      await article
        .locator(post.media)
        .first()
        .waitFor({ state: 'attached', timeout: 10_000 })
        .catch(() =>
          problems.push(`${post.name}: ${post.url} has no ${post.media}; the mock samples moved`),
        )
      await page.waitForLoadState('networkidle')
      await article.screenshot({
        path: path.join(out, `${label}-${post.name}-${colorScheme}-${width}.png`),
        animations: 'disabled',
      })
      snapshot[`${post.name}-${colorScheme}`] = await article.evaluate((root, styles) => {
        const top = root.getBoundingClientRect().top
        return [root, ...root.querySelectorAll('*')].map((element) => {
          const box = element.getBoundingClientRect()
          const computed = getComputedStyle(element)
          return {
            tag: element.tagName,
            box: [box.left, box.top - top, box.width, box.height].map(Math.round),
            styles: styles.map((name) => computed.getPropertyValue(name)),
          }
        })
      }, STYLES)
    }
    await context.close()
  }
  writeFileSync(path.join(out, `${label}-${width}.json`), JSON.stringify(snapshot, null, 1))
  for (const line of problems) console.log(line)
  return problems.length
}

function compare(out: string, a: string, b: string, width: string) {
  const before = JSON.parse(readFileSync(path.join(out, `${a}-${width}.json`), 'utf8'))
  const after = JSON.parse(readFileSync(path.join(out, `${b}-${width}.json`), 'utf8'))
  let failed = 0
  for (const key of Object.keys(before)) {
    const same = JSON.stringify(before[key]) === JSON.stringify(after[key])
    console.log(`${same ? 'same' : 'DIFFERENT'} ${key}: ${before[key].length} elements`)
    if (!same) failed++
  }
  return failed
}

async function main() {
  const args = process.argv.slice(2)
  let failed: number
  if (args[0] === '--compare') {
    const [, out = 'test-results/qa', a = 'before', b = 'after', width = '375'] = args
    failed = compare(out, a, b, width)
  } else {
    const [app = 'http://localhost:3156', out = 'test-results/qa', label = 'run', width = '375'] =
      args
    mkdirSync(out, { recursive: true })
    const browser = await chromium.launch()
    failed = await capture(browser, app, out, label, Number(width))
    await browser.close()
    if (!failed)
      console.log(`saved ${POSTS.length * 2} screenshots and ${label}-${width}.json to ${out}`)
  }
  console.log(failed ? `${failed} failed` : 'ok')
  process.exitCode = failed ? 1 : 0
}

void main()
