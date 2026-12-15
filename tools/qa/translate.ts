/*
 * QA for the Translate button on the live game thread: Chrome translates the Spanish
 * post and comment and toggles back; WebKit shows no button and no console errors.
 * Needs the app running against the mock Reddit (e2e/mock-reddit), seeded with Spanish:
 *   POST /__mock/control {"liveBody": "..."} and {"addLiveComment": "... <a href=...>...</a> ..."}
 *
 * Headless Chrome reports LanguageDetector as unavailable, so `--stub-detector` swaps in a
 * detector that answers Spanish. Translator stays real: it downloads its model on the tap.
 *
 * MOCK_URL (default http://localhost:4049) is the mock Reddit, for adding a live comment.
 *
 * Usage: npx tsx tools/qa/translate.ts <app url> <screenshot dir> [--stub-detector] [--width=1280]
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, webkit, type BrowserContext } from '@playwright/test'

const args = process.argv.slice(2)
const stubDetector = args.includes('--stub-detector')
const WIDTH = Number(args.find((arg) => arg.startsWith('--width='))?.slice(8) ?? 1280)
const VIEWPORT = { width: WIDTH, height: WIDTH < 768 ? 812 : 1000 }
const [app = 'http://localhost:3149', out = 'test-results/qa'] = args.filter(
  (arg) => !arg.startsWith('--'),
)
const THREAD = '/r/pics/comments/e2elive/game_thread'
const MOCK = process.env.MOCK_URL ?? 'http://localhost:4049'
/** Answers Spanish for text with common Spanish words, English otherwise. */
const STUB_DETECTOR = `
  if ('LanguageDetector' in globalThis) {
    Object.defineProperty(globalThis, 'LanguageDetector', {
      value: {
        availability: async () => 'available',
        create: async () => ({
          detect: async (text) => [{
            detectedLanguage: /\\b(el|de|la|los|las|que)\\b/.test(text) ? 'es' : 'en',
            confidence: 0.99,
          }],
        }),
      },
    })
  }
`
/** Dev-server and blocked-request noise that isn't about this feature. */
const IGNORED = /ERR_FAILED|preloaded using link preload|server caches disabled/
const results: string[] = []
const problems: string[] = []

function check(name: string, pass: boolean, detail = '') {
  results.push(`${pass ? 'pass' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!pass) problems.push(name)
}

/** Signs in by following the OAuth redirects, then hands the page the session cookies. */
async function signIn(context: BrowserContext) {
  const request = context.request
  const login = await request.get(`${app}/api/auth/login`, { maxRedirects: 0 })
  const authorize = await request.get(login.headers().location!, { maxRedirects: 0 })
  const state = login
    .headersArray()
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => header.value.split(';')[0])
  const callback = await request.get(authorize.headers().location!, {
    headers: { cookie: state.join('; ') },
    maxRedirects: 0,
  })
  const cookies = callback
    .headersArray()
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => header.value.split(';')[0]!.split('='))
    .filter(([, value]) => value)
    .map(([name, ...value]) => ({ name: name!, value: value.join('='), url: app }))
  await context.addCookies(cookies)
}

async function openThread(context: BrowserContext, colorScheme: 'light' | 'dark') {
  const page = await context.newPage()
  await page.emulateMedia({ colorScheme })
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return
    if (IGNORED.test(message.text())) return
    problems.push(
      `console ${context.browser()?.browserType().name() ?? 'chrome'} ${message.type()}: ${message.text().slice(0, 6000)}`,
    )
  })
  await page.goto(`${app}${THREAD}?sort=new`)
  await page.locator('article h1').waitFor()
  return page
}

async function chrome(dir: string) {
  // A kept profile with component updates on, so Chrome can download and reuse its models.
  const context = await chromium.launchPersistentContext(path.join(dir, 'chrome-profile'), {
    channel: 'chrome',
    ignoreDefaultArgs: ['--disable-component-update'],
    viewport: VIEWPORT,
  })
  if (stubDetector) {
    // A string, so the bundler's helpers can't leak into the page.
    await context.addInitScript(STUB_DETECTOR)
  }
  await signIn(context)
  for (const scheme of ['light', 'dark'] as const) {
    const page = await openThread(context, scheme)
    // Pinned by id: a text filter would lose the comment once it's translated.
    const commentId = await page
      .locator('article[id^="c-"]', { hasText: 'este enlace' })
      .first()
      .getAttribute('id')
    const comment = page.locator(`article[id="${commentId}"]`)
    const commentButton = comment.getByRole('button', { name: 'Translate' })
    await commentButton.waitFor({ timeout: 10_000 }).catch(() => {})
    check(`${scheme}: comment offers Translate`, await commentButton.isVisible())
    const postButton = page.locator('article').first().getByRole('button', { name: 'Translate' })
    check(`${scheme}: post offers Translate`, (await postButton.count()) === 1)
    await page.screenshot({ path: path.join(dir, `chrome-${WIDTH}-${scheme}-before.png`) })
    if (!(await commentButton.isVisible())) continue

    await commentButton.click()
    const original = comment.getByRole('button', { name: 'Show original' })
    await original.waitFor({ timeout: 120_000 }).catch(() => {})
    if (!(await original.isVisible())) {
      const state = await comment.locator('button[title]').last().innerText()
      const toastText = await page.locator('[role="status"], [role="alert"]').allInnerTexts()
      check(
        `${scheme}: comment translated`,
        false,
        `button "${state}", toasts ${JSON.stringify(toastText)}`,
      )
      continue
    }
    const body = await comment.locator('[data-translate]').first().innerText()
    check(`${scheme}: comment translated`, !/este enlace/.test(body), body.slice(0, 120))
    const href = await comment.locator('[data-translate] a').first().getAttribute('href')
    check(`${scheme}: link kept`, href === 'https://example.com/partido', String(href))
    await comment.screenshot({
      path: path.join(dir, `chrome-${WIDTH}-${scheme}-comment-translated.png`),
    })

    await original.click()
    const back = await comment.locator('[data-translate]').first().innerText()
    check(`${scheme}: Show original restores`, /este enlace/.test(back))

    await postButton.click()
    const postOriginal = page
      .locator('article')
      .first()
      .getByRole('button', { name: 'Show original' })
    await postOriginal.waitFor({ timeout: 60_000 }).catch(() => {})
    const postBody = await page
      .locator('article')
      .first()
      .locator('[data-translate]')
      .nth(1)
      .innerText()
    check(`${scheme}: post translated`, !/partido/.test(postBody), postBody.slice(0, 120))
    await page.screenshot({ path: path.join(dir, `chrome-${WIDTH}-${scheme}-translated.png`) })

    if (scheme === 'light') {
      // A comment that arrives by the live poll gets the button too.
      await context.request.post(`${MOCK}/__mock/control`, {
        data: { addLiveComment: 'Llegó tarde pero el partido sigue empatado a dos goles.' },
      })
      const live = page.locator('article', { hasText: 'empatado a dos goles' })
      await live.waitFor({ timeout: 90_000 }).catch(() => {})
      const liveButton = live.getByRole('button', { name: 'Translate' })
      await liveButton.waitFor({ timeout: 10_000 }).catch(() => {})
      check('live comment offers Translate', await liveButton.isVisible())
    }
    await page.close()
  }
  await context.close()
}

async function safari(dir: string) {
  const browser = await webkit.launch()
  const context = await browser.newContext({ viewport: VIEWPORT })
  await signIn(context)
  const page = await openThread(context, 'light')
  await page.waitForTimeout(2000)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(1000)
  check(
    'webkit: no Translate button',
    (await page.getByRole('button', { name: /Translate|original/ }).count()) === 0,
  )
  await page.screenshot({ path: path.join(dir, `webkit-${WIDTH}-thread.png`) })
  await browser.close()
}

const dir = path.resolve(out)
mkdirSync(dir, { recursive: true })
await chrome(dir)
await safari(dir)
for (const line of results) console.log(line)
for (const line of problems.filter((p) => p.startsWith('console'))) console.log(line)
console.log(problems.length === 0 ? 'ok' : `${problems.length} problem(s)`)
if (problems.length > 0) process.exitCode = 1
console.log(`screenshots: ${dir}`)
