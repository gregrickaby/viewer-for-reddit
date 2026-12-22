/*
 * Checks in WebKit that each page load can tell RUM why it happened
 * (`lib/browser/page-load.ts`): a reload sees the previous page's note, a normal unload marks
 * it `pagehide` (a script setting `location.href` too, as Next.js does when it falls
 * back to a full page load), and a signed-in `GET /` reads as a new navigation, not a
 * reload.
 *
 *   npx tsx tools/check-page-load.ts
 *
 * Starts the mock Reddit on port 4012 and `next dev` on port 3102. Prints `ok` or what
 * went wrong.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { webkit, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = 3102
const MOCK_PORT = 4012
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`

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

interface Seen {
  navigation: string | undefined
  previous: { path: string; end: string; posts: number } | null
}

/** What `pageLoadContext()` saw on this load: the init script copies the note first. */
function seen(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const entry = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined
    const raw = (window as unknown as { __previousNote: string | null }).__previousNote
    return {
      navigation: entry?.type,
      previous: raw ? JSON.parse(raw) : null,
    }
  })
}

function expect(condition: boolean, message: string, detail: unknown) {
  if (!condition) throw new Error(`${message}: ${JSON.stringify(detail)}`)
}

async function main() {
  // A Ctrl-C would otherwise leave the servers up, and the next run would test stale code.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopAll()
      process.exit(130)
    })
  }
  // A server that dies early (a dev server already holding `.next/dev/lock`, a missing
  // env var) fails the run with its stderr instead of a two-minute timeout.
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

  const browser = await webkit.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
    await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    await page.addInitScript(() => {
      ;(window as unknown as { __previousNote: string | null }).__previousNote =
        sessionStorage.getItem('page-state')
    })

    await page.goto(APP_URL)
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home', { timeout: 120_000 })
    await page.locator('main article').first().waitFor()
    // The note refreshes every 10 seconds; let it count the posts.
    await page.waitForTimeout(11_000)

    const note = await page.evaluate(() => JSON.parse(sessionStorage.getItem('page-state')!))
    expect(note.path === '/home' && note.end === 'visible' && note.posts > 0, 'note on /home', note)

    await page.reload()
    await page.locator('main article').first().waitFor()
    const afterReload = await seen(page)
    expect(afterReload.navigation === 'reload', 'reload type', afterReload)
    expect(
      afterReload.previous?.path === '/home' && afterReload.previous.end === 'pagehide',
      'a reload sees the previous page, unloaded normally',
      afterReload,
    )

    // Next.js falls back to a full page load by setting `location.href`.
    const post = await page
      .locator('main article a[href*="/comments/"]')
      .first()
      .getAttribute('href')
    expect(post !== null, 'a post link on /home', post)
    await page.evaluate((href) => {
      location.href = href
    }, post as string)
    await page.waitForURL('**/comments/**')
    await page.locator('main article').first().waitFor()
    const afterScript = await seen(page)
    expect(
      afterScript.navigation === 'navigate' &&
        afterScript.previous?.path === '/home' &&
        afterScript.previous.end === 'pagehide',
      'a script navigation marks the page it left pagehide',
      afterScript,
    )

    await page.goto(APP_URL)
    await page.waitForURL('**/home')
    const afterRoot = await seen(page)
    expect(afterRoot.navigation === 'navigate', 'navigate type', afterRoot)

    console.log(JSON.stringify({ note, afterReload, afterScript, afterRoot }, null, 2))
    console.log('ok')
  } finally {
    await browser.close()
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
