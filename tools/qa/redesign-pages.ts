/*
 * Checks the redesigned screens against the mock Reddit at 360, 375, 768 and 1280px, light and
 * dark, in Chromium, plus 375px light in WebKit. For each page it checks:
 *   1. no sideways scroll
 *   2. no skeleton left after load
 *   3. one h1
 *   4. no console error and no failed request to our own host
 *   5. no heading or button text cut off by its box
 *   6. on a feed that appends pages: rows 9px apart on the first page, at the join and after it
 *   7. on Settings and the custom feed pages: each h2's text starts where the h1's does
 * Then it checks the offline screen from lib/service-worker.ts (the worker isn't registered in
 * development) in light and dark at 375 and 1280px.
 *
 *   npx tsx tools/qa/redesign-pages.ts
 *
 * QA_PAGES=community,settings checks only those pages (by the names below) and skips the offline
 * screen.
 *
 * Starts the mock Reddit and `next dev` (ports from QA_APP_PORT and QA_MOCK_PORT, default 3259
 * and 4159) and stops them at the end. Screenshots go to test-results/qa/. Prints one line per
 * failed check, then `ok` or the number of failures.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = Number(process.env.QA_APP_PORT ?? 3259)
const MOCK_PORT = Number(process.env.QA_MOCK_PORT ?? 4159)
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const OUT = 'test-results/qa'
const PARALLEL = 4
/** The rows on one page of the mock's listings. */
const PAGE_ROWS = 25

const ONLY = process.env.QA_PAGES?.split(',')
const FEED_ROWS = 'main li[data-fullname]'
/** The result posts, which leaves out the communities above them and the side panel. */
const SEARCH_POST_ROWS = 'main li:has([id^="search-post-"])'
/** Pages whose feed appends the next one as the reader scrolls, and where their rows are. */
const FEEDS: Record<string, string> = {
  home: FEED_ROWS,
  community: FEED_ROWS,
  combined: FEED_ROWS,
  'multi-feed': FEED_ROWS,
  profile: FEED_ROWS,
  saved: FEED_ROWS,
  search: SEARCH_POST_ROWS,
  'search-posts': SEARCH_POST_ROWS,
  'search-communities': 'main ul[role="list"] > li:has(h3 a[href^="/r/"])',
}
/** Pages whose section headings line up with the title. */
const ALIGNED = ['multis', 'multi-editor', 'settings']

const WIDTHS = [360, 375, 768, 1280]
const THEMES = ['light', 'dark'] as const
type Theme = (typeof THEMES)[number]

const children: ChildProcess[] = []
let failures = 0
let checked = 0

function fail(label: string, detail: string) {
  failures++
  console.log(`FAIL ${label}: ${detail}`)
}

function start(args: string[], env: NodeJS.ProcessEnv) {
  children.push(spawn('npx', args, { env, stdio: 'ignore', detached: true }))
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
      if ((await fetch(url)).status < 500) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${url} did not answer within ${timeoutMs / 1000}s`)
}

async function open(browser: Browser, width: number, scheme: Theme) {
  const context = await browser.newContext({
    viewport: { width, height: 812 },
    colorScheme: scheme,
  })
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  context.setDefaultTimeout(60_000)
  // tsx wraps named functions in __name(); the page has no such helper.
  await context.addInitScript('window.__name = (fn) => fn')
  return context
}

/**
 * Signs in by hand: WebKit drops the app's `Secure` cookies on http://localhost, so the session
 * is read from the responses and set again without that flag.
 */
async function signIn(context: BrowserContext) {
  const get = (url: string, cookie = '') =>
    context.request.get(url, { maxRedirects: 0, headers: cookie ? { cookie } : {} })
  const cookiesOf = (response: Awaited<ReturnType<typeof get>>) =>
    response
      .headersArray()
      .filter(({ name }) => name.toLowerCase() === 'set-cookie')
      .map(({ value }) => {
        const pair = value.split(';')[0]!
        const at = pair.indexOf('=')
        return { name: pair.slice(0, at), value: pair.slice(at + 1) }
      })
      .filter(({ value }) => value)
  const login = await get(`${APP_URL}/api/auth/login`)
  const authorize = await get(login.headers().location!)
  const state = cookiesOf(login).map(({ name, value }) => `${name}=${value}`)
  const callback = await get(authorize.headers().location!, state.join('; '))
  await context.clearCookies()
  await context.addCookies(cookiesOf(callback).map((cookie) => ({ ...cookie, url: APP_URL })))
}

/** Scrolls until another page is appended, then measures the space between each pair of rows. */
async function rowGaps(page: Page, selector: string) {
  const rows = page.locator(selector)
  // A short first page can append before it's counted, so the mock's page size caps it.
  const first = Math.min(await rows.count(), PAGE_ROWS)
  const until = Date.now() + 30_000
  while ((await rows.count()) <= first) {
    if (Date.now() > until) throw new Error(`no page was appended after ${first} rows`)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(250)
  }
  await page.waitForTimeout(500)
  const gaps = await rows.evaluateAll((items) => {
    // A post or comment row is its card; a search row is the list item itself.
    const boxes = items.map((li) =>
      (li.hasAttribute('data-fullname')
        ? (li.querySelector('article') ?? li.firstElementChild!)
        : li
      ).getBoundingClientRect(),
    )
    return boxes.slice(1).map((box, i) => Math.round((box.top - boxes[i]!.bottom) * 10) / 10)
  })
  return { first, gaps }
}

/** Where the h1's and each shown h2's text starts. */
function headingEdges(page: Page) {
  return page.evaluate(() => {
    const left = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return Math.round(range.getBoundingClientRect().left * 10) / 10
    }
    return {
      h1: left(document.querySelector('main h1')!),
      h2: [...document.querySelectorAll('main h2')]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => ({ text: el.textContent!.trim(), left: left(el) })),
    }
  })
}

async function check(context: BrowserContext, name: string, url: string, label: string) {
  const page = await context.newPage()
  const errors: string[] = []
  // A page that answers 404 on purpose logs its own load as an error.
  page.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' && !text.startsWith('Failed to load resource'))
      errors.push(text.split('\n')[0]!.slice(0, 200))
  })
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message.slice(0, 200)}`))
  page.on('response', (response) => {
    const own = new URL(response.url()).origin === APP_URL
    if (
      own &&
      response.status() >= 400 &&
      !(name === 'not-found' && response.url() === `${APP_URL}${url}`)
    )
      errors.push(`${response.status()} ${response.url()}`)
  })
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? ''
    // A prefetch or a page left behind is cancelled, which isn't a failure.
    if (new URL(request.url()).origin === APP_URL && !/abort|cancel/i.test(reason))
      errors.push(`failed ${request.url()} ${reason}`)
  })
  try {
    await page.goto(`${APP_URL}${url}`)
    await page.waitForTimeout(1500)
    const found = await page.evaluate(() => {
      const shown = (el: Element) => el.checkVisibility({ visibilityProperty: true })
      const root = document.documentElement
      const cut = [...document.querySelectorAll<HTMLElement>('h1, h2, h3, button')]
        .filter((el) => shown(el) && el.clientWidth > 1 && el.textContent?.trim())
        .filter((el) => {
          const style = getComputedStyle(el)
          if (style.overflow === 'visible' || style.textOverflow === 'ellipsis') return false
          // A line clamp hides lines on purpose, so only its width is checked.
          const clamped = style.webkitLineClamp !== 'none'
          return (
            el.scrollWidth > el.clientWidth + 1 ||
            (!clamped && el.scrollHeight > el.clientHeight + 1)
          )
        })
        .map((el) => el.textContent!.trim().slice(0, 30))
      return {
        sideways: root.scrollWidth - root.clientWidth,
        skeletons: [
          ...document.querySelectorAll('[class*="skeleton" i], [aria-busy="true"]'),
        ].filter(shown).length,
        h1: [...document.querySelectorAll('h1')].filter((el) => el.closest('[hidden]') === null)
          .length,
        cut: cut.slice(0, 5),
      }
    })
    await page.screenshot({ path: `${OUT}/${name}-${label.replaceAll(' ', '-')}.png` })
    checked++
    const where = `${name} ${label}`
    const at = new URL(page.url())
    if (`${at.pathname}${at.search}` !== url) fail(where, `ended on ${at.pathname}${at.search}`)
    const heading = (await page.locator('h1').first().textContent()) ?? ''
    if (name !== 'not-found' && /not found|went wrong/i.test(heading))
      fail(where, `shows: ${heading}`)
    if (label === 'chromium 375px light') console.log(`h1 ${name}: ${heading}`)
    if (found.sideways > 0) fail(where, `scrolls sideways by ${found.sideways}px`)
    if (found.skeletons) fail(where, `${found.skeletons} skeletons left`)
    if (found.h1 !== 1) fail(where, `${found.h1} h1 elements`)
    if (found.cut.length) fail(where, `cut off: ${found.cut.join('; ')}`)
    if (ALIGNED.includes(name)) {
      const { h1, h2 } = await headingEdges(page)
      if (label === 'chromium 375px light' || label === 'chromium 1280px light')
        console.log(`edges ${name} ${label}: h1 ${h1}, h2 ${h2.map((h) => h.left).join(' ')}`)
      const off = h2.filter((h) => Math.abs(h.left - h1) > 0.5)
      if (!h2.length) fail(where, 'no h2 to line up')
      if (off.length)
        fail(where, `h1 at ${h1}px, but ${off.map((h) => `${h.text} at ${h.left}px`).join('; ')}`)
    }
    const rows = FEEDS[name]
    if (rows) {
      const { first, gaps } = await rowGaps(page, rows)
      if (label === 'chromium 375px light')
        console.log(`gaps ${name} (first page ${first} rows): ${gaps.join(' ')}`)
      const off = gaps.flatMap((gap, i) =>
        Math.abs(gap - 9) > 0.5 ? [`row ${i + 1} ${gap}px, not 9`] : [],
      )
      if (off.length) fail(where, `${off.length} gaps off: ${off.slice(0, 4).join('; ')}`)
    }
    if (errors.length) fail(where, errors.slice(0, 3).join('; '))
  } catch (error) {
    fail(`${name} ${label}`, String(error).split('\n')[0]!.slice(0, 200))
  }
  await page.close()
}

async function pool(jobs: Array<() => Promise<void>>) {
  const queue = [...jobs]
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job()
    }),
  )
}

async function main() {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopAll()
      process.exit(130)
    })
  }
  mkdirSync(OUT, { recursive: true })
  start(['tsx', 'e2e/mock-reddit/server.ts'], {
    ...process.env,
    MOCK_REDDIT_PORT: String(MOCK_PORT),
  })
  start(['next', 'dev', '-p', String(APP_PORT)], {
    ...process.env,
    ...appEnv,
    BASE_URL: APP_URL,
    REDDIT_REDIRECT_URI: `${APP_URL}/api/auth/callback/reddit`,
    REDDIT_API_BASE: MOCK_URL,
    REDDIT_WWW_BASE: MOCK_URL,
  })
  await waitFor(`${MOCK_URL}/__mock/state`, 30_000)
  await waitFor(APP_URL, 90_000)
  const multis = (await (await fetch(`${MOCK_URL}/api/multi/mine`)).json()) as Array<{
    data: { name: string }
  }>
  const multi = multis[0]!.data.name
  // Enough saved posts and comments for a second page, with a comment first on it.
  const saved = [
    ...Array.from({ length: 19 }, (_, index) => `t3_e2e${index.toString(36)}`),
    ...Array.from({ length: 8 }, (_, index) => `t1_act${index}`),
  ]
  for (const id of saved)
    await fetch(`${MOCK_URL}/api/save`, { method: 'POST', body: new URLSearchParams({ id }) })

  const me = (await (await fetch(`${MOCK_URL}/api/v1/me`)).json()) as { name: string }

  const signedIn: Array<[string, string]> = [
    ['home', '/home'],
    ['community', '/r/pics'],
    ['combined', '/r/pics+aww'],
    ['subscriptions', '/subreddits'],
    ['subscriptions-people', '/subreddits?tab=people'],
    ['multis', '/multis'],
    ['multi-editor', `/multis/${multi}`],
    ['multi-feed', `/m/${multi}`],
    ['profile', `/user/${me.name}`],
    ['saved', '/saved'],
    ['search', '/search?q=paged'],
    ['search-posts', '/search?q=paged&tab=posts'],
    ['search-communities', '/search?q=paged&tab=communities'],
    ['settings', '/settings'],
    ['active', '/active'],
    ['live', '/live/e2elivethread1'],
    ['not-found', '/r/pics/nope/nope'],
    ['forbidden', '/user/privatefern'],
  ]
  const signedOut: Array<[string, string]> = [
    ['landing', '/'],
    ['about', '/about'],
    ['donate', '/donate'],
  ]

  const chrome = await chromium.launch()
  const safari = await webkit.launch()
  try {
    const runs = [
      ...WIDTHS.flatMap((width) =>
        THEMES.map((theme) => ({ browser: chrome, engine: 'chromium', width, theme })),
      ),
      { browser: safari, engine: 'webkit', width: 375, theme: 'light' as Theme },
    ]
    const jobs: Array<() => Promise<void>> = []
    for (const { browser, engine, width, theme } of runs) {
      const label = `${engine} ${width}px ${theme}`
      const member = await open(browser, width, theme)
      await signIn(member)
      const visitor = await open(browser, width, theme)
      for (const [context, pages] of [
        [member, signedIn],
        [visitor, signedOut],
      ] as const)
        for (const [name, url] of pages)
          if (!ONLY || ONLY.includes(name)) jobs.push(() => check(context, name, url, label))
    }
    await pool(jobs)

    const source = readFileSync('lib/service-worker.ts', 'utf8')
    const offline = /const OFFLINE_SCREEN = `([\s\S]*?)`/.exec(source)![1]!
    for (const width of ONLY ? [] : [375, 1280]) {
      for (const theme of THEMES) {
        const context = await open(chrome, width, theme)
        const page = await context.newPage()
        await page.setContent(offline)
        const where = `offline chromium ${width}px ${theme}`
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        if (sideways > 0) fail(where, `scrolls sideways by ${sideways}px`)
        if ((await page.locator('h1').count()) !== 1) fail(where, 'not exactly one h1')
        await page.screenshot({ path: `${OUT}/offline-${width}px-${theme}.png` })
        checked++
        await context.close()
      }
    }
  } finally {
    await chrome.close()
    await safari.close()
  }
  if (!checked) fail('QA_PAGES', 'no page matched')
  console.log(failures ? `${failures} failed (${checked} pages checked)` : `ok (${checked} pages)`)
  if (failures) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
