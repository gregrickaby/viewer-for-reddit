/*
 * Checks hover cards against the mock Reddit. In Chromium (interest invokers), hovering
 * a post's subreddit or author opens the card, moving away closes it, a second hover on
 * the same name makes no new request, and the card fits the viewport at 375, 768, and
 * 1280px in light and dark. In WebKit (no interest invokers) there is no popover and the
 * links navigate as before.
 *
 *   npx tsx tools/check-hover-card.ts [screenshot dir]
 *
 * Starts the mock Reddit on port 4013 and `next dev` on port 3103. Saves screenshots to
 * `test-results/hover-card` by default. Prints `ok` or what went wrong.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium, webkit, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = 3103
const MOCK_PORT = 4013
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const OUT = process.argv[2] ?? 'test-results/hover-card'
const WIDTHS = [375, 768, 1280]
const CARD = '#hover-card'
const SUBREDDIT_LINK = 'main article a[interestfor="hover-card"][href^="/r/"]'
const USER_LINK = 'main article a[interestfor="hover-card"][href^="/user/"]'

const children: ChildProcess[] = []
const problems: string[] = []

/** Starts a server. The promise rejects with its stderr if it exits early. */
function start(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<never> {
  const child = spawn(command, args, { env, stdio: ['ignore', 'ignore', 'pipe'], detached: true })
  children.push(child)
  let stderr = ''
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-2000)
  })
  return new Promise((_, reject) => {
    child.on('exit', (code) =>
      reject(new Error(`${command} ${args.join(' ')} exited (${code}):\n${stderr}`)),
    )
  })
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

function check(condition: boolean, message: string) {
  if (!condition) problems.push(message)
}

async function signIn(page: Page) {
  await page.goto(APP_URL)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home', { timeout: 120_000 })
  await page.locator('main article').first().waitFor()
}

/** Hovers the first link matching `selector` and waits for its card to finish loading. */
async function openCard(page: Page, selector: string) {
  const link = page.locator(selector).first()
  await link.scrollIntoViewIfNeeded()
  await link.hover()
  await page.waitForSelector(`${CARD}:popover-open`, { timeout: 5000 })
  await page.waitForFunction((card) => !document.querySelector(`${card} [aria-busy="true"]`), CARD)
  await page.waitForTimeout(300)
}

async function moveAway(page: Page) {
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width - 5, height - 5)
  await page.waitForTimeout(1200)
}

/** The card's box must stay inside the viewport. */
async function checkFits(page: Page, label: string) {
  const box = await page.evaluate((card) => {
    const rect = document.querySelector(card)!.getBoundingClientRect()
    return { left: rect.left, right: rect.right, width: innerWidth }
  }, CARD)
  check(box.left >= 0 && box.right <= box.width, `${label}: card overflows ${JSON.stringify(box)}`)
}

async function checkChromium() {
  const browser = await chromium.launch()
  try {
    for (const scheme of ['light', 'dark'] as const) {
      for (const width of WIDTHS) {
        const label = `${scheme} ${width}px`
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          colorScheme: scheme,
        })
        await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
        const actions: string[] = []
        page.on('request', (request) => {
          if (request.method() === 'POST' && request.headers()['next-action']) {
            actions.push(request.url())
          }
        })
        page.on('console', (message) => {
          // Media hosts are blocked to keep runs hermetic, so their failed loads are expected.
          if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
            problems.push(`${label} console: ${message.text()}`)
          }
        })

        await signIn(page)
        check(
          await page.evaluate(() => 'interestForElement' in HTMLAnchorElement.prototype),
          `${label}: Chromium lacks interestfor`,
        )
        await page.waitForSelector(CARD, { state: 'attached', timeout: 10_000 })

        await openCard(page, SUBREDDIT_LINK)
        check(/members/.test(await page.locator(CARD).innerText()), `${label}: subreddit card text`)
        await checkFits(page, `${label} subreddit`)
        await page.screenshot({ path: `${OUT}/subreddit-${scheme}-${width}.png` })

        await moveAway(page)
        check(
          (await page.locator(`${CARD}:popover-open`).count()) === 0,
          `${label}: card stayed open`,
        )

        await openCard(page, USER_LINK)
        check(/karma/.test(await page.locator(CARD).innerText()), `${label}: user card text`)
        await checkFits(page, `${label} user`)
        await page.screenshot({ path: `${OUT}/user-${scheme}-${width}.png` })

        const loaded = actions.length
        check(loaded === 2, `${label}: two cards made ${loaded} requests`)
        await moveAway(page)
        await openCard(page, SUBREDDIT_LINK)
        check(actions.length === loaded, `${label}: a second hover made a request`)
        await page.close()
      }
    }

    // The post page breadcrumb, opened directly so it names the subreddit.
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    await signIn(page)
    const href = await page.locator('main article h2 a').first().getAttribute('href')
    await page.goto(`${APP_URL}${href}`)
    await page.waitForSelector(CARD, { state: 'attached', timeout: 10_000 })
    await openCard(page, 'nav[aria-label="Breadcrumb"] a[interestfor="hover-card"]')
    await page.screenshot({ path: `${OUT}/breadcrumb-light-1280.png` })
  } finally {
    await browser.close()
  }
}

async function checkWebKit() {
  const browser = await webkit.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    await signIn(page)
    check(
      !(await page.evaluate(() => 'interestForElement' in HTMLAnchorElement.prototype)),
      'WebKit claims interestfor',
    )
    check((await page.locator(CARD).count()) === 0, 'WebKit rendered the popover')
    const link = page.locator(SUBREDDIT_LINK).first()
    const target = await link.getAttribute('href')
    await link.click()
    await page.waitForURL(`**${target}`)
  } finally {
    await browser.close()
  }
}

async function main() {
  // A Ctrl-C would otherwise leave the servers up, and the next run would test stale code.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopAll()
      process.exit(130)
    })
  }
  mkdirSync(OUT, { recursive: true })
  const exited = Promise.race([
    start('npx', ['tsx', 'e2e/mock-reddit/server.ts'], {
      ...process.env,
      MOCK_REDDIT_PORT: String(MOCK_PORT),
    }),
    start('npx', ['next', 'dev', '-p', String(APP_PORT)], {
      ...process.env,
      ...appEnv,
      BASE_URL: APP_URL,
      REDDIT_REDIRECT_URI: `${APP_URL}/api/auth/callback/reddit`,
      REDDIT_API_BASE: MOCK_URL,
      REDDIT_WWW_BASE: MOCK_URL,
    }),
  ])
  await Promise.race([
    exited,
    waitFor(`${MOCK_URL}/__mock/state`, 30_000).then(() => waitFor(APP_URL, 120_000)),
  ])

  await checkChromium()
  await checkWebKit()
  if (problems.length) throw new Error(problems.join('\n'))
  console.log('ok')
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
