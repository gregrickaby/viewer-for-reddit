/*
 * Checks the Search, Saved and Profile pages at 360x812 and 375x812 in Chromium, light and dark, against
 * the mock Reddit. For each page it checks:
 *   1. the page doesn't scroll sideways (scrollWidth <= clientWidth)
 *   2. no visible element's box ends past the right edge, unless a horizontal scroller holds it
 *   3. every visible button and link in <main> has a tap area of at least 24x24px, measured
 *      by hit-testing, so a pseudo-element counts (inline text links exempt)
 *   4. no console errors and no hydration errors
 * The mock's search has no Comments or Media tab, so those aren't checked.
 *
 *   npx tsx tools/qa/people-pages-narrow.ts [--out <screenshot dir>]
 *
 * Starts the mock Reddit and `next dev` (ports from QA_APP_PORT and QA_MOCK_PORT, default 3259
 * and 4159) and stops them at the end. Screenshots are full size, one per page and theme, in
 * --out, else $CLAUDE_JOB_DIR/tmp/narrow, else test-results/narrow. Prints one line per failed
 * check, then `ok` or the number of failures.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = Number(process.env.QA_APP_PORT ?? 3259)
const MOCK_PORT = Number(process.env.QA_MOCK_PORT ?? 4159)
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const flag = process.argv.indexOf('--out')
const OUT =
  (flag > 0 ? process.argv[flag + 1] : undefined) ??
  (process.env.CLAUDE_JOB_DIR
    ? path.join(process.env.CLAUDE_JOB_DIR, 'tmp/narrow')
    : 'test-results/narrow')

const WIDTHS = [360, 375]
const THEMES = ['light', 'dark'] as const
const children: ChildProcess[] = []
let failures = 0
let checked = 0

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

function fail(label: string, detail: string) {
  failures++
  console.log(`FAIL ${label}: ${detail}`)
}

interface Measured {
  scroll: number
  client: number
  past: string[]
  small: string[]
}

/** Measures the page in the browser: the three layout checks. */
function measure(page: Page): Promise<Measured> {
  return page.evaluate(() => {
    const client = document.documentElement.clientWidth
    const scroll = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
    const name = (el: Element) => {
      const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : ''
      return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${text ? ` "${text}"` : ''}`
    }
    /** A horizontal scroller holds it, or an ancestor inside the screen clips it. */
    const inScroller = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        const style = getComputedStyle(up)
        if (/auto|scroll/.test(style.overflowX) && up.scrollWidth > up.clientWidth) return true
        if (/hidden|clip/.test(style.overflowX) && up.getBoundingClientRect().right <= client + 0.5)
          return true
      }
      return false
    }
    const past: string[] = []
    for (const el of document.body.querySelectorAll('*')) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      if (rect.right > client + 0.5 && !inScroller(el))
        past.push(`${name(el)} right ${rect.right.toFixed(1)} > ${client}`)
    }
    const small: string[] = []
    const main = document.querySelector('main')
    for (const el of main?.querySelectorAll('a[href], button, [role="button"]') ?? []) {
      if (!el.checkVisibility({ visibilityProperty: true })) continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      if (rect.width <= 1 && rect.height <= 1) continue
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue
      if (rect.width >= 24 && rect.height >= 24) continue
      // The tap area is every point near it that lands on it, so a pseudo-element counts.
      el.scrollIntoView({ block: 'center', inline: 'center' })
      const box = el.getBoundingClientRect()
      const hits = (x: number, y: number) => {
        const hit = document.elementFromPoint(x, y)
        return hit !== null && (hit === el || el.contains(hit))
      }
      const cx = Math.round(box.left + box.width / 2)
      const cy = Math.round(box.top + box.height / 2)
      let left = cx
      let right = cx
      let top = cy
      let bottom = cy
      while (left > cx - 60 && hits(left - 1, cy)) left--
      while (right < cx + 60 && hits(right + 1, cy)) right++
      while (top > cy - 60 && hits(cx, top - 1)) top--
      while (bottom < cy + 60 && hits(cx, bottom + 1)) bottom++
      const width = right - left + 1
      const height = bottom - top + 1
      if (!(width >= 24 && height >= 24))
        small.push(
          `${name(el)} box ${box.width.toFixed(1)}x${box.height.toFixed(1)}, tap area ${width}x${height}`,
        )
    }
    return {
      scroll,
      client,
      past: [...new Set(past)].slice(0, 8),
      small: [...new Set(small)].slice(0, 12),
    }
  })
}

async function main() {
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
  const me = (await (await fetch(`${MOCK_URL}/api/v1/me`)).json()) as { name: string }

  const pages: Array<[string, string]> = [
    ['search-all', '/search?q=pics'],
    ['search-posts', '/search?q=pics&tab=posts'],
    ['search-communities', '/search?q=pics&tab=communities'],
    ['search-people', '/search?q=pics&tab=people'],
    ['saved-all', '/saved'],
    ['saved-links', '/saved?type=links'],
    ['saved-comments', '/saved?type=comments'],
    ['profile-overview', '/user/spez'],
    ['profile-submitted', '/user/spez?tab=submitted'],
    ['profile-comments', '/user/spez?tab=comments'],
    ['own-profile-saved', `/user/${me.name}?tab=saved`],
  ]

  const browser = await chromium.launch()
  try {
    for (const [width, scheme] of WIDTHS.flatMap((w) => THEMES.map((t) => [w, t] as const))) {
      const context = await browser.newContext({
        viewport: { width, height: 812 },
        colorScheme: scheme,
        hasTouch: true,
        isMobile: true,
      })
      await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
      context.setDefaultTimeout(120_000)
      // tsx wraps named functions in __name(); the page has no such helper.
      await context.addInitScript('window.__name = (fn) => fn')
      const signIn = await context.newPage()
      await signIn.goto(APP_URL)
      await signIn.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
      await signIn.waitForURL('**/home')
      await signIn.close()

      for (const [name, url] of pages) {
        const label = `${name} ${scheme} ${width}px`
        const page = await context.newPage()
        const errors: string[] = []
        page.on('console', (message) => {
          const text = message.text()
          if (message.type() === 'error' && !text.startsWith('Failed to load resource'))
            errors.push(text.split('\n')[0]!.slice(0, 200))
        })
        page.on('pageerror', (error) => errors.push(`pageerror: ${error.message.slice(0, 200)}`))
        page.on('response', (response) => {
          if (new URL(response.url()).origin === APP_URL && response.status() >= 400)
            errors.push(`${response.status()} ${response.url()}`)
        })
        try {
          await page.goto(`${APP_URL}${url}`)
          await page.locator('main').waitFor()
          await page.waitForLoadState('networkidle')
          await page.waitForTimeout(800)
          const measured = await measure(page)
          await page.screenshot({
            path: path.join(OUT, `${name}-${scheme}-${width}.png`),
            fullPage: true,
          })
          checked++
          if (measured.scroll > measured.client)
            fail(
              label,
              `scrolls sideways: scrollWidth ${measured.scroll} > clientWidth ${measured.client}`,
            )
          if (measured.past.length) fail(label, `past the right edge: ${measured.past.join('; ')}`)
          if (measured.small.length) fail(label, `under 24px: ${measured.small.join('; ')}`)
          const hydration = errors.filter((text) => /hydrat|didn't match/i.test(text))
          const others = errors.filter((text) => !hydration.includes(text))
          if (hydration.length) fail(label, `hydration: ${hydration.join('; ')}`)
          if (others.length) fail(label, `console: ${others.join('; ')}`)
        } catch (error) {
          fail(label, String(error instanceof Error ? error.message : error).slice(0, 300))
        }
        await page.close()
      }
      await context.close()
    }
  } finally {
    await browser.close()
  }
  console.log(failures ? `${failures} failed (${checked} pages checked)` : `ok (${checked} pages)`)
  if (failures) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
