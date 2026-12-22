/**
 * Reload check for the feed spot, against a dev server talking to the mock Reddit.
 * Start both as in e2e/feed-scroll.ts, with MOCK_FEED_COPIES=4 so the home feed runs
 * six pages deep.
 *
 * Usage: APP_URL=http://localhost:3110 npx tsx e2e/feed-resume-check.ts [out-dir]
 *
 * For Chromium (1280px) and WebKit (iPhone, 375px), light and dark: scrolls four
 * pages past the first, reloads, and checks the page lands on the `?after=` URL with
 * the same post just below the header. Prints `ok` or what went wrong, and saves a
 * screenshot of each landing in `out-dir`.
 */
import { chromium, devices, webkit, type Browser, type Page } from '@playwright/test'

const APP_URL = process.env.APP_URL ?? 'http://localhost:3100'
const OUT = process.argv[2] ?? '.'
const POSTS = 'main li[data-fullname]'

async function signIn(page: Page) {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  await page.addInitScript('globalThis.__name = (fn) => fn')
  await page.goto(`${APP_URL}/`)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home')
  await page.locator(POSTS).first().waitFor()
}

function topPost(page: Page) {
  return page.evaluate(() => {
    const header = Math.max(0, document.querySelector('header')!.getBoundingClientRect().bottom)
    // The feed saves the next post when one shows 8px or less under the header (SLIVER).
    const sliver = 8
    const post = [...document.querySelectorAll<HTMLElement>('main li[data-fullname]')].find(
      (li) => li.getBoundingClientRect().bottom > header + sliver,
    )
    return post?.dataset.fullname ?? null
  })
}

async function run(browser: Browser, label: string, options: Parameters<Browser['newContext']>[0]) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  await signIn(page)
  for (let tries = 0; (await page.locator(POSTS).count()) < 125; tries++) {
    if (tries > 100) throw new Error(`${label}: only ${await page.locator(POSTS).count()} posts`)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(300)
  }
  await page
    .locator(POSTS)
    .nth(110)
    .evaluate((post) => post.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(1500)
  const post = await topPost(page)
  const spot = await page.evaluate(() => sessionStorage.getItem('feed-spot'))
  if (!post || !spot?.includes(post)) throw new Error(`${label}: saved ${spot}, top ${post}`)

  await page.reload()
  await page.waitForURL(/\/home\?after=t3_[a-z0-9]+&count=\d+$/, { timeout: 15_000 })
  await page.waitForTimeout(1500)
  const first = await page.locator(POSTS).first().getAttribute('data-fullname')
  const gap = await page.evaluate((fullname) => {
    const header = Math.max(0, document.querySelector('header')!.getBoundingClientRect().bottom)
    const el = document.querySelector(`li[data-fullname="${fullname}"]`)
    return el ? Math.round(el.getBoundingClientRect().top - header) : null
  }, post)
  await page.screenshot({ path: `${OUT}/feed-resume-${label}.png` })
  await context.close()
  if (first !== post || gap === null || Math.abs(gap) > 8)
    throw new Error(`${label}: first post ${first}, wanted ${post}, gap ${gap}px`)
  console.log(`${label}: ${post} at ${page.url().replace(APP_URL, '')}, ${gap}px below header`)
}

const engines = { chromium: await chromium.launch(), webkit: await webkit.launch() }
try {
  for (const colorScheme of ['light', 'dark'] as const) {
    await run(engines.chromium, `chromium-1280-${colorScheme}`, {
      viewport: { width: 1280, height: 900 },
      colorScheme,
    })
    await run(engines.webkit, `webkit-375-${colorScheme}`, {
      ...devices['iPhone 13'],
      viewport: { width: 375, height: 812 },
      colorScheme,
    })
  }
  console.log('ok')
} finally {
  await Promise.all(Object.values(engines).map((browser) => browser.close()))
}
