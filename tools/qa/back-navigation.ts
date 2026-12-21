/*
 * QA for going back from a post in WebKit, light and dark, at one viewport width.
 * Needs the app running against the mock Reddit (e2e/mock-reddit).
 *
 * Usage: npx tsx tools/qa/back-navigation.ts <app url> <screenshot dir> [width, default 375]
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { webkit, type Browser, type Page } from '@playwright/test'

const [app = 'http://localhost:3110', out = 'test-results/qa', width = '375'] =
  process.argv.slice(2)
const VIEWPORT = { width: Number(width), height: Number(width) < 768 ? 812 : 1000 }
const PHONE = VIEWPORT.width < 768
const results: string[] = []
const problems: string[] = []

async function openPage(browser: Browser, colorScheme: 'light' | 'dark') {
  const context = await browser.newContext({
    baseURL: app,
    colorScheme,
    viewport: VIEWPORT,
    isMobile: PHONE,
    hasTouch: PHONE,
  })
  const page = await context.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text().slice(0, 160)}`)
  })
  page.on('response', (response) => {
    if (response.url().startsWith(app) && response.status() >= 400)
      problems.push(`${response.status()} ${response.url()}`)
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home')
  await page.locator('main article h2 a').first().waitFor()
  return page
}

/** Scrolls the feed, opens a post in view, and returns its title. */
async function openPostMidFeed(page: Page) {
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(300)
    if (await page.getByText("You've reached the end.").isVisible()) break
  }
  await page.evaluate(() =>
    window.scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)),
  )
  await page.waitForTimeout(300)
  const titles = page.locator('main article h2 a')
  const index = await titles.evaluateAll((links) =>
    links.findIndex((link) => {
      const box = link.getBoundingClientRect()
      return box.width > 0 && box.top > 80 && box.bottom < window.innerHeight - 80
    }),
  )
  const title = (await titles.nth(index).textContent())!.trim()
  await titles.nth(index).click()
  await page.waitForURL(/\/comments\//)
  await page.locator('#comments article').first().waitFor()
  await page.evaluate(() => window.scrollBy(0, 400))
  return title
}

/** Whether the feed post titled `title` is on screen again. */
async function isPostInView(page: Page, title: string) {
  await page.waitForURL(/\/home$/)
  await page.waitForTimeout(800)
  return page.locator('main article h2 a').evaluateAll(
    (links, wanted) =>
      links.some((link) => {
        const box = link.getBoundingClientRect()
        return (
          link.textContent?.trim() === wanted &&
          box.width > 0 &&
          box.bottom > 0 &&
          box.top < window.innerHeight
        )
      }),
    title,
  )
}

function record(name: string, pass: boolean, evidence: string) {
  results.push(`${pass ? 'pass' : 'FAIL'} ${name}: ${evidence}`)
}

async function breadcrumb(page: Page) {
  return (await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link')
    .getAttribute('aria-label'))!
}

async function main() {
  mkdirSync(out, { recursive: true })
  const browser = await webkit.launch()

  for (const scheme of ['light', 'dark'] as const) {
    let page = await openPage(browser, scheme)
    let title = await openPostMidFeed(page)
    const label = await breadcrumb(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: path.join(out, `post-${scheme}-${width}.png`) })
    await page.evaluate(() => window.scrollBy(0, 400))
    record(`${scheme}: label from Home`, label === 'Back to Home', label)
    await page
      .getByRole('link', { name: /comments$/ })
      .first()
      .click()
    await page.waitForURL(/#comments$/)
    await page.getByRole('link', { name: 'Back to Home' }).click()
    let back = await isPostInView(page, title)
    await page.screenshot({ path: path.join(out, `back-link-${scheme}-${width}.png`) })
    record(`${scheme}: back link lands on the same post`, back, title)
    await page.context().close()

    page = await openPage(browser, scheme)
    title = await openPostMidFeed(page)
    await page.goBack()
    back = await isPostInView(page, title)
    await page.screenshot({ path: path.join(out, `history-back-${scheme}-${width}.png`) })
    record(`${scheme}: history back lands on the same post`, back, title)
    await page.context().close()
  }

  const page = await openPage(browser, 'light')
  const href = (await page.locator('main article h2 a').first().getAttribute('href'))!
  const subreddit = /^\/r\/([^/]+)\//.exec(href)![1]!
  await page.goto(`/r/${subreddit}`)
  await page.locator('main article h2 a').first().click()
  await page.waitForURL(/\/comments\//)
  let label = await breadcrumb(page)
  record('label from a subreddit', label === `Back to r/${subreddit}`, label)

  await page.goto('/saved')
  const saved = page.locator('main article h2 a').first()
  if (await saved.isVisible()) {
    await saved.click()
    await page.waitForURL(/\/comments\//)
    label = await breadcrumb(page)
    record('label from Saved', label === 'Back to Saved', label)
  } else {
    record('label from Saved', false, 'the mock has no saved posts')
  }

  await page.goto(href)
  label = await breadcrumb(page)
  const linkHref = await page.getByRole('link', { name: label }).getAttribute('href')
  record(
    'post opened directly',
    label === `Back to r/${subreddit}` && linkHref === `/r/${subreddit}`,
    `${label} -> ${linkHref}`,
  )
  await browser.close()

  for (const line of results) console.log(line)
  console.log(problems.length ? problems.join('\n') : 'console and network: clean')
  const failed = results.filter((line) => line.startsWith('FAIL')).length + problems.length
  console.log(failed ? `${failed} failed` : 'ok')
  process.exitCode = failed ? 1 : 0
}

void main()
