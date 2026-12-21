/*
 * Checks in Chromium that the sidebar and bottom bar hydrate without warnings while the page
 * changes under them: a direct load, a client navigation made while the sidebar's lists are
 * still streaming, and back and forward. React compares attributes only in development, so this
 * runs `next dev`.
 *
 *   npx tsx tools/qa/sidebar-current.ts
 *
 * Starts the mock Reddit on port 4059 and `next dev` on port 3159. Prints each hydration
 * warning by scenario, then `ok` or the number of warnings.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { chromium, webkit, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = 3159
const MOCK_PORT = 4059
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const FEED = '/r/pics'
const OTHER_FEED = '/r/Pics'
const POST = '/r/pics/comments/e2elive/game_thread'
const LIST_DELAY_MS = Number(process.env.LIST_DELAY_MS ?? 3000)

const children: ChildProcess[] = []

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

async function slowLists(ms: number) {
  await fetch(`${MOCK_URL}/__mock/control`, {
    body: new URLSearchParams({ readDelayMs: String(ms) }),
    method: 'POST',
  })
}

/** Waits until the router can navigate, which is before the slow lists have streamed in. */
async function routerReady(page: Page) {
  await page.waitForFunction(() =>
    Boolean((window as never as { next?: { router?: unknown } }).next?.router),
  )
}

/** Navigates with the router. A push made while the router is still starting is dropped, so it repeats until the address changes. */
async function push(page: Page, href: string) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.evaluate(
      (to) =>
        (window as never as { next: { router: { push(href: string): void } } }).next.router.push(
          to,
        ),
      href,
    )
    await page.waitForTimeout(300)
    if (new URL(page.url()).pathname === href) return
  }
  throw new Error(`The router never went to ${href}`)
}

interface Scenario {
  /** The sidebar row that is current once the lists have streamed in. */
  expected: string
  name: string
  run: (page: Page) => Promise<void>
}

const scenarios: Scenario[] = [
  {
    expected: '/r/pics',
    name: 'direct load of a community',
    run: (page) => page.goto(`${APP_URL}${FEED}`).then(() => undefined),
  },
  {
    expected: '/r/pics',
    name: 'direct load of a post',
    run: (page) => page.goto(`${APP_URL}${POST}`).then(() => undefined),
  },
  ...[0, 400, 1000, 1800, 2600].flatMap((offset) =>
    [
      { from: '/home', label: 'community', to: FEED },
      { from: FEED, label: 'community in another case', to: OTHER_FEED },
      { from: '/home', label: 'post', to: POST },
      { from: FEED, label: 'post from its community', to: POST },
    ].map(({ from, label, to }) => ({
      expected: '/r/pics',
      name: `${label}, navigated to ${offset}ms into the lists streaming`,
      run: async (page: Page) => {
        await slowLists(LIST_DELAY_MS)
        await page.goto(`${APP_URL}${from}`, { waitUntil: 'commit' })
        await routerReady(page)
        await page.waitForTimeout(offset)
        await push(page, to)
      },
    })),
  ),
  {
    expected: '/home',
    name: 'the home redirect from the landing page',
    run: (page) => page.goto(`${APP_URL}/`).then(() => undefined),
  },
  {
    expected: '/r/pics',
    name: 'reload on a post opened over its community',
    run: async (page) => {
      await page.goto(`${APP_URL}${FEED}`)
      await page.waitForLoadState('networkidle')
      await push(page, POST)
      await page.waitForURL(`**${POST}`)
      await slowLists(LIST_DELAY_MS)
      await page.reload({ waitUntil: 'commit' })
    },
  },
  {
    expected: '/home',
    name: 'back and forward',
    run: async (page) => {
      await page.goto(`${APP_URL}${FEED}`)
      await page.waitForLoadState('networkidle')
      await push(page, '/home')
      await page.waitForURL('**/home')
      await slowLists(LIST_DELAY_MS)
      await page.goBack({ waitUntil: 'commit' })
      await page.waitForTimeout(300)
      await page.goForward({ waitUntil: 'commit' })
    },
  },
]

async function main() {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopAll()
      process.exit(130)
    })
  }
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

  const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch()
  const warnings: string[] = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    const signIn = await context.newPage()
    await signIn.goto(APP_URL)
    await signIn.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await signIn.waitForURL('**/home', { timeout: 120_000 })
    // Warm the routes so compiling doesn't hide the timing.
    for (const path of [FEED, POST, '/home']) await signIn.goto(`${APP_URL}${path}`)
    await signIn.close()

    for (const scenario of scenarios.filter((entry) =>
      entry.name.includes(process.env.ONLY ?? ''),
    )) {
      await slowLists(0)
      const page = await context.newPage()
      let count = 0
      page.on('console', (message) => {
        const text = message.text()
        if (!/hydrat|didn't match/i.test(text)) return
        count += 1
        const diff = text.split('\n').filter((line) => /^\s*[-+]\s/.test(line))
        warnings.push(`${scenario.name}: ${text.split('\n')[0]}\n${diff.slice(0, 6).join('\n')}`)
      })
      await scenario.run(page)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(LIST_DELAY_MS + 1500)
      const current = await page
        .locator('#app-sidebar [aria-current="page"]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('href')))
      const ok = current.length === 1 && current[0] === scenario.expected
      if (!ok) {
        count += 1
        warnings.push(
          `${scenario.name}: sidebar rows current [${current.join(', ')}], expected [${scenario.expected}], at ${page.url()}`,
        )
      }
      console.log(`${scenario.name}: ${count} warnings, current [${current.join(', ')}]`)
      await page.close()
    }
  } finally {
    await browser.close()
  }
  for (const warning of warnings) console.log(warning)
  console.log(warnings.length === 0 ? 'ok' : `${warnings.length} hydration warnings`)
  if (warnings.length > 0) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
