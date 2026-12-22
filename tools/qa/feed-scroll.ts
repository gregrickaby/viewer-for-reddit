/*
 * QA for the feed's scroll work (post containment, pages appended in a transition), in
 * WebKit and Chromium, light and dark, at 375, 768, and 1280px.
 * Needs the app running against the mock Reddit (e2e/mock-reddit) with MOCK_FEED_COPIES=6.
 *
 * Usage: npx tsx tools/qa/feed-scroll.ts <app url> <screenshot dir>
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, webkit, type Browser, type BrowserType } from '@playwright/test'

import { signInWithoutSecure } from '@/e2e/fixtures'

const [app = 'http://localhost:3100', out = 'test-results/qa'] = process.argv.slice(2)
const POSTS = 'ol[role="list"] > li:has(> div > article[aria-labelledby])'
const results: string[] = []
const problems: string[] = []

function record(name: string, pass: boolean, evidence: string) {
  results.push(`${pass ? 'pass' : 'FAIL'} ${name}: ${evidence}`)
}

async function openFeed(browser: Browser, colorScheme: 'light' | 'dark', width: number) {
  const phone = width < 768
  const context = await browser.newContext({
    baseURL: app,
    colorScheme,
    viewport: { width, height: phone ? 812 : 1000 },
    isMobile: phone && browser.browserType() !== webkit ? true : undefined,
    hasTouch: phone,
  })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  // Offsite media is blocked above, and each blocked request logs a console error.
  page.on('console', (message) => {
    if (message.type() !== 'error' || message.text().startsWith('Failed to load resource')) return
    problems.push(`console: ${message.text().slice(0, 160)}`)
  })
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(app)) problems.push(`failed: ${request.url()}`)
  })
  page.on('response', (response) => {
    if (response.url().startsWith(app) && response.status() >= 400)
      problems.push(`${response.status()} ${response.url()}`)
  })
  // WebKit drops the session cookies the sign-in sets over http://localhost.
  if (browser.browserType() === webkit) await signInWithoutSecure(page, context.request, app)
  else {
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home')
  }
  await page.locator(POSTS).first().waitFor()
  return page
}

async function check(type: BrowserType, colorScheme: 'light' | 'dark', width: number) {
  const browser = await type.launch()
  const label = `${type.name()} ${colorScheme} ${width}px`
  try {
    const page = await openFeed(browser, colorScheme, width)
    await page.waitForTimeout(500)
    await page.screenshot({
      path: path.join(out, `feed-${type.name()}-${colorScheme}-${width}.png`),
    })

    const contain = await page
      .locator(POSTS)
      .first()
      .evaluate((post) => getComputedStyle(post).contain)
    record(
      `${label}: posts contain layout and paint`,
      /layout/.test(contain) && /paint/.test(contain),
      contain,
    )

    // Scroll a screen at a time until a page appends; the post count must grow.
    const first = await page.locator(POSTS).count()
    let count = first
    for (let step = 0; step < 60 && count === first; step++) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight))
      await page.waitForTimeout(150)
      count = await page.locator(POSTS).count()
    }
    record(`${label}: scrolling appends the next page`, count > first, `${first} -> ${count} posts`)

    if (width === 375) {
      // The picture viewer is a modal <dialog>; containment on its post must not trap it.
      const opener = page.locator('[data-pictures] a[data-picture]').first()
      if (await opener.count()) {
        await opener.scrollIntoViewIfNeeded()
        await opener.click()
        const dialog = page.locator('dialog[open]').first()
        await dialog.waitFor()
        await page.waitForTimeout(400)
        const box = await dialog.evaluate((element) => {
          const rect = element.getBoundingClientRect()
          return { width: Math.round(rect.width), height: Math.round(rect.height) }
        })
        const viewport = page.viewportSize()!
        await page.screenshot({
          path: path.join(out, `lightbox-${type.name()}-${colorScheme}-${width}.png`),
        })
        record(
          `${label}: gallery lightbox fills the screen`,
          box.width >= viewport.width - 1 && box.height >= viewport.height - 1,
          `${box.width}x${box.height} in ${viewport.width}x${viewport.height}`,
        )
      } else {
        record(`${label}: gallery lightbox fills the screen`, false, 'no gallery in the feed')
      }
    }
  } catch (error) {
    // A check that throws (a lightbox that never opens, a failed sign-in) still reports.
    record(label, false, String(error).slice(0, 200))
  } finally {
    await browser.close()
  }
}

async function main() {
  mkdirSync(out, { recursive: true })
  for (const type of [webkit, chromium]) {
    for (const scheme of ['light', 'dark'] as const) {
      for (const width of [375, 768, 1280]) await check(type, scheme, width)
    }
  }
  for (const line of results) console.log(line)
  console.log(problems.length ? problems.join('\n') : 'console and network: clean')
  const failed = results.filter((line) => line.startsWith('FAIL')).length + problems.length
  console.log(failed ? `${failed} failed` : 'ok')
  process.exitCode = failed ? 1 : 0
}

void main()
