/*
 * Checks in WebKit that the busy game thread hydrates without warnings at 375, 768,
 * and 1280px. React compares attributes such as `title` only in development, so this
 * runs `next dev`: a production build (and `npm run test:e2e`) can't see the mismatch.
 *
 *   npx tsx tools/qa/hydration.ts
 *
 * Starts the mock Reddit on port 4058 and `next dev` on port 3158. Prints each
 * hydration warning, then `ok` or the number of warnings.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { webkit } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = 3158
const MOCK_PORT = 4058
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const THREAD = '/r/pics/comments/e2elive/game_thread?sort=new'
const WIDTHS = [375, 768, 1280]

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

  const browser = await webkit.launch()
  const warnings: string[] = []
  try {
    for (const width of WIDTHS) {
      const page = await browser.newPage({ viewport: { width, height: 900 } })
      await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
      page.on('console', (message) => {
        const text = message.text()
        if (!/hydrat/i.test(text)) return
        // React's diff marks the server's value with - and the client's with +.
        const diff = text.split('\n').filter((line) => /^\s*[-+]\s/.test(line))
        warnings.push(`${width}px: ${text.split('\n')[0]}\n${diff.slice(0, 6).join('\n')}`)
      })
      await page.goto(APP_URL)
      await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
      await page.waitForURL('**/home', { timeout: 120_000 })
      await page.goto(`${APP_URL}${THREAD}`)
      await page.locator('#comments time[datetime]').first().waitFor({ timeout: 120_000 })
      // Hydration warnings arrive after the page has painted.
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(2000)
      const titles = await page.locator('#comments time[datetime]').count()
      console.log(`${width}px: ${titles} timestamps`)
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
